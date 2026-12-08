// Lo que opinan los visitantes: reseñas del libro de visitas y hojas de sugerencias.
// Todo nace de los factores de la valoración (juego.js): lo que va bien genera elogios
// y lo que va mal, quejas. Funciones puras salvo registrarResena, que añade a la partida.

import * as J from './juego.js';
import * as H from './horario.js';

const NOMBRES = [
  'Lucía', 'Hugo', 'Martina', 'Mateo', 'Sofía', 'Leo', 'Julia', 'Daniel', 'Paula', 'Álex',
  'Carmen', 'Manuel', 'Noa', 'Pablo', 'Alba', 'Marcos', 'Irene', 'Javier', 'Sara', 'Iker',
  'Elena', 'Omar', 'Aitana', 'Nico', 'Rocío', 'Andrés', 'Lola', 'Bruno', 'Ainhoa', 'Samir',
];
const CIUDADES = [
  'Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Zaragoza', 'Málaga', 'Murcia', 'Palma', 'Bilbao', 'Alicante',
  'Córdoba', 'Valladolid', 'Vigo', 'Gijón', 'Granada', 'Oviedo', 'Pamplona', 'Santander', 'Cáceres', 'Toledo',
];
export const VARIANTES = 3;

const elegir = (lista, azar) => lista[Math.floor(azar() * lista.length)];

/** Elige un factor: pesan más los importantes y los que están muy bien o muy mal. */
function elegirFactor(c, factores, azar) {
  const pesos = Object.entries(c.eq.valoracion.pesos).map(([f, peso]) => [f, peso * (0.3 + Math.abs(factores[f] - 0.5))]);
  let tirada = azar() * pesos.reduce((s, [, w]) => s + w, 0);
  for (const [f, w] of pesos) {
    tirada -= w;
    if (tirada <= 0) return f;
  }
  return pesos.at(-1)[0];
}

const RANGO_RAREZA = { legendaria: 4, epica: 3, rara: 2, comun: 1 };

/** Una obra expuesta al azar, con más probabilidad cuanto más rara. */
function obraDestacada(c, p, filtro = () => true, azar) {
  const ids = Object.keys(p.obras).filter((id) => p.obras[id].sala && filtro(id));
  if (!ids.length) return null;
  const bolsa = ids.flatMap((id) => Array(RANGO_RAREZA[c.obras.get(id)?.rareza] ?? 1).fill(id));
  return elegir(bolsa, azar);
}

/** El servicio que peor cumple lo que espera el público (o el mejor, si mejor = true). */
function servicioExtremo(c, p, mejor) {
  const base = J.visitantesBase(c, p);
  const ratios = Object.keys(c.eq.valoracion.servicios).map((tipo) => {
    const esperado = J.nivelEsperado(c, tipo, base);
    return { tipo, ratio: esperado ? J.nivelServicio(p, tipo) / esperado : 1, nivel: J.nivelServicio(p, tipo) };
  });
  if (mejor) return ratios.filter((r) => r.nivel > 0).sort((a, b) => b.ratio - a.ratio)[0]?.tipo ?? null;
  return ratios.sort((a, b) => a.ratio - b.ratio)[0].tipo;
}

/** Detalles con los que se escribe la reseña; null si no hay de qué hablar. */
function detalles(c, p, factor, positiva, azar) {
  switch (factor) {
    case 'ocupacion': {
      if (positiva) {
        const obra = obraDestacada(c, p, undefined, azar);
        return obra && { obra };
      }
      const sala = [...p.salas].sort((a, b) => J.huecosLibres(p, b.id) - J.huecosLibres(p, a.id))[0];
      return sala && J.huecosLibres(p, sala.id) > 0 ? { sala: sala.id } : null;
    }
    case 'ambientacion': {
      const enSuEpoca = (id) => p.obras[id].sala === c.obras.get(id)?.sala;
      const obra = obraDestacada(c, p, positiva ? enSuEpoca : (id) => !enSuEpoca(id), azar);
      return obra && { obra, sala: p.obras[obra].sala };
    }
    case 'servicios': {
      const servicio = servicioExtremo(c, p, positiva);
      return servicio && { servicio };
    }
    case 'variedad': {
      if (positiva) return {};
      const expuestas = new Set(Object.keys(p.obras).filter((id) => p.obras[id].sala).map((id) => c.obras.get(id)?.sala));
      const falta = c.listaSalas.filter((s) => !expuestas.has(s.id));
      return falta.length ? { epoca: elegir(falta, azar).id } : null;
    }
    case 'obrasMaestras': {
      if (!positiva) return {};
      const obra = obraDestacada(c, p, (id) => ['epica', 'legendaria'].includes(c.obras.get(id)?.rareza), azar);
      return obra && { obra };
    }
    case 'horario': {
      if (positiva) return {};
      // Quien encuentra la puerta cerrada en fin de semana lo dice; si no, se queja de las pocas horas.
      const finde = H.findeCerrado(c, p);
      if (finde.length) return { motivo: 'finde', dia: elegir(finde, azar) };
      return H.horasAlDia(c, p) < c.eq.horario.valoracion.horasReferencia ? { motivo: 'corto' } : null;
    }
    default:
      return null;
  }
}

/**
 * Escribe una reseña nueva a partir de cómo está el museo, o null si aún no hay nada que comentar.
 * La reseña guarda datos, no texto: el texto sale de i18n al pintarla.
 */
export function generarResena(c, p, { azar = Math.random, ahora = new Date() } = {}) {
  if (!Object.values(p.obras).some((o) => o.sala)) return null;
  const firma = () => ({ autor: `${elegir(NOMBRES, azar)} · ${elegir(CIUDADES, azar)}`, fecha: ahora.toISOString() });
  // Mientras dura un evento o un préstamo, parte del público habla de él: así se nota si cuaja.
  const evento = p.programacion?.actual;
  if (evento && azar() < c.eq.dinamizador.resenasSobreEvento) {
    const positiva = azar() < (evento.acogida + 1) / 2;
    return {
      factor: evento.tipo,
      positiva,
      variante: Math.floor(azar() * VARIANTES),
      estrellas: positiva ? 4 + Math.round(azar()) : 1 + Math.round(azar()),
      ...firma(),
      evento: evento.id,
      ...(evento.obra ? { obra: evento.obra } : {}),
    };
  }
  const factores = J.factoresValoracion(c, p);
  for (let intento = 0; intento < 4; intento++) {
    const factor = elegirFactor(c, factores, azar);
    const positiva = azar() < factores[factor];
    const extra = detalles(c, p, factor, positiva, azar);
    if (!extra) continue;
    return {
      factor,
      positiva,
      variante: Math.floor(azar() * VARIANTES),
      estrellas: positiva ? 4 + Math.round(azar()) : 1 + Math.round(azar()),
      ...firma(),
      ...extra,
    };
  }
  return null;
}

/** Añade la reseña al libro de visitas (las más nuevas primero) y cuenta las quejas sin leer. */
export function registrarResena(c, p, resena) {
  if (!resena) return;
  p.opiniones.resenas.unshift(resena);
  p.opiniones.resenas.length = Math.min(p.opiniones.resenas.length, c.eq.valoracion.resenasGuardadas);
  if (!resena.positiva) p.opiniones.sinLeer += 1;
}

export function marcarLeidas(p) {
  p.opiniones.sinLeer = 0;
}

/**
 * Hojas de sugerencias: los factores flojos, del peor al menos malo, con qué hacer.
 * accion: a qué pestaña lleva arreglarlo.
 */
export function sugerencias(c, p) {
  const factores = J.factoresValoracion(c, p);
  const ACCIONES = { ocupacion: 'museo', ambientacion: 'museo', servicios: 'mejoras', variedad: 'coleccion', obrasMaestras: 'coleccion', horario: 'mejoras' };
  return Object.entries(factores)
    .filter(([, valor]) => valor < 0.75)
    .sort((a, b) => a[1] - b[1])
    .map(([factor, valor]) => {
      const extra = detalles(c, p, factor, false, () => 0) ?? {};
      return { factor, valor, accion: ACCIONES[factor], ...extra };
    });
}

/**
 * Cada cierto número de visitantes, uno escribe en el libro de visitas. Con un museo pequeño
 * pasan horas entre reseña y reseña; con uno grande, minutos. Devuelve cuántas se han escrito.
 * maximo limita las que se escriben de golpe (por ejemplo, al volver de una ausencia), y
 * repartirEn (segundos) las fecha a lo largo de ese tiempo en vez de todas en el mismo instante.
 */
export function recibirOpiniones(c, p, visitantes, { maximo = Infinity, repartirEn = 0, azar = Math.random, ahora = new Date() } = {}) {
  const cada = c.eq.valoracion.resenaCadaVisitantes;
  p.opiniones.visitantesDesdeResena += visitantes;
  let escritas = 0;
  const tocan = Math.floor(p.opiniones.visitantesDesdeResena / cada);
  p.opiniones.visitantesDesdeResena -= tocan * cada;
  const n = Math.min(tocan, maximo);
  // De la más antigua a la más reciente, para que la última quede arriba del libro.
  const fechas = Array.from({ length: n }, () => new Date(ahora.getTime() - azar() * repartirEn * 1000)).sort((a, b) => a - b);
  for (const fecha of fechas) {
    const resena = generarResena(c, p, { azar, ahora: fecha });
    if (!resena) continue;
    registrarResena(c, p, resena);
    escritas += 1;
  }
  return escritas;
}
