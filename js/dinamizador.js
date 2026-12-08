// El dinamizador cultural: de vez en cuando aparece con una propuesta (un evento de unos días
// o el préstamo de una obra). Aceptarla es una apuesta: la acogida del público es aleatoria
// y puede sumar o restar visitantes mientras dure. Al terminar se gana o se pierde prestigio,
// y cancelar a medias corta el efecto pero cuesta prestigio.
//
// Algunos eventos tienen fecha (Navidad, Semana Santa, el Día de los Museos…): solo se
// proponen en ella, una vez al año, y el dinamizador no deja pasar la ocasión.
//
// Funciones puras sobre (contenido, partida); el tiempo llega como `ahora` en milisegundos
// y el azar como función, para poder probarlo.

import * as J from './juego.js';
import * as K from './calendario.js';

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

/** ¿Ese evento solo se propone en una fecha señalada? */
export const tieneFecha = (evento) => Boolean(evento?.fecha);

/** Clave con la que se recuerda que un evento con fecha ya se propuso ese año. */
const claveFecha = (evento, v) => `${evento.id}:${v.anio}`;

/**
 * El evento con fecha que toca proponer ahora (dentro de su ventana, contando los días de
 * antelación, y sin haberlo propuesto ya este año), con su ventana; o null.
 */
export function eventoDeFecha(c, p, ahora) {
  const hechas = new Set(p.programacion.fechadas ?? []);
  for (const evento of c.listaEventos) {
    if (!tieneFecha(evento)) continue;
    const v = K.ventana(evento.fecha, ahora, evento.antelacion ?? 0);
    if (v && !hechas.has(claveFecha(evento, v))) return { evento, ventana: v };
  }
  return null;
}

/**
 * Prepara una propuesta. Si es la fecha de algún evento, ese; si no, el préstamo de una obra
 * que aún no tienes o un evento sin fecha que no se ha hecho hace poco.
 */
export function crearPropuesta(c, p, ahora, { azar = Math.random } = {}) {
  const d = c.eq.dinamizador;
  const deFecha = eventoDeFecha(c, p, ahora);
  if (deFecha) {
    const { evento, ventana } = deFecha;
    const fechadas = p.programacion.fechadas ?? (p.programacion.fechadas = []);
    fechadas.unshift(claveFecha(evento, ventana));
    fechadas.length = Math.min(fechadas.length, d.fechadasGuardadas);
    return {
      tipo: 'evento',
      id: evento.id,
      dias: enteroEntre(evento.dias, azar),
      caduca: iso(Math.min(ahora + d.propuestaCaducaHoras * HORA, ventana.fin)),
    };
  }
  const prestables = c.listaObras.filter((o) => !J.tieneObra(p, o.id) && d.prestamo.sesgo[o.rareza] !== undefined);
  let propuesta;
  if (prestables.length && azar() < d.probabilidadPrestamo) {
    const obra = elegir(prestables, azar);
    propuesta = { tipo: 'prestamo', id: 'prestamo', obra: obra.id, dias: enteroEntre(d.prestamo.dias, azar) };
  } else {
    const recientes = new Set(p.programacion.historial.slice(0, 3).map((h) => h.id));
    const sinFecha = c.listaEventos.filter((e) => !tieneFecha(e));
    const nuevos = sinFecha.filter((e) => !recientes.has(e.id));
    const evento = elegir(nuevos.length ? nuevos : sinFecha, azar);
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

function terminar(c, p, cancelado, cuando, azar = Math.random) {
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

/** Si el evento en curso termina en ese instante o antes, lo cierra y devuelve cómo ha ido (o null). */
export function terminarSiToca(c, p, instante, { azar = Math.random } = {}) {
  const actual = p.programacion.actual;
  if (!actual || Date.parse(actual.fin) > instante) return null;
  return terminar(c, p, false, instante, azar);
}

/**
 * Trae al dinamizador cuando toca y retira las propuestas que nadie ha contestado.
 * Si es la fecha de un evento, vuelve enseguida para no dejarla pasar.
 * Anota en cambios si hay propuesta nueva o si ha caducado la anterior.
 */
export function revisarVisita(c, p, ahora, { azar = Math.random, cambios = {} } = {}) {
  const prog = p.programacion;
  const d = c.eq.dinamizador;
  if (prog.propuesta && Date.parse(prog.propuesta.caduca) <= ahora) {
    prog.propuesta = null;
    cambios.caducada = true;
    programarVisita(c, p, ahora, azar);
  }
  if (prog.actual || prog.propuesta || expuestas(p) < d.obrasMinimas) return cambios;
  const pronto = ahora + d.primeraVisitaHoras[1] * HORA;
  if (!prog.proximaVisita || (eventoDeFecha(c, p, ahora) && Date.parse(prog.proximaVisita) > pronto)) {
    programarVisita(c, p, ahora, azar, prog.historial.length === 0 || Boolean(eventoDeFecha(c, p, ahora)));
  } else if (Date.parse(prog.proximaVisita) <= ahora) {
    prog.propuesta = crearPropuesta(c, p, ahora, { azar });
    cambios.propuesta = true;
  }
  return cambios;
}
