// Calendario real: festivos nacionales de España, puentes, temporadas (verano, Navidad,
// Semana Santa…) y días señalados como el Día Internacional de los Museos (18 de mayo).
// Cambian cuánta gente viene y quién, y el dinamizador propone algunos eventos solo en su fecha.
//
// Funciones puras: las fechas se leen en hora local. Un «día» es la medianoche local de ese día.

const DIA_MS = 864e5;

/** Medianoche local del día de esa fecha. */
export const dia = (fecha) => {
  const f = new Date(fecha);
  return new Date(f.getFullYear(), f.getMonth(), f.getDate());
};
const sumarDias = (f, n) => new Date(f.getFullYear(), f.getMonth(), f.getDate() + n);
const clave = (f) => `${f.getMonth() + 1}-${f.getDate()}`;

/** Domingo de Pascua de ese año (calendario gregoriano, algoritmo de Meeus/Jones/Butcher). */
export function pascua(anio) {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const diaMes = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(anio, mes - 1, diaMes);
}

// Festivos nacionales de fecha fija (mes-día). El Viernes Santo se calcula cada año.
const FESTIVOS_FIJOS = {
  '1-1': 'ano-nuevo',
  '1-6': 'reyes',
  '5-1': 'trabajo',
  '8-15': 'asuncion',
  '10-12': 'fiesta-nacional',
  '11-1': 'todos-los-santos',
  '12-6': 'constitucion',
  '12-8': 'inmaculada',
  '12-25': 'navidad',
};

/** Id del festivo nacional de ese día (por ejemplo, 'reyes'), o null si no es festivo. */
export function festivo(fecha) {
  const f = dia(fecha);
  const fijo = FESTIVOS_FIJOS[clave(f)];
  if (fijo) return fijo;
  return f.getTime() === sumarDias(pascua(f.getFullYear()), -2).getTime() ? 'viernes-santo' : null;
}

const esFinde = (f) => f.getDay() === 0 || f.getDay() === 6;
const noLaborable = (f) => esFinde(f) || Boolean(festivo(f));

/**
 * ¿Es día de puente? Un día laborable que queda entre un festivo y el fin de semana (o entre
 * dos festivos), como el lunes antes de un festivo en martes o el viernes tras uno en jueves.
 */
export function puente(fecha) {
  const f = dia(fecha);
  if (noLaborable(f)) return false;
  const antes = sumarDias(f, -1);
  const despues = sumarDias(f, 1);
  return noLaborable(antes) && noLaborable(despues) && Boolean(festivo(antes) || festivo(despues));
}

// ── Fechas señaladas (ventanas de días) ───────────────────────────────

/**
 * Cada fecha señalada da, para un año, el día en que empieza y el último día (incluido).
 * Las que cruzan el año (Navidad) empiezan en el año indicado y terminan en el siguiente.
 */
const FECHAS = {
  carnaval: (a) => {
    const p = pascua(a);
    return [sumarDias(p, -52), sumarDias(p, -47)]; // de jueves lardero a martes de carnaval
  },
  'san-valentin': (a) => [new Date(a, 1, 14), new Date(a, 1, 14)],
  'semana-santa': (a) => {
    const p = pascua(a);
    return [sumarDias(p, -7), sumarDias(p, 1)]; // de Domingo de Ramos a Lunes de Pascua
  },
  'dia-libro': (a) => [new Date(a, 3, 23), new Date(a, 3, 23)],
  'dia-museos': (a) => [new Date(a, 4, 18), new Date(a, 4, 18)],
  verano: (a) => [new Date(a, 6, 1), new Date(a, 7, 31)],
  difuntos: (a) => [new Date(a, 9, 31), new Date(a, 10, 2)], // Halloween, Todos los Santos y Difuntos
  navidad: (a) => [new Date(a, 11, 22), new Date(a + 1, 0, 6)],
};
export const FECHAS_SENALADAS = Object.keys(FECHAS);

/**
 * La aparición de una fecha señalada que contiene ese momento (con antelacion días de margen
 * antes de que empiece), o null. Devuelve { id, anio, inicio, fin } con inicio a medianoche
 * del primer día y fin a medianoche del día siguiente al último.
 */
export function ventana(id, fecha, antelacion = 0) {
  const f = dia(fecha);
  for (const anio of [f.getFullYear() - 1, f.getFullYear(), f.getFullYear() + 1]) {
    const [desde, hasta] = FECHAS[id](anio);
    const inicio = sumarDias(desde, -antelacion);
    const fin = sumarDias(hasta, 1);
    if (f >= inicio && f < fin) return { id, anio, inicio: desde.getTime(), fin: fin.getTime() };
  }
  return null;
}

/** Fechas señaladas en curso ese día (por ejemplo, ['navidad']). */
export const fechasDe = (fecha) => FECHAS_SENALADAS.filter((id) => ventana(id, fecha));

// El bucle de juego pregunta por el mismo día muchas veces por segundo: se recuerda.
const cache = new Map();
function infoDia(f) {
  const t = f.getTime();
  let info = cache.get(t);
  if (!info) {
    if (cache.size > 400) cache.clear();
    info = { festivo: festivo(f), puente: puente(f), fechas: fechasDe(f) };
    cache.set(t, info);
  }
  return info;
}

/**
 * Cómo es ese día para el museo:
 *   festivo    id del festivo nacional o null
 *   puente     si es día de puente
 *   finde      sábado o domingo
 *   fechas     fechas señaladas en curso
 *   sinColegio no hay grupos escolares (vacaciones, festivos, puentes y fines de semana)
 */
export function tipoDeDia(c, fecha) {
  const f = dia(fecha);
  const { festivo: fest, puente: esPuente, fechas } = infoDia(f);
  const vacaciones = c.eq.calendario.vacacionesEscolares;
  return {
    festivo: fest,
    puente: esPuente,
    finde: esFinde(f),
    fechas,
    sinColegio: esFinde(f) || Boolean(fest) || esPuente || fechas.some((id) => vacaciones.includes(id)),
  };
}

/**
 * Cuánta más (o menos) gente viene ese día respecto a un día normal de su semana:
 * los festivos y puentes cuentan como un domingo o casi, y cada fecha señalada multiplica.
 * Devuelve { dia, fechas }: dia sustituye al factor del día de la semana (null si no cambia)
 * y fechas es el producto de los multiplicadores de las fechas en curso.
 */
export function efectoDelDia(c, fecha) {
  const cal = c.eq.calendario;
  const tipo = tipoDeDia(c, fecha);
  let diaFactor = null;
  if (tipo.festivo) diaFactor = cal.afluenciaFestivo;
  else if (tipo.puente) diaFactor = cal.afluenciaPuente;
  const fechas = tipo.fechas.reduce((x, id) => x * (cal.fechas[id]?.afluencia ?? 1), 1);
  return { dia: diaFactor, fechas, tipo };
}

/**
 * Próximos días especiales a partir de esa fecha (incluida), en orden: festivos, puentes y el
 * comienzo de cada fecha señalada. Cada uno es { tipo: 'festivo'|'puente'|'fecha', id, fecha }.
 */
export function proximos(c, fecha, { dias = 60, maximo = 5 } = {}) {
  const lista = [];
  const hoy = dia(fecha);
  for (let i = 0; i < dias && lista.length < maximo; i++) {
    const f = sumarDias(hoy, i);
    for (const id of FECHAS_SENALADAS) {
      if (ventana(id, f)?.inicio === f.getTime()) lista.push({ tipo: 'fecha', id, fecha: f.getTime() });
    }
    const fest = festivo(f);
    if (fest) lista.push({ tipo: 'festivo', id: fest, fecha: f.getTime() });
    else if (puente(f)) lista.push({ tipo: 'puente', id: 'puente', fecha: f.getTime() });
  }
  return lista.slice(0, maximo);
}

/** Días enteros entre dos fechas (por el calendario, no por horas). */
export const diasEntre = (a, b) => Math.round((dia(b) - dia(a)) / DIA_MS);
