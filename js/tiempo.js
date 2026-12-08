// Paso del tiempo: hace avanzar el museo de un instante a otro y coordina todo lo que depende
// del reloj: visitantes y personal (juego.js), trabajos con el museo cerrado (trabajos.js),
// eventos del dinamizador (dinamizador.js) y el fin de un cierre por obras.
//
// El tramo se recorre en trozos que no pasan de una hora en punto ni del fin de un evento: así,
// si un traslado termina de madrugada, las horas abiertas de después ya cuentan con la obra
// en su sala nueva, y si un evento acaba a medias, cada parte se cobra con su efecto.

import { Gran } from './numeros.js';
import * as J from './juego.js';
import * as H from './horario.js';
import * as D from './dinamizador.js';
import * as T from './trabajos.js';

/**
 * Hace avanzar el museo del instante desde al instante ahora (milisegundos de reloj; en una
 * ausencia larga, desde ya viene recortado al tope). Devuelve lo ganado y qué ha cambiado:
 *   visitantes, entradas, ingresos, gastos, horasAbierto, horasCerrado
 *   terminado   el evento que ha acabado (o null)
 *   trabajos    los trabajos que han terminado los operarios
 *   propuesta   si el dinamizador ha traído una propuesta; caducada, si se ha ido la anterior
 *   reabierto   si ha terminado un cierre por obras
 */
export function avanzarTiempo(c, p, { desde, ahora, azar = Math.random }) {
  const ganado = {
    visitantes: 0, entradas: Gran.CERO, ingresos: Gran.CERO, gastos: Gran.CERO, horasAbierto: 0, horasCerrado: 0,
    terminado: null, trabajos: [], propuesta: false, caducada: false, reabierto: false,
  };
  // Un evento que ya había terminado antes de desde (por ejemplo, tras una ausencia recortada).
  ganado.terminado = D.terminarSiToca(c, p, desde, { azar });
  let t = desde;
  while (t < ahora) {
    const finEvento = p.programacion.actual ? Date.parse(p.programacion.actual.fin) : Infinity;
    const fin = Math.min(H.siguienteLimite(p, t), ahora, finEvento > t ? finEvento : Infinity);
    const r = J.avanzar(c, p, t, fin);
    ganado.visitantes += r.visitantes;
    ganado.horasAbierto += r.horasAbierto;
    ganado.horasCerrado += r.horasCerrado;
    for (const k of ['entradas', 'ingresos', 'gastos']) ganado[k] = ganado[k].mas(r[k]);
    ganado.trabajos.push(...T.trabajar(c, p, r.horasCerrado));
    const terminado = D.terminarSiToca(c, p, fin, { azar });
    if (terminado) ganado.terminado = terminado;
    t = fin;
  }
  if (p.cierre && Date.parse(p.cierre.hasta) <= ahora) {
    p.cierre = null;
    ganado.reabierto = true;
  }
  D.revisarVisita(c, p, ahora, { azar, cambios: ganado });
  return ganado;
}
