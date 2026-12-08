// Partida: creación, guardado local versionado y migraciones.
//
// Cómo cambiar el formato de la partida:
//   1. Sube VERSION_GUARDADO (por ejemplo, de 1 a 2).
//   2. Añade a MIGRACIONES una función con la clave de la versión ANTERIOR
//      que reciba la partida en el formato viejo y la devuelva en el nuevo.
//   3. Actualiza partidaNueva() para que ya nazca en el formato nuevo.
// Nunca borres migraciones antiguas: alguien puede volver tras meses sin jugar.

import { Gran } from './numeros.js';
import { semana } from './horario.js';

export const VERSION_GUARDADO = 4;

const CLAVE = 'mimuseo:partida';
/** De 10:00 a 20:00, cerrado los lunes (0 = domingo … 6 = sábado). Igual que horario.porDefecto. */
const HORARIO_INICIAL = Object.freeze({ abre: 10, cierra: 20, cerrado: [1] });
const CLAVE_RESPALDO = 'mimuseo:partida:respaldo';

/** @type {Record<number, (p: object) => object>} */
export const MIGRACIONES = {
  // v2: el museo tiene horario de apertura y se lleva la cuenta de lo gastado en personal.
  1: (p) => ({
    ...p,
    horario: p.horario ?? structuredClone(HORARIO_INICIAL),
    estadisticas: { ...p.estadisticas, gastosPersonal: p.estadisticas?.gastosPersonal ?? 0 },
    v: 2,
  }),
  // v3: el horario va por día de la semana, y las partidas nuevas empiezan con una jornada de inauguración.
  2: (p) => ({ ...p, horario: semana(p.horario ?? HORARIO_INICIAL), inauguracion: p.inauguracion ?? null, v: 3 }),
  // v4: trabajos con el museo cerrado, cierre por obras y eventos con fecha ya propuestos.
  3: (p) => ({
    ...p,
    trabajos: p.trabajos ?? [],
    cierre: p.cierre ?? null,
    programacion: { ...p.programacion, fechadas: p.programacion?.fechadas ?? [] },
    v: 4,
  }),
};

export class ErrorPartida extends Error {
  constructor(codigo, mensaje) {
    super(mensaje);
    this.name = 'ErrorPartida';
    this.codigo = codigo; // 'version_futura' | 'sin_migracion' | 'corrupta'
  }
}

/**
 * Formato de la partida (v4):
 *   museo.nombre                 nombre que elige el jugador
 *   salas: [{ id, huecos, color }] salas abiertas, en el orden del recorrido que elige el jugador
 *   obras: { [id]: { nivel, sala } } obras adquiridas; sala = null si están en el almacén
 *   mejoras.guias|cafeteria|tienda niveles; mejoras.audioguias = idiomas comprados
 *   opiniones                    libro de visitas y quejas sin leer
 *   prestigio                    puntos que suben o bajan con los eventos; cada uno da un % de visitantes
 *   programacion                 visitas del dinamizador: propuesta pendiente, evento en curso e historial
 *   horario.dias[0..6]           { abre, cierra } de cada día (0 = domingo … 6 = sábado), o null si cierra
 *   inauguracion                 fin de la jornada de inauguración (abierto sin horario), o null
 *   trabajos                     encargos que se hacen con el museo cerrado (ver trabajos.js)
 *   cierre                       { desde, hasta } de un cierre por obras, o null
 *   programacion.fechadas        eventos con fecha ya propuestos, como 'tenorio:2026'
 */
export function partidaNueva(ahora = new Date(), { entradasIniciales = 0, horario = HORARIO_INICIAL } = {}) {
  const iso = ahora.toISOString();
  return {
    v: VERSION_GUARDADO,
    creada: iso,
    ultimoTick: iso,
    museo: { nombre: 'Mi Museo' },
    horario: semana(horario),
    inauguracion: null,
    entradas: Gran.de(entradasIniciales),
    salas: [],
    obras: {},
    mejoras: { guias: 0, cafeteria: 0, tienda: 0, audioguias: [] },
    estadisticas: { visitantes: 0, entradasGanadas: Gran.CERO, gastosPersonal: Gran.CERO },
    opiniones: { resenas: [], sinLeer: 0, visitantesDesdeResena: 0 },
    prestigio: 0,
    programacion: { proximaVisita: null, propuesta: null, actual: null, historial: [], fechadas: [] },
    trabajos: [],
    cierre: null,
    restauraciones: [],
    visitantesPorPais: {},
    sedes: { actual: null, completadas: [] },
    fundacion: null,
    racha: { dias: 0, ultimoDia: null },
    logros: [],
  };
}

/** Lleva una partida guardada en cualquier versión antigua a la actual. */
export function migrar(datos) {
  let p = structuredClone(datos);
  if (typeof p !== 'object' || p === null || !Number.isInteger(p.v)) {
    throw new ErrorPartida('corrupta', 'La partida no tiene número de versión');
  }
  if (p.v > VERSION_GUARDADO) {
    throw new ErrorPartida(
      'version_futura',
      `La partida es de una versión más nueva del juego (v${p.v}). Actualiza la app.`,
    );
  }
  while (p.v < VERSION_GUARDADO) {
    const paso = MIGRACIONES[p.v];
    if (!paso) throw new ErrorPartida('sin_migracion', `No hay migración desde la versión ${p.v}`);
    const siguiente = paso(p);
    if (siguiente.v !== p.v + 1) {
      throw new ErrorPartida('sin_migracion', `La migración desde v${p.v} no dejó la versión ${p.v + 1}`);
    }
    p = siguiente;
  }
  return p;
}

/** Convierte el JSON plano en objetos de juego (números grandes) y rellena campos que falten. */
export function hidratar(datos) {
  const base = partidaNueva();
  const p = { ...base, ...datos };
  // Los objetos anidados también se completan, por si les faltan campos.
  for (const clave of ['museo', 'horario', 'mejoras', 'estadisticas', 'opiniones', 'programacion', 'sedes', 'racha']) {
    p[clave] = { ...base[clave], ...(datos[clave] ?? {}) };
  }
  p.entradas = Gran.de(p.entradas ?? 0);
  p.estadisticas.entradasGanadas = Gran.de(p.estadisticas.entradasGanadas ?? 0);
  p.estadisticas.gastosPersonal = Gran.de(p.estadisticas.gastosPersonal ?? 0);
  return p;
}

export function serializar(partida) {
  return JSON.stringify({ ...partida, v: VERSION_GUARDADO });
}

/** Lee, migra e hidrata un texto JSON de partida. */
export function deserializar(texto) {
  let datos;
  try {
    datos = JSON.parse(texto);
  } catch {
    throw new ErrorPartida('corrupta', 'La partida guardada no es JSON válido');
  }
  return hidratar(migrar(datos));
}

/**
 * Carga la partida local. Si la principal está dañada, prueba con el respaldo.
 * @returns {{ partida: object, origen: 'principal' | 'respaldo' } | null} null si no hay partida
 * @throws {ErrorPartida} si la partida es de una versión futura (no se debe sobrescribir)
 */
export function cargar(almacen = globalThis.localStorage) {
  const principal = almacen.getItem(CLAVE);
  if (principal === null) return null;
  try {
    return { partida: deserializar(principal), origen: 'principal' };
  } catch (error) {
    if (error instanceof ErrorPartida && error.codigo === 'version_futura') throw error;
    const respaldo = almacen.getItem(CLAVE_RESPALDO);
    if (respaldo === null) throw error;
    return { partida: deserializar(respaldo), origen: 'respaldo' };
  }
}

/** Guarda la partida y conserva la anterior como respaldo. */
export function guardar(partida, almacen = globalThis.localStorage) {
  const texto = serializar(partida);
  const anterior = almacen.getItem(CLAVE);
  if (anterior !== null && anterior !== texto) almacen.setItem(CLAVE_RESPALDO, anterior);
  almacen.setItem(CLAVE, texto);
  return texto.length;
}

export function borrar(almacen = globalThis.localStorage) {
  almacen.removeItem(CLAVE);
  almacen.removeItem(CLAVE_RESPALDO);
}
