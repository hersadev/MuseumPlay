// Horario de apertura y afluencia. El museo vive en la hora real del dispositivo: abre y cierra
// según el horario que elige el jugador, y la gente que llega depende de la hora y del día
// (poca a primera hora, más por la tarde; escolares entre semana por la mañana, familias y
// turistas el fin de semana).
//
// Funciones puras: el tiempo llega como milisegundos o Date y se lee en hora local.
// Los días van como en Date.getDay(): 0 = domingo, 1 = lunes… 6 = sábado.

export const HORA = 3600e3;
export const DIAS_SEMANA = [1, 2, 3, 4, 5, 6, 0]; // de lunes a domingo, como se muestran
const FIN_DE_SEMANA = [6, 0];

/** Horario que trae una partida nueva: de 10:00 a 20:00, cerrado los lunes. */
export function horarioInicial(c) {
  const { abre, cierra, cerrado } = c.eq.horario.porDefecto;
  return { abre, cierra, cerrado: [...cerrado] };
}

const horarioDe = (c, p) => p.horario ?? horarioInicial(c);

/** ¿Está abierto el museo en ese momento? */
export function abierto(c, p, fecha) {
  const f = new Date(fecha);
  const { abre, cierra, cerrado } = horarioDe(c, p);
  const h = f.getHours();
  return !cerrado.includes(f.getDay()) && h >= abre && h < cierra;
}

/** Gente que llega en esa hora y ese día, relativa a una hora normal (1). Sin horario, a cualquier hora. */
export function afluenciaBruta(c, fecha) {
  const f = new Date(fecha);
  const { porHora, porDia } = c.eq.horario.afluencia;
  return porHora[f.getHours()] * porDia[f.getDay()];
}

/** Afluencia con el museo abierto, o 0 si está cerrado. */
export const afluencia = (c, p, fecha) => (abierto(c, p, fecha) ? afluenciaBruta(c, fecha) : 0);

/**
 * Recorre un tramo de reloj hora a hora y suma:
 *   abiertas    horas con el museo abierto (el personal cobra por ellas)
 *   efectivas   horas abiertas ponderadas por la afluencia (lo que cuenta para los visitantes)
 */
export function recorrer(c, p, desde, hasta) {
  let abiertas = 0;
  let efectivas = 0;
  let t = desde;
  while (t < hasta) {
    const f = new Date(t);
    let siguiente = new Date(f.getFullYear(), f.getMonth(), f.getDate(), f.getHours() + 1).getTime();
    if (siguiente <= t) siguiente = t + HORA; // por si un cambio de hora deja el límite atrás
    const fin = Math.min(siguiente, hasta);
    if (abierto(c, p, f)) {
      const horas = (fin - t) / HORA;
      abiertas += horas;
      efectivas += horas * afluenciaBruta(c, f);
    }
    t = fin;
  }
  return { abiertas, efectivas };
}

/** Horas que abre el museo cada día que abre. */
export const horasAlDia = (c, p) => horarioDe(c, p).cierra - horarioDe(c, p).abre;

/** Horas que abre a la semana. */
export const horasSemana = (c, p) => horasAlDia(c, p) * (7 - horarioDe(c, p).cerrado.length);

/** Días de fin de semana en que cierra (para las quejas). */
export const findeCerrado = (c, p) => FIN_DE_SEMANA.filter((d) => horarioDe(c, p).cerrado.includes(d));

/** Abrir los siete días obliga a contratar un turno más. */
export const sinDescanso = (c, p) => horarioDe(c, p).cerrado.length === 0;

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

/** Comprueba y aplica un horario nuevo. */
export function cambiarHorario(c, p, { abre, cierra, cerrado }) {
  const minimo = c.eq.horario.horasMinimas;
  abre = Number(abre);
  cierra = Number(cierra);
  const dias = [...new Set((cerrado ?? []).map(Number))];
  if (!Number.isInteger(abre) || !Number.isInteger(cierra) || abre < 0 || cierra > 24) return { ok: false, motivo: 'horario_no_valido' };
  if (cierra - abre < minimo) return { ok: false, motivo: 'horario_corto' };
  if (dias.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return { ok: false, motivo: 'horario_no_valido' };
  if (dias.length >= 7) return { ok: false, motivo: 'horario_sin_dias' };
  p.horario = { abre, cierra, cerrado: dias.sort() };
  return { ok: true };
}

/**
 * Próxima vez que el museo cambia de estado (abre o cierra), buscando hasta una semana.
 * Devuelve { abierto, cambio } con cambio en milisegundos (null si no cambia nunca).
 */
export function proximoCambio(c, p, ahora) {
  const estado = abierto(c, p, ahora);
  const f = new Date(ahora);
  for (let i = 1; i <= 24 * 8; i++) {
    const t = new Date(f.getFullYear(), f.getMonth(), f.getDate(), f.getHours() + i).getTime();
    if (abierto(c, p, t) !== estado) return { abierto: estado, cambio: t };
  }
  return { abierto: estado, cambio: null };
}

/**
 * Quién viene a esa hora: reparto entre escolares, adultos, familias y turistas (suma 1).
 * Entre semana por la mañana hay grupos escolares (salvo en vacaciones de verano);
 * el fin de semana, familias y turistas.
 */
export function publico(c, fecha) {
  const f = new Date(fecha);
  const pub = c.eq.horario.publico;
  const finde = FIN_DE_SEMANA.includes(f.getDay());
  const reparto = { ...(finde ? pub.finde : f.getHours() < pub.mananaHasta ? pub.laborableManana : pub.laborableTarde) };
  if (pub.vacacionesEscolares.includes(f.getMonth() + 1) && reparto.escolares) {
    reparto.turistas = (reparto.turistas ?? 0) + reparto.escolares;
    reparto.escolares = 0;
  }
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
