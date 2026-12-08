// Reglas del juego. Funciones puras sobre (contenido, partida): no tocan el DOM ni el almacenamiento.
// Los números de la economía viven en data/equilibrio.json. Los ritmos van por hora: un museo
// pequeño recibe unas pocas personas a la hora, no miles por segundo. Los ritmos «por hora» son
// los de una hora normal (afluencia 1); los «ahora» tienen en cuenta el horario y la afluencia.
//
// Las acciones modifican la partida y devuelven { ok: true } o { ok: false, motivo }.

import { Gran } from './numeros.js';
import * as H from './horario.js';

/** Prepara el contenido cargado de data/ para consultarlo rápido. */
export function crearContenido({ obras, salas, equilibrio, eventos = [] }) {
  return {
    obras: new Map(obras.map((o) => [o.id, o])),
    listaObras: obras,
    salas: new Map(salas.map((s) => [s.id, s])),
    listaSalas: salas,
    eventos: new Map(eventos.map((e) => [e.id, e])),
    listaEventos: eventos,
    eq: equilibrio,
  };
}

const exponencial = (base, crecimiento, n) => Gran.de(base).por(Gran.de(crecimiento).elevado(n));
const fallo = (motivo) => ({ ok: false, motivo });
const BIEN = Object.freeze({ ok: true });

function pagar(p, coste) {
  if (p.entradas.menorQue(coste)) return false;
  p.entradas = p.entradas.menos(coste);
  return true;
}

// ── Consultas ─────────────────────────────────────────────────────────

export const salaDeLaPartida = (p, salaId) => p.salas.find((s) => s.id === salaId);
export const tieneObra = (p, id) => Object.hasOwn(p.obras, id);

export function obrasEnSala(p, salaId) {
  return Object.keys(p.obras).filter((id) => p.obras[id].sala === salaId);
}

export function obrasEnAlmacen(p) {
  return obrasEnSala(p, null);
}

/** Huecos que tiene apartados una sala para las obras que se van a trasladar a ella (ver trabajos.js). */
export const huecosReservados = (p, salaId) => (p.trabajos ?? []).filter((t) => t.tipo === 'mover' && t.destino === salaId).length;

/** Huecos donde se puede colgar algo ya: ni ocupados ni reservados para un traslado pendiente. */
export function huecosLibres(p, salaId) {
  const sala = salaDeLaPartida(p, salaId);
  return sala ? sala.huecos - obrasEnSala(p, salaId).length - huecosReservados(p, salaId) : 0;
}

/** Visitantes por hora que atrae una obra si estuviera en salaId (null = almacén). */
export function atractivoEn(c, p, id, salaId) {
  const def = c.obras.get(id);
  const estado = p.obras[id];
  if (!def || !estado || !salaId) return 0;
  const { efecto, cadaHito, multiplicadorHito } = c.eq.nivelObra;
  const porNivel = 1 + efecto * (estado.nivel - 1);
  let a = c.eq.rarezas[def.rareza].atractivo * porNivel * multiplicadorHito ** Math.floor(estado.nivel / cadaHito);
  if (salaId === def.sala) a *= c.eq.ambientacion;
  return a;
}

export const atractivoObra = (c, p, id) => atractivoEn(c, p, id, p.obras[id]?.sala ?? null);

export function multiplicadorVisitantes(c, p) {
  const { guias, audioguias } = c.eq.mejoras;
  return (1 + guias.efecto * p.mejoras.guias) * (1 + audioguias.efecto * p.mejoras.audioguias.length);
}

/** Obra prestada que el dinamizador ha traído al vestíbulo (null si no hay préstamo en curso). */
export const obraPrestada = (p) => (p.programacion?.actual?.tipo === 'prestamo' ? p.programacion.actual.obra : null);

/** Visitantes por hora antes de mejoras, sumando las obras expuestas. La prestada no suma por sí
 * misma: su efecto es el del evento (más o menos visitantes según la acogida). */
export function atractivoTotal(c, p) {
  let total = 0;
  for (const id of Object.keys(p.obras)) total += atractivoObra(c, p, id);
  return total;
}

/** Visitantes por hora sin contar la valoración (sirve para saber qué servicios espera el público). */
export const visitantesBase = (c, p) => atractivoTotal(c, p) * multiplicadorVisitantes(c, p);

export const visitantesPorHora = (c, p) =>
  visitantesBase(c, p) * multiplicadorValoracion(c, p) * multiplicadorPrestigio(c, p) * multiplicadorEvento(p);

/** Visitantes por hora en ese momento: 0 si está cerrado, más en hora punta. */
export const visitantesAhora = (c, p, ahora = Date.now()) => visitantesPorHora(c, p) * H.afluencia(c, p, ahora);

// ── Prestigio y eventos ───────────────────────────────────────────────

/** Cada punto de prestigio suma (o resta, si es negativo) un porcentaje de visitantes. */
export function multiplicadorPrestigio(c, p) {
  const { efecto, multiplicadorMinimo } = c.eq.prestigio;
  return Math.max(multiplicadorMinimo, 1 + efecto * (p.prestigio ?? 0));
}

/** Efecto del evento en curso: + si gusta, − si no cuaja. La acogida va de −1 a 1. */
export function efectoEvento(p) {
  const actual = p.programacion?.actual;
  return actual ? actual.acogida * actual.amplitud : 0;
}

export const multiplicadorEvento = (p) => 1 + efectoEvento(p);

// ── Valoración de los visitantes ──────────────────────────────────────

/** Nivel de cada servicio: las audioguías cuentan por idiomas. */
export const nivelServicio = (p, tipo) => (tipo === 'audioguias' ? p.mejoras.audioguias.length : p.mejoras[tipo]);

/**
 * Nivel que el público espera de un servicio: nada hasta cierto número de visitantes por hora,
 * y a partir de ahí más niveles por cada ×10 de visitantes.
 */
export function nivelEsperado(c, tipo, visitantes) {
  const { desde, porDecada } = c.eq.valoracion.servicios[tipo];
  if (visitantes < desde) return 0;
  return 1 + Math.floor(porDecada * Math.log10(visitantes / desde));
}

/**
 * Cada factor de 0 (fatal) a 1 (perfecto):
 *   ocupacion      huecos llenos / huecos totales
 *   ambientacion   obras expuestas en la sala de su época
 *   servicios      media de nivel / nivel esperado de cada servicio
 *   variedad       épocas distintas expuestas / épocas que existen
 *   obrasMaestras  épicas y legendarias expuestas (las legendarias cuentan triple) por sala abierta
 *   horario        abrir el fin de semana y horas suficientes al día (ver horario.js)
 */
export function factoresValoracion(c, p) {
  const expuestas = Object.keys(p.obras).filter((id) => p.obras[id].sala);
  const huecos = p.salas.reduce((suma, s) => suma + s.huecos, 0);
  const defs = expuestas.map((id) => c.obras.get(id)).filter(Boolean);
  const base = visitantesBase(c, p);
  const servicios = Object.keys(c.eq.valoracion.servicios).map((tipo) => {
    const esperado = nivelEsperado(c, tipo, base);
    return esperado ? Math.min(1, nivelServicio(p, tipo) / esperado) : 1;
  });
  const maestras = defs.filter((d) => d.rareza === 'epica').length + 3 * defs.filter((d) => d.rareza === 'legendaria').length;
  return {
    ocupacion: huecos ? expuestas.length / huecos : 0,
    ambientacion: defs.length ? defs.filter((d) => p.obras[d.id].sala === d.sala).length / defs.length : 0,
    servicios: servicios.reduce((a, b) => a + b, 0) / servicios.length,
    variedad: new Set(defs.map((d) => d.sala)).size / c.listaSalas.length,
    obrasMaestras: Math.min(1, maestras / Math.max(1, p.salas.length)),
    horario: H.factorHorario(c, p),
  };
}

/** Nota del museo, de 1 a 5 estrellas. */
export function valoracion(c, p, factores = factoresValoracion(c, p)) {
  // Sin nada expuesto no hay nada que valorar (aunque «servicios» salga perfecto porque nadie espera nada).
  if (!Object.values(p.obras).some((o) => o.sala)) return 1;
  const pesos = c.eq.valoracion.pesos;
  let suma = 0;
  let total = 0;
  for (const [factor, peso] of Object.entries(pesos)) {
    suma += peso * (factores[factor] ?? 0);
    total += peso;
  }
  return 1 + 4 * (total ? suma / total : 0);
}

/** De multiplicadorMin con 1 ★ a multiplicadorMax con 5 ★ (1 con 3 ★ si son simétricos). */
export function multiplicadorValoracion(c, p) {
  const { multiplicadorMin, multiplicadorMax } = c.eq.valoracion;
  return multiplicadorMin + ((multiplicadorMax - multiplicadorMin) * (valoracion(c, p) - 1)) / 4;
}

export function ingresoPorVisitante(c, p) {
  const { cafeteria, tienda } = c.eq.mejoras;
  const expuestas = Object.values(p.obras).filter((o) => o.sala).length;
  const base = c.eq.precioEntrada + cafeteria.efecto * p.mejoras.cafeteria;
  return base * (1 + tienda.efecto * p.mejoras.tienda * expuestas);
}

export const ingresosPorHora = (c, p) => visitantesPorHora(c, p) * ingresoPorVisitante(c, p);

/**
 * Lo que cuesta el personal (vigilantes, taquilla, limpieza) por cada hora abierta, venga
 * mucha o poca gente. Crece con el museo: es una fracción de lo que ingresaría en una hora
 * normal sin contar valoración, prestigio ni eventos. Abrir los siete días cuesta un turno más.
 */
export function costePersonalHora(c, p) {
  const { fraccion, recargoSieteDias } = c.eq.horario.personal;
  const recargo = H.sinDescanso(c, p) ? 1 + recargoSieteDias : 1;
  return fraccion * visitantesBase(c, p) * ingresoPorVisitante(c, p) * recargo;
}

/** Entradas por hora en ese momento, ya descontado el personal (0 si está cerrado). */
export function ingresosAhora(c, p, ahora = Date.now()) {
  if (!H.abierto(c, p, ahora)) return 0;
  return visitantesAhora(c, p, ahora) * ingresoPorVisitante(c, p) - costePersonalHora(c, p);
}

// ── Tiempo ────────────────────────────────────────────────────────────

/**
 * Hace avanzar el museo del instante desde al instante hasta (milisegundos de reloj).
 * Solo cuentan las horas abiertas: los visitantes según la afluencia de cada hora, y el
 * personal por cada hora abierta. Las entradas no bajan de cero.
 * Devuelve los visitantes, las entradas netas (pueden ser negativas), lo ingresado,
 * lo gastado en personal y las horas que ha estado abierto y cerrado.
 */
export function avanzar(c, p, desde, hasta) {
  const vacio = { visitantes: 0, entradas: Gran.CERO, ingresos: Gran.CERO, gastos: Gran.CERO, horasAbierto: 0, horasCerrado: 0 };
  if (!(hasta > desde)) return vacio;
  const { abiertas, efectivas, cerradas } = H.recorrer(c, p, desde, hasta);
  if (!abiertas) return { ...vacio, horasCerrado: cerradas };
  const visitantes = visitantesPorHora(c, p) * efectivas;
  const ingresos = Gran.de(visitantes * ingresoPorVisitante(c, p));
  const gastos = Gran.de(costePersonalHora(c, p) * abiertas);
  const entradas = ingresos.menos(gastos);
  const total = p.entradas.mas(entradas);
  p.entradas = total.signo < 0 ? Gran.CERO : total;
  p.estadisticas.visitantes += visitantes;
  p.estadisticas.entradasGanadas = p.estadisticas.entradasGanadas.mas(ingresos);
  p.estadisticas.gastosPersonal = Gran.de(p.estadisticas.gastosPersonal ?? 0).mas(gastos);
  return { visitantes, entradas, ingresos, gastos, horasAbierto: abiertas, horasCerrado: cerradas };
}

/**
 * Tramo de reloj que se cobra al volver: desde el último tick, pero como mucho las últimas
 * ausenciaMaximaHoras. Si el reloj del dispositivo ha ido hacia atrás, no cuenta nada.
 * Devuelve { desde, reales (segundos fuera), recortado }.
 */
export function ventanaAusencia(c, p, ahora = Date.now()) {
  const ultimo = Date.parse(p.ultimoTick);
  if (Number.isNaN(ultimo) || ahora <= ultimo) return { desde: ahora, reales: 0, recortado: false };
  const tope = ahora - c.eq.ausenciaMaximaHoras * H.HORA;
  return { desde: Math.max(ultimo, tope), reales: (ahora - ultimo) / 1000, recortado: ultimo < tope };
}

// ── Obras ─────────────────────────────────────────────────────────────

export function costeAdquirir(c, p, id) {
  const def = c.obras.get(id);
  const r = c.eq.rarezas[def.rareza];
  const yaTiene = Object.keys(p.obras).filter((o) => c.obras.get(o)?.rareza === def.rareza).length;
  return exponencial(r.coste, r.crecimiento, yaTiene);
}

/** Compra una obra. Si su sala de época está abierta y tiene sitio, se cuelga allí; si no, al almacén. */
export function adquirir(c, p, id) {
  const def = c.obras.get(id);
  if (!def) return fallo('no_existe');
  if (tieneObra(p, id)) return fallo('ya_la_tienes');
  if (!pagar(p, costeAdquirir(c, p, id))) return fallo('sin_entradas');
  const sala = huecosLibres(p, def.sala) > 0 ? def.sala : null;
  p.obras[id] = { nivel: 1, sala };
  return { ok: true, sala };
}

export function costeMejorarObra(c, p, id) {
  const def = c.obras.get(id);
  const { costeRelativo, crecimiento } = c.eq.nivelObra;
  return exponencial(c.eq.rarezas[def.rareza].coste * costeRelativo, crecimiento, p.obras[id].nivel - 1);
}

export function mejorarObra(c, p, id) {
  if (!tieneObra(p, id)) return fallo('no_la_tienes');
  if (!pagar(p, costeMejorarObra(c, p, id))) return fallo('sin_entradas');
  p.obras[id].nivel += 1;
  return BIEN;
}

export function exponer(p, id, salaId) {
  if (!tieneObra(p, id)) return fallo('no_la_tienes');
  if (!salaDeLaPartida(p, salaId)) return fallo('sala_cerrada');
  if (p.obras[id].sala === salaId) return BIEN;
  if (huecosLibres(p, salaId) <= 0) return fallo('sala_llena');
  p.obras[id].sala = salaId;
  return BIEN;
}

export function retirar(p, id) {
  if (!tieneObra(p, id)) return fallo('no_la_tienes');
  p.obras[id].sala = null;
  return BIEN;
}

// ── Salas ─────────────────────────────────────────────────────────────

/** Abrir una sala cuesta lo mismo sea cual sea: depende de cuántas tengas ya. */
export function costeAbrirSala(c, p) {
  const coste = c.eq.salas.costesApertura[p.salas.length];
  return coste === undefined ? null : Gran.de(coste);
}

export function abrirSala(c, p, salaId) {
  if (!c.salas.has(salaId)) return fallo('no_existe');
  if (salaDeLaPartida(p, salaId)) return fallo('ya_abierta');
  const coste = costeAbrirSala(c, p);
  if (!coste) return fallo('no_existe');
  if (!pagar(p, coste)) return fallo('sin_entradas');
  p.salas.push({ id: salaId, huecos: c.eq.salas.huecosIniciales, color: null });
  // Las obras de esa época que esperaban en el almacén se cuelgan solas mientras quepan.
  for (const id of obrasEnAlmacen(p)) {
    if (c.obras.get(id)?.sala === salaId && huecosLibres(p, salaId) > 0) p.obras[id].sala = salaId;
  }
  return BIEN;
}

export function costeAmpliarSala(c, p, salaId) {
  const sala = salaDeLaPartida(p, salaId);
  if (!sala || sala.huecos >= c.eq.salas.huecosMaximos) return null;
  const { costeAmpliar, crecimientoAmpliar, huecosIniciales } = c.eq.salas;
  return exponencial(costeAmpliar, crecimientoAmpliar, sala.huecos - huecosIniciales);
}

export function ampliarSala(c, p, salaId) {
  const coste = costeAmpliarSala(c, p, salaId);
  if (!coste) return fallo('sala_al_maximo');
  if (!pagar(p, coste)) return fallo('sin_entradas');
  salaDeLaPartida(p, salaId).huecos += 1;
  return BIEN;
}

/** Cambia el orden de las salas en el recorrido. delta = -1 (subir) o +1 (bajar). */
export function moverSala(p, salaId, delta) {
  const i = p.salas.findIndex((s) => s.id === salaId);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= p.salas.length) return fallo('fuera_de_rango');
  [p.salas[i], p.salas[j]] = [p.salas[j], p.salas[i]];
  return BIEN;
}

export function pintarSala(c, p, salaId, color) {
  const sala = salaDeLaPartida(p, salaId);
  if (!sala) return fallo('sala_cerrada');
  if (color !== null && !c.eq.colores.includes(color)) return fallo('color_no_valido');
  sala.color = color;
  return BIEN;
}

export const colorDeSala = (c, p, salaId) => salaDeLaPartida(p, salaId)?.color ?? c.salas.get(salaId)?.color;

// ── Mejoras del museo ─────────────────────────────────────────────────

export function siguienteIdioma(c, p) {
  return c.eq.mejoras.audioguias.idiomas.find((i) => !p.mejoras.audioguias.includes(i.id)) ?? null;
}

export function costeMejora(c, p, tipo) {
  if (tipo === 'audioguias') {
    const idioma = siguienteIdioma(c, p);
    return idioma ? Gran.de(idioma.coste) : null;
  }
  const m = c.eq.mejoras[tipo];
  return m ? exponencial(m.coste, m.crecimiento, p.mejoras[tipo]) : null;
}

export function comprarMejora(c, p, tipo) {
  const coste = costeMejora(c, p, tipo);
  if (!coste) return fallo('al_maximo');
  if (!pagar(p, coste)) return fallo('sin_entradas');
  if (tipo === 'audioguias') p.mejoras.audioguias.push(siguienteIdioma(c, p).id);
  else p.mejoras[tipo] += 1;
  return BIEN;
}

// ── Otros ─────────────────────────────────────────────────────────────

export function renombrarMuseo(p, nombre) {
  const limpio = String(nombre ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!limpio) return fallo('nombre_vacio');
  p.museo.nombre = limpio;
  return BIEN;
}
