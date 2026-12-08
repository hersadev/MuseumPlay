// Horario de apertura y afluencia. El museo vive en la hora real del dispositivo: abre y cierra
// según el horario que elige el jugador, y la gente que llega depende de la hora y del día
// (poca a primera hora, más por la tarde; escolares entre semana por la mañana, familias y
// turistas el fin de semana).
//
// El calendario también cuenta: los festivos abren con el horario del domingo y vienen como un
// domingo, los puentes traen más gente, y el verano, la Navidad o la Semana Santa cambian
// cuánta gente viene y quién (ver calendario.js).
//
// Funciones puras: el tiempo llega como milisegundos o Date y se lee en hora local.
// Los días van como en Date.getDay(): 0 = domingo, 1 = lunes… 6 = sábado.

import * as K from './calendario.js';

export const HORA = 3600e3;
export const DIAS_SEMANA = [1, 2, 3, 4, 5, 6, 0]; // de lunes a domingo, como se muestran
const FIN_DE_SEMANA = [6, 0];

/**
 * Horario semanal { dias: [7] } a partir de uno resumido { abre, cierra, cerrado } (el mismo
 * horario todos los días salvo los que cierra). Si ya es semanal, devuelve una copia.
 */
export function semana(horario) {
  if (Array.isArray(horario?.dias)) return { dias: horario.dias.map((d) => (d ? { abre: d.abre, cierra: d.cierra } : null)) };
  const { abre, cierra, cerrado = [] } = horario;
  return { dias: Array.from({ length: 7 }, (_, d) => (cerrado.includes(d) ? null : { abre, cierra })) };
}

/** Horario de cada día de la semana: { abre, cierra } o null si cierra. */
const dias = (c, p) => (p.horario?.dias ?? semana(c.eq.horario.porDefecto).dias);
export const horarioDelDia = (c, p, dia) => dias(c, p)[dia];

/** Horario de esa fecha concreta: el de su día de la semana, o el del domingo si es festivo. */
export function horarioDeFecha(c, p, fecha) {
  const f = new Date(fecha);
  return horarioDelDia(c, p, K.tipoDeDia(c, f).festivo ? 0 : f.getDay());
}

// ── Cierre por obras ──────────────────────────────────────────────────

/** ¿Está cerrado por obras en ese momento (aunque el horario diga que abre)? */
export function enCierre(p, fecha) {
  if (!p.cierre) return false;
  const t = new Date(fecha).getTime();
  return t >= Date.parse(p.cierre.desde) && t < Date.parse(p.cierre.hasta);
}

// ── Jornada de inauguración ───────────────────────────────────────────

/** Empieza la inauguración: durante unas horas el museo abre sin horario y vienen curiosos a cualquier hora. */
export function inaugurar(c, p, ahora) {
  p.inauguracion = new Date(ahora + c.eq.horario.inauguracion.horas * HORA).toISOString();
}

/** ¿Está el museo en su jornada de inauguración? */
export const enInauguracion = (p, fecha) => Boolean(p.inauguracion) && new Date(fecha).getTime() < Date.parse(p.inauguracion);

/** ¿Abriría ese momento según el horario de ese día (sin contar la inauguración ni las obras)? */
function abiertoSegunHorario(c, p, fecha) {
  const f = new Date(fecha);
  const hoy = horarioDeFecha(c, p, f);
  const h = f.getHours();
  return Boolean(hoy) && h >= hoy.abre && h < hoy.cierra;
}

/** ¿Está abierto el museo en ese momento? */
export const abierto = (c, p, fecha) => !enCierre(p, fecha) && (enInauguracion(p, fecha) || abiertoSegunHorario(c, p, fecha));

/**
 * Lo que el calendario hace con la afluencia de ese día: los festivos y los puentes sustituyen
 * al factor del día de la semana, y cada fecha señalada (verano, Navidad…) la multiplica.
 */
export function factorDelDia(c, fecha) {
  const f = new Date(fecha);
  const { dia, fechas } = K.efectoDelDia(c, f);
  return (dia ?? c.eq.horario.afluencia.porDia[f.getDay()]) * fechas;
}

/** Gente que llega en esa hora y ese día, relativa a una hora normal (1). Sin horario, a cualquier hora. */
export function afluenciaBruta(c, fecha) {
  const f = new Date(fecha);
  return c.eq.horario.afluencia.porHora[f.getHours()] * factorDelDia(c, f);
}

/** Afluencia con el museo abierto, o 0 si está cerrado. En la inauguración viene gente hasta de noche. */
export function afluencia(c, p, fecha) {
  if (!abierto(c, p, fecha)) return 0;
  const bruta = afluenciaBruta(c, fecha);
  return enInauguracion(p, fecha) ? Math.max(bruta, c.eq.horario.inauguracion.afluenciaMinima) : bruta;
}

/** Siguiente límite de hora en punto tras t (o t + 1 h si un cambio de hora lo deja atrás). */
export function siguienteHora(t) {
  const f = new Date(t);
  const siguiente = new Date(f.getFullYear(), f.getMonth(), f.getDate(), f.getHours() + 1).getTime();
  return siguiente > t ? siguiente : t + HORA;
}

/**
 * Siguiente instante en que puede cambiar el estado del museo: la próxima hora en punto, o
 * antes si termina la inauguración o empieza o acaba un cierre por obras.
 */
export function siguienteLimite(p, t) {
  let siguiente = siguienteHora(t);
  for (const corte of [p.inauguracion, p.cierre?.desde, p.cierre?.hasta]) {
    const ms = corte ? Date.parse(corte) : NaN;
    if (ms > t) siguiente = Math.min(siguiente, ms);
  }
  return siguiente;
}

/**
 * Recorre un tramo de reloj hora a hora y suma:
 *   abiertas    horas con el museo abierto (el personal cobra por ellas)
 *   efectivas   horas abiertas ponderadas por la afluencia (lo que cuenta para los visitantes)
 *   cerradas    horas con el museo cerrado (cuando pueden trabajar los operarios)
 */
export function recorrer(c, p, desde, hasta) {
  let abiertas = 0;
  let efectivas = 0;
  let cerradas = 0;
  let t = desde;
  while (t < hasta) {
    const f = new Date(t);
    const fin = Math.min(siguienteLimite(p, t), hasta);
    const horas = (fin - t) / HORA;
    if (abierto(c, p, f)) {
      abiertas += horas;
      efectivas += horas * afluencia(c, p, f);
    } else {
      cerradas += horas;
    }
    t = fin;
  }
  return { abiertas, efectivas, cerradas };
}

const diasAbiertos = (c, p) => dias(c, p).filter(Boolean);

/** Horas que abre a la semana. */
export const horasSemana = (c, p) => diasAbiertos(c, p).reduce((s, d) => s + d.cierra - d.abre, 0);

/** Horas que abre de media cada día que abre. */
export const horasAlDia = (c, p) => horasSemana(c, p) / Math.max(1, diasAbiertos(c, p).length);

/** Días de fin de semana en que cierra (para las quejas). */
export const findeCerrado = (c, p) => FIN_DE_SEMANA.filter((d) => !horarioDelDia(c, p, d));

/** Abrir los siete días obliga a contratar un turno más. */
export const sinDescanso = (c, p) => diasAbiertos(c, p).length === 7;

/**
 * Qué le parece el horario al público, de 0 a 1: sobre todo que abra el fin de semana,
 * y también que abra horas suficientes cada día.
 */
export function factorHorario(c, p) {
  const { pesoFinde, horasReferencia } = c.eq.horario.valoracion;
  const finde = 1 - findeCerrado(c, p).length / FIN_DE_SEMANA.length;
  const horas = Math.min(1, horasAlDia(c, p) / horasReferencia);
  return pesoFinde * finde + (1 - pesoFinde) * horas;
}

/**
 * Comprueba y aplica un horario nuevo: siete días (0 = domingo), cada uno { abre, cierra } o null
 * si cierra. Cada día abierto tiene que abrir al menos horasMinimas seguidas. Si algo no vale, no cambia nada.
 */
export function cambiarHorario(c, p, nuevos) {
  const minimo = c.eq.horario.horasMinimas;
  if (!Array.isArray(nuevos) || nuevos.length !== 7) return { ok: false, motivo: 'horario_no_valido' };
  const limpios = [];
  for (let d = 0; d < 7; d++) {
    if (!nuevos[d]) {
      limpios.push(null);
      continue;
    }
    const abre = Number(nuevos[d].abre);
    const cierra = Number(nuevos[d].cierra);
    if (!Number.isInteger(abre) || !Number.isInteger(cierra) || abre < 0 || cierra > 24) return { ok: false, motivo: 'horario_no_valido' };
    if (cierra - abre < minimo) return { ok: false, motivo: 'horario_corto', dia: d };
    limpios.push({ abre, cierra });
  }
  if (!limpios.some(Boolean)) return { ok: false, motivo: 'horario_sin_dias' };
  p.horario = { dias: limpios };
  return { ok: true };
}

/**
 * Próxima vez que el museo cambia de estado (abre o cierra), buscando hasta una semana.
 * Devuelve { abierto, cambio, inauguracion } con cambio en milisegundos (null si no cambia nunca).
 * Durante la inauguración, el cambio es su final (o el cierre de ese día, si a esa hora toca abrir).
 */
export function proximoCambio(c, p, ahora) {
  if (enCierre(p, ahora)) {
    const fin = Date.parse(p.cierre.hasta);
    if (abierto(c, p, fin)) return { abierto: false, cambio: fin, inauguracion: false, obras: true };
    return { ...buscarCambio(c, p, fin, false), inauguracion: false, obras: true };
  }
  if (enInauguracion(p, ahora)) {
    const fin = Date.parse(p.inauguracion);
    if (!abiertoSegunHorario(c, p, fin)) return { abierto: true, cambio: fin, inauguracion: true };
    return { ...buscarCambio(c, p, fin, true), inauguracion: true };
  }
  return { ...buscarCambio(c, p, ahora, abierto(c, p, ahora)), inauguracion: false };
}

function buscarCambio(c, p, desde, estado) {
  const f = new Date(desde);
  for (let i = 1; i <= 24 * 8; i++) {
    const t = new Date(f.getFullYear(), f.getMonth(), f.getDate(), f.getHours() + i).getTime();
    if (abiertoSegunHorario(c, p, t) !== estado) return { abierto: estado, cambio: t };
  }
  return { abierto: estado, cambio: null };
}

/**
 * Quién viene a esa hora: reparto entre escolares, adultos, familias y turistas (suma 1).
 * Entre semana por la mañana hay grupos escolares (salvo en vacaciones, festivos y puentes,
 * cuando los niños vienen con su familia);
 * el fin de semana y los festivos, familias y turistas. En verano y Semana Santa vienen más
 * turistas, y en Navidad, más familias.
 */
export function publico(c, fecha) {
  const f = new Date(fecha);
  const pub = c.eq.horario.publico;
  const tipo = K.tipoDeDia(c, f);
  const comoFinde = tipo.finde || tipo.festivo || tipo.puente;
  const reparto = { ...(comoFinde ? pub.finde : f.getHours() < pub.mananaHasta ? pub.laborableManana : pub.laborableTarde) };
  // Sin colegio, los niños vienen con su familia en vez de con la clase.
  if (tipo.sinColegio && reparto.escolares) {
    reparto.familias = (reparto.familias ?? 0) + reparto.escolares;
    reparto.escolares = 0;
  }
  // Cada fecha señalada suma su público y luego se reparte de nuevo para que sume 1.
  for (const id of tipo.fechas) {
    for (const [quien, extra] of Object.entries(c.eq.calendario.fechas[id]?.publico ?? {})) {
      reparto[quien] = (reparto[quien] ?? 0) + extra;
    }
  }
  const total = Object.values(reparto).reduce((a, b) => a + b, 0);
  for (const quien of Object.keys(reparto)) reparto[quien] /= total;
  return reparto;
}

/** El tipo de público que más abunda a esa hora. */
export function publicoPrincipal(c, fecha) {
  return Object.entries(publico(c, fecha)).sort((a, b) => b[1] - a[1])[0][0];
}

// Salida y puesta de sol aproximadas (hora local peninsular) para cada mes.
const SOL = [
  [8.6, 18.2], [8.2, 18.8], [7.6, 19.3], [7.9, 20.9], [7.2, 21.4], [6.8, 21.8],
  [7.0, 21.8], [7.5, 21.3], [8.0, 20.5], [8.5, 19.6], [8.1, 18.0], [8.5, 17.9],
];

/** 'dia', 'crepusculo' o 'noche' según la hora y el mes, para pintar las ventanas. */
export function luz(fecha) {
  const f = new Date(fecha);
  const [sale, se] = SOL[f.getMonth()];
  const h = f.getHours() + f.getMinutes() / 60;
  if (h < sale - 0.5 || h >= se + 0.5) return 'noche';
  if (h < sale + 0.5 || h >= se - 0.5) return 'crepusculo';
  return 'dia';
}
