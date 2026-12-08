// Trabajos que solo se hacen con el museo cerrado: descolgar una obra, trasladarla a otra sala,
// pintar una sala o ampliarla. Se encargan en cualquier momento y los operarios los hacen en
// las horas en que el museo está cerrado (de noche, el día de descanso o en un cierre por obras).
// Así el horario es una decisión: cuantas más horas abre, menos tiempo queda para las obras.
//
// Colgar en un hueco libre una obra del almacén (o recién comprada) no espera: es inmediato.
// Los trabajos avanzan a la vez, cada uno con sus horas, y se guardan en p.trabajos:
//   { id, tipo, obra?, sala, destino?, color?, horas (las que faltan), total }
// Un traslado aparta el hueco de destino (ver juego.huecosLibres) para que nadie lo ocupe antes.
//
// Funciones puras sobre (contenido, partida); el tiempo llega como `ahora` en milisegundos.

import * as J from './juego.js';
import * as H from './horario.js';

const fallo = (motivo) => ({ ok: false, motivo });
const iso = (ms) => new Date(ms).toISOString();
const CASI_CERO = 1e-9;

const lista = (p) => p.trabajos ?? (p.trabajos = []);

/** El trabajo pendiente con una obra (traslado o descolgar), o undefined. */
export const trabajoDeObra = (p, obra) => lista(p).find((t) => t.obra === obra);

/** El trabajo pendiente de ese tipo en esa sala (pintar o ampliar), o undefined. */
export const trabajoDeSala = (p, sala, tipo) => lista(p).find((t) => t.sala === sala && t.tipo === tipo && !t.obra);

/** Trabajos que afectan a una sala: los suyos y los de las obras que salen de ella o van a ella. */
export const trabajosDeSala = (p, sala) => lista(p).filter((t) => t.sala === sala || t.destino === sala);

const quitar = (p, id) => {
  p.trabajos = lista(p).filter((t) => t.id !== id);
};

/** Apunta un trabajo. Si ya estaba encargado igual, no cambia nada (no se pierde lo avanzado). */
function encargar(c, p, trabajo) {
  const previo = lista(p).find((t) => t.id === trabajo.id);
  if (previo && ['tipo', 'destino', 'color'].every((k) => previo[k] === trabajo[k])) return { ok: true };
  const total = c.eq.trabajos.horas[trabajo.tipo];
  quitar(p, trabajo.id);
  lista(p).push({ ...trabajo, horas: total, total });
  return { ok: true, encargado: true };
}

// ── Encargos ──────────────────────────────────────────────────────────

/**
 * Lleva una obra a una sala. Si está en el almacén y hay hueco, se cuelga ya; si está colgada
 * en otra sala, se encarga el traslado. Elegir la sala donde ya está anula un traslado pendiente.
 */
export function moverObra(c, p, id, destino) {
  if (!J.tieneObra(p, id)) return fallo('no_la_tienes');
  if (!J.salaDeLaPartida(p, destino)) return fallo('sala_cerrada');
  const previo = trabajoDeObra(p, id);
  if (previo?.tipo === 'mover' && previo.destino === destino) return { ok: true }; // ya encargado
  if (previo) quitar(p, previo.id);
  const origen = p.obras[id].sala;
  if (origen === destino) return { ok: true };
  if (J.huecosLibres(p, destino) <= 0) {
    if (previo) lista(p).push(previo); // nada cambia
    return fallo('sala_llena');
  }
  if (!origen) return J.exponer(p, id, destino);
  return encargar(c, p, { id: `obra:${id}`, tipo: 'mover', obra: id, sala: origen, destino });
}

/** Encarga descolgar una obra y llevarla al almacén. Si ya está en el almacén, anula lo pendiente. */
export function descolgarObra(c, p, id) {
  if (!J.tieneObra(p, id)) return fallo('no_la_tienes');
  const sala = p.obras[id].sala;
  if (!sala) {
    const previo = trabajoDeObra(p, id);
    if (previo) quitar(p, previo.id);
    return { ok: true };
  }
  return encargar(c, p, { id: `obra:${id}`, tipo: 'descolgar', obra: id, sala });
}

/** Encarga pintar una sala de un color (null = el original). Si ya es de ese color, anula lo pendiente. */
export function pintarSala(c, p, sala, color) {
  const def = J.salaDeLaPartida(p, sala);
  if (!def) return fallo('sala_cerrada');
  if (color !== null && !c.eq.colores.includes(color)) return fallo('color_no_valido');
  if ((def.color ?? null) === color) {
    quitar(p, `pintar:${sala}`);
    return { ok: true };
  }
  return encargar(c, p, { id: `pintar:${sala}`, tipo: 'pintar', sala, color });
}

/** Encarga ampliar una sala con un hueco más. Se paga al encargarla; si se cancela, se devuelve. */
export function ampliarSala(c, p, sala) {
  if (trabajoDeSala(p, sala, 'ampliar')) return fallo('ya_en_obras');
  const coste = J.costeAmpliarSala(c, p, sala);
  if (!coste) return fallo('sala_al_maximo');
  if (p.entradas.menorQue(coste)) return fallo('sin_entradas');
  p.entradas = p.entradas.menos(coste);
  return encargar(c, p, { id: `ampliar:${sala}`, tipo: 'ampliar', sala });
}

/** Anula un trabajo pendiente. Una ampliación devuelve lo que costó. */
export function cancelarTrabajo(c, p, id) {
  const trabajo = lista(p).find((t) => t.id === id);
  if (!trabajo) return fallo('sin_trabajo');
  quitar(p, id);
  if (trabajo.tipo === 'ampliar') p.entradas = p.entradas.mas(J.costeAmpliarSala(c, p, trabajo.sala));
  if (!lista(p).length && p.cierre) p.cierre = null; // sin obras, no hay por qué seguir cerrado
  return { ok: true };
}

// ── Los operarios trabajan ────────────────────────────────────────────

function terminar(c, p, t) {
  if (t.tipo === 'mover') {
    const sala = J.salaDeLaPartida(p, t.destino);
    const cabe = sala && sala.huecos - J.obrasEnSala(p, t.destino).length > 0;
    if (!J.tieneObra(p, t.obra) || !cabe) return { ...t, fallido: true };
    p.obras[t.obra].sala = t.destino;
  } else if (t.tipo === 'descolgar') {
    if (J.tieneObra(p, t.obra)) p.obras[t.obra].sala = null;
  } else if (t.tipo === 'pintar') {
    J.pintarSala(c, p, t.sala, t.color);
  } else if (t.tipo === 'ampliar') {
    const sala = J.salaDeLaPartida(p, t.sala);
    if (!sala) return { ...t, fallido: true };
    sala.huecos = Math.min(c.eq.salas.huecosMaximos, sala.huecos + 1);
  }
  return t;
}

/**
 * Los operarios trabajan unas horas con el museo cerrado: todos los trabajos avanzan a la vez.
 * Devuelve los que han terminado (ya aplicados a la partida).
 */
export function trabajar(c, p, horas) {
  if (!(horas > 0) || !lista(p).length) return [];
  for (const t of p.trabajos) t.horas = Math.max(0, t.horas - horas);
  const hechos = p.trabajos.filter((t) => t.horas <= CASI_CERO);
  if (!hechos.length) return [];
  p.trabajos = p.trabajos.filter((t) => t.horas > CASI_CERO);
  return hechos.map((t) => terminar(c, p, t));
}

// ── Cierre por obras y previsiones ────────────────────────────────────

/** Horas de museo cerrado que faltan para acabarlo todo (los trabajos avanzan a la vez). */
export const horasPendientes = (p) => lista(p).reduce((max, t) => Math.max(max, t.horas), 0);

/**
 * Cuándo terminaría un trabajo que necesita esas horas con el museo cerrado, si se sigue el
 * horario (y el cierre por obras, si lo hay). null si en dos semanas no hay horas suficientes.
 */
export function finEstimado(c, p, horas, ahora) {
  let t = ahora;
  let quedan = horas;
  if (quedan <= CASI_CERO) return ahora;
  const limite = ahora + 14 * 24 * H.HORA;
  while (t < limite) {
    const siguiente = H.siguienteLimite(p, t);
    if (!H.abierto(c, p, t)) {
      const tramo = (siguiente - t) / H.HORA;
      if (tramo >= quedan - CASI_CERO) return t + quedan * H.HORA;
      quedan -= tramo;
    }
    t = siguiente;
  }
  return null;
}

/** Hasta cuándo habría que cerrar ya para terminar todos los trabajos sin esperar al horario. */
export const cierreNecesario = (p, ahora) => ahora + horasPendientes(p) * H.HORA;

/**
 * ¿Merece la pena cerrar por obras? Solo si hay trabajos y cerrar ya los acabaría antes que
 * esperar a las horas en que el museo cierra según su horario.
 */
export function convieneCerrar(c, p, ahora) {
  if (!lista(p).length) return false;
  const conHorario = finEstimado(c, p, horasPendientes(p), ahora);
  return conHorario === null || conHorario > cierreNecesario(p, ahora) + 60e3;
}

/**
 * Cierra el museo ya, hasta que los operarios terminen todo lo pendiente. No entra nadie, pero
 * tampoco se paga el personal de esas horas. Si ya estaba cerrado por obras, alarga el cierre.
 */
export function cerrarPorObras(c, p, ahora) {
  if (!lista(p).length) return fallo('sin_trabajos');
  const hasta = cierreNecesario(p, ahora);
  const yaCerrado = H.enCierre(p, ahora);
  if (yaCerrado && Date.parse(p.cierre.hasta) >= hasta) return { ok: true };
  p.cierre = { desde: yaCerrado ? p.cierre.desde : iso(ahora), hasta: iso(hasta) };
  return { ok: true };
}

/** Vuelve a abrir antes de tiempo (según el horario) aunque queden obras por hacer. */
export function reabrir(p, ahora) {
  if (!H.enCierre(p, ahora)) return fallo('no_cerrado');
  p.cierre = null;
  return { ok: true };
}
