// El dinamizador cultural: de vez en cuando aparece con una propuesta (un evento de unos días
// o el préstamo de una obra). Aceptarla es una apuesta: la acogida del público es aleatoria
// y puede sumar o restar visitantes mientras dure. Al terminar se gana o se pierde prestigio,
// y cancelar a medias corta el efecto pero cuesta prestigio.
//
// Funciones puras sobre (contenido, partida); el tiempo llega como `ahora` en milisegundos
// y el azar como función, para poder probarlo.

import { Gran } from './numeros.js';
import * as J from './juego.js';

const HORA = 3600e3;
const DIA = 24 * HORA;
const fallo = (motivo) => ({ ok: false, motivo });
const iso = (ms) => new Date(ms).toISOString();
const acotar = (x, min, max) => Math.max(min, Math.min(max, x));
const entre = ([a, b], azar) => a + azar() * (b - a);
const enteroEntre = ([a, b], azar) => a + Math.floor(azar() * (b - a + 1));
const elegir = (lista, azar) => lista[Math.floor(azar() * lista.length)];
const expuestas = (p) => Object.values(p.obras).filter((o) => o.sala).length;

// ── Propuestas ────────────────────────────────────────────────────────

/** Amplitud (efecto máximo, en tanto por uno) y sesgo (−1 a 1: cuánto tiende a gustar) de una propuesta. */
export function caracteristicas(c, propuesta) {
  const d = c.eq.dinamizador;
  if (propuesta.tipo === 'prestamo') {
    const rareza = c.obras.get(propuesta.obra)?.rareza;
    return { amplitud: d.prestamo.amplitud[rareza] ?? 0, sesgo: d.prestamo.sesgo[rareza] ?? 0 };
  }
  const evento = c.eventos.get(propuesta.id);
  return { amplitud: evento?.amplitud ?? 0, sesgo: evento?.sesgo ?? 0 };
}

/** Lo que opina el dinamizador de su idea. Es una pista, no una garantía. */
export function confianza(c, propuesta) {
  const { sesgo } = caracteristicas(c, propuesta);
  if (sesgo >= 0.3) return 'alta';
  if (sesgo >= 0.05) return 'media';
  return 'baja';
}

/** Prepara una propuesta: el préstamo de una obra que aún no tienes o un evento que no se ha hecho hace poco. */
export function crearPropuesta(c, p, ahora, { azar = Math.random } = {}) {
  const d = c.eq.dinamizador;
  const prestables = c.listaObras.filter((o) => !J.tieneObra(p, o.id) && d.prestamo.sesgo[o.rareza] !== undefined);
  let propuesta;
  if (prestables.length && azar() < d.probabilidadPrestamo) {
    const obra = elegir(prestables, azar);
    propuesta = { tipo: 'prestamo', id: 'prestamo', obra: obra.id, dias: enteroEntre(d.prestamo.dias, azar) };
  } else {
    const recientes = new Set(p.programacion.historial.slice(0, 3).map((h) => h.id));
    const nuevos = c.listaEventos.filter((e) => !recientes.has(e.id));
    const evento = elegir(nuevos.length ? nuevos : c.listaEventos, azar);
    propuesta = { tipo: 'evento', id: evento.id, dias: enteroEntre(evento.dias, azar) };
  }
  propuesta.caduca = iso(ahora + d.propuestaCaducaHoras * HORA);
  return propuesta;
}

/** Decide cuándo vuelve el dinamizador. */
function programarVisita(c, p, desde, azar, primera = false) {
  const d = c.eq.dinamizador;
  p.programacion.proximaVisita = iso(desde + entre(primera ? d.primeraVisitaHoras : d.visitaCadaHoras, azar) * HORA);
}

/** Acepta la propuesta pendiente: empieza el evento y se decide (en secreto) cómo lo recibe el público. */
export function aceptarPropuesta(c, p, ahora, { azar = Math.random } = {}) {
  const prog = p.programacion;
  const propuesta = prog.propuesta;
  if (!propuesta) return fallo('sin_propuesta');
  if (prog.actual) return fallo('evento_en_curso');
  if (propuesta.tipo === 'prestamo' && J.tieneObra(p, propuesta.obra)) {
    prog.propuesta = null;
    programarVisita(c, p, ahora, azar);
    return fallo('ya_la_tienes');
  }
  const { amplitud, sesgo } = caracteristicas(c, propuesta);
  const acogida = acotar(sesgo + (azar() * 2 - 1) * c.eq.dinamizador.acogidaAzar, -1, 1);
  prog.actual = {
    tipo: propuesta.tipo,
    id: propuesta.id,
    ...(propuesta.obra ? { obra: propuesta.obra } : {}),
    inicio: iso(ahora),
    fin: iso(ahora + propuesta.dias * DIA),
    acogida,
    amplitud,
  };
  prog.propuesta = null;
  prog.proximaVisita = null;
  return { ok: true };
}

/** Dice que no: sin penalización, el dinamizador volverá más adelante con otra idea. */
export function rechazarPropuesta(c, p, ahora, { azar = Math.random } = {}) {
  if (!p.programacion.propuesta) return fallo('sin_propuesta');
  p.programacion.propuesta = null;
  programarVisita(c, p, ahora, azar);
  return { ok: true };
}

// ── Evento en curso ───────────────────────────────────────────────────

/** La acogida no se sabe hasta que el público ha tenido tiempo de verlo. */
export function acogidaRevelada(c, p, ahora) {
  const actual = p.programacion.actual;
  return Boolean(actual) && ahora - Date.parse(actual.inicio) >= c.eq.dinamizador.revelarTrasHoras * HORA;
}

/** exito, fracaso o neutro según la acogida. */
export function resultadoDe(c, acogida) {
  const neutra = c.eq.dinamizador.acogidaNeutra;
  if (acogida > neutra) return 'exito';
  if (acogida < -neutra) return 'fracaso';
  return 'neutro';
}

function terminar(c, p, cancelado, cuando, azar) {
  const d = c.eq.dinamizador;
  const actual = p.programacion.actual;
  const resultado = cancelado ? 'cancelado' : resultadoDe(c, actual.acogida);
  const prestigio = {
    cancelado: d.prestigioCancelar,
    exito: Math.max(1, Math.round(actual.acogida * d.prestigioExito)),
    fracaso: d.prestigioFracaso,
    neutro: 0,
  }[resultado];
  p.prestigio = (p.prestigio ?? 0) + prestigio;
  const entrada = { tipo: actual.tipo, id: actual.id, obra: actual.obra, resultado, prestigio, fin: iso(cuando) };
  p.programacion.historial.unshift(entrada);
  p.programacion.historial.length = Math.min(p.programacion.historial.length, d.historial);
  p.programacion.actual = null;
  programarVisita(c, p, cuando, azar);
  return entrada;
}

/** Cancela el evento en curso: el efecto termina ya, a cambio de perder prestigio. */
export function cancelarEvento(c, p, ahora, { azar = Math.random } = {}) {
  if (!p.programacion.actual) return fallo('sin_evento');
  return { ok: true, ...terminar(c, p, true, ahora, azar) };
}

// ── Paso del tiempo ───────────────────────────────────────────────────

/** Trae al dinamizador cuando toca y retira las propuestas que nadie ha contestado. */
function revisarVisita(c, p, ahora, azar, cambios) {
  const prog = p.programacion;
  if (prog.propuesta && Date.parse(prog.propuesta.caduca) <= ahora) {
    prog.propuesta = null;
    cambios.caducada = true;
    programarVisita(c, p, ahora, azar);
  }
  if (prog.actual || prog.propuesta || expuestas(p) < c.eq.dinamizador.obrasMinimas) return;
  if (!prog.proximaVisita) {
    programarVisita(c, p, ahora, azar, prog.historial.length === 0);
  } else if (Date.parse(prog.proximaVisita) <= ahora) {
    prog.propuesta = crearPropuesta(c, p, ahora, { azar });
    cambios.propuesta = true;
  }
}

/**
 * Hace avanzar el museo del instante desde al instante ahora (milisegundos de reloj; en una
 * ausencia larga, desde ya viene recortado al tope). Solo cuentan las horas abiertas.
 * Si el evento termina por medio, cada tramo se cobra con su efecto.
 * Devuelve lo ganado y qué ha cambiado: evento terminado, propuesta nueva o caducada.
 */
export function avanzarConProgramacion(c, p, { desde, ahora, azar = Math.random }) {
  const ganado = {
    visitantes: 0, entradas: Gran.CERO, ingresos: Gran.CERO, gastos: Gran.CERO, horasAbierto: 0,
    terminado: null, propuesta: false, caducada: false,
  };
  const sumar = (r) => {
    ganado.visitantes += r.visitantes;
    ganado.horasAbierto += r.horasAbierto;
    for (const k of ['entradas', 'ingresos', 'gastos']) ganado[k] = ganado[k].mas(r[k]);
  };
  const actual = p.programacion.actual;
  const fin = actual ? Date.parse(actual.fin) : Infinity;
  if (fin <= ahora) {
    const corte = acotar(fin, desde, ahora);
    sumar(J.avanzar(c, p, desde, corte));
    ganado.terminado = terminar(c, p, false, corte, azar);
    sumar(J.avanzar(c, p, corte, ahora));
  } else {
    sumar(J.avanzar(c, p, desde, ahora));
  }
  revisarVisita(c, p, ahora, azar, ganado);
  return ganado;
}
