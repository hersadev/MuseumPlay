// Simula a un jugador que entra una vez al día para comprobar el ritmo del equilibrio.
//
//   npm run simular                 → 30 días, 10 min de juego al día, a las 19:00
//   npm run simular -- 60 5 13      → 60 días, 5 min al día, a las 13:00
//
// El jugador es voraz: compra siempre lo que más ingresos por hora da por cada entrada
// que cuesta, y si no le llega, espera a poder pagarlo. Al volver cobra la ausencia (con tope).
// El reloj es un calendario real (empieza un lunes) y el museo mantiene el horario inicial,
// tras la jornada de inauguración.
// Acepta todas las propuestas del dinamizador y cancela las que no cuajan si aún les queda
// más de un día. Las ampliaciones y lo que se descuelga se encargan y los operarios lo hacen
// con el museo cerrado; al entrar cada día, el jugador cuelga lo que espera en el almacén.
// El azar va con semilla para que dos ejecuciones den lo mismo.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Gran, formatear } from '../js/numeros.js';
import { partidaNueva } from '../js/estado.js';
import * as J from '../js/juego.js';
import * as D from '../js/dinamizador.js';
import { avanzarTiempo } from '../js/tiempo.js';
import * as H from '../js/horario.js';
import * as T from '../js/trabajos.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (f) => JSON.parse(readFileSync(join(raiz, 'data', f), 'utf8'));
const c = J.crearContenido({ obras: leer('obras.json'), salas: leer('salas.json'), equilibrio: leer('equilibrio.json'), eventos: leer('eventos.json') });

const dias = Number(process.argv[2] ?? 30);
const minutosAlDia = Number(process.argv[3] ?? 10);
const horaSesion = Number(process.argv[4] ?? 19);
const HORA = 3600e3;
const INICIO = new Date(2026, 11, 7, horaSesion).getTime(); // lunes 7 de diciembre de 2026

let semilla = 12345;
const azar = () => {
  semilla = (semilla * 1103515245 + 12345) % 2147483648;
  return semilla / 2147483648;
};
let reloj = INICIO;
const eventos = { aceptados: 0, exitos: 0, fracasos: 0, cancelados: 0 };

/** Pasa segundos de reloj; en una ausencia solo se cobran las últimas horas que permite el tope. */
function avanzar(segundos) {
  const desde = Math.max(reloj, reloj + segundos * 1000 - c.eq.ausenciaMaximaHoras * HORA);
  reloj += segundos * 1000;
  const r = avanzarTiempo(c, p, { desde, ahora: reloj, azar });
  if (r.terminado) {
    if (r.terminado.resultado === 'exito') eventos.exitos += 1;
    if (r.terminado.resultado === 'fracaso') eventos.fracasos += 1;
  }
}

function atenderDinamizador() {
  const prog = p.programacion;
  if (prog.propuesta && D.aceptarPropuesta(c, p, reloj, { azar }).ok) eventos.aceptados += 1;
  const actual = prog.actual;
  if (actual && D.acogidaRevelada(c, p, reloj) && D.resultadoDe(c, actual.acogida) === 'fracaso'
    && Date.parse(actual.fin) - reloj > 24 * HORA) {
    D.cancelarEvento(c, p, reloj, { azar });
    eventos.cancelados += 1;
  }
}

const p = partidaNueva(new Date(INICIO), { entradasIniciales: c.eq.entradasIniciales, horario: c.eq.horario.porDefecto });
J.abrirSala(c, p, c.listaSalas[3].id); // empieza por el Siglo de Oro, como haría mucha gente
H.inaugurar(c, p, INICIO);

const clonar = (x) => ({
  ...structuredClone({ ...x, entradas: null, estadisticas: null }),
  entradas: Gran.de(1e300),
  estadisticas: { visitantes: 0, entradasGanadas: Gran.CERO, gastosPersonal: Gran.CERO },
});

/** Ganancia de ingresos/h de aplicar una acción (sobre una copia con fondos infinitos). */
function ganancia(accion) {
  const copia = clonar(p);
  const antes = J.ingresosPorHora(c, copia);
  accion(copia);
  return J.ingresosPorHora(c, copia) - antes;
}

function opciones() {
  const lista = [];
  const huecoLibre = (q) => q.salas.find((s) => J.huecosLibres(q, s.id) > 0)?.id;

  for (const obra of c.listaObras) {
    if (J.tieneObra(p, obra.id)) continue;
    const coste = J.costeAdquirir(c, p, obra.id);
    // Si no cabe en ningún sitio, el coste incluye abrir su sala o ampliar la más barata.
    let extra = Gran.CERO;
    let preparar = () => {};
    let encargar = null; // lo mismo, pero de verdad: con trabajos que esperan al cierre
    if (!huecoLibre(p) && J.huecosLibres(p, obra.sala) <= 0) {
      const abrir = !J.salaDeLaPartida(p, obra.sala) && J.costeAbrirSala(c, p);
      const ampliables = p.salas
        .filter((s) => !T.trabajoDeSala(p, s.id, 'ampliar'))
        .map((s) => ({ id: s.id, coste: J.costeAmpliarSala(c, p, s.id) }))
        .filter((s) => s.coste)
        .sort((a, b) => a.coste.comparar(b.coste));
      if (abrir && (!ampliables[0] || abrir.menorQue(ampliables[0].coste))) {
        extra = abrir;
        preparar = (q) => J.abrirSala(c, q, obra.sala);
      } else if (ampliables[0]) {
        extra = ampliables[0].coste;
        preparar = (q) => J.ampliarSala(c, q, ampliables[0].id);
        encargar = (q) => T.ampliarSala(c, q, ampliables[0].id);
      } else {
        // Museo lleno: la nueva sustituye a la obra expuesta que menos atrae.
        const peor = Object.keys(p.obras)
          .filter((id) => p.obras[id].sala)
          .sort((a, b) => J.atractivoObra(c, p, a) - J.atractivoObra(c, p, b))[0];
        if (!peor) continue;
        if (T.trabajoDeObra(p, peor)) continue;
        preparar = (q) => J.retirar(q, peor);
        encargar = (q) => T.descolgarObra(c, q, peor);
      }
    }
    // Para valorar la compra se hace todo al momento; de verdad, lo que va con el museo cerrado se encarga.
    const hacer = (q, real = false) => {
      (real && encargar ? encargar : preparar)(q);
      J.adquirir(c, q, obra.id);
      if (!q.obras[obra.id].sala) {
        const destino = J.huecosLibres(q, obra.sala) > 0 ? obra.sala : huecoLibre(q);
        if (destino) J.exponer(q, obra.id, destino);
      }
    };
    lista.push({ nombre: `obra ${obra.id}`, coste: coste.mas(extra), hacer });
  }
  for (const id of Object.keys(p.obras)) {
    if (!p.obras[id].sala) continue;
    lista.push({ nombre: `nivel ${id}`, coste: J.costeMejorarObra(c, p, id), hacer: (q) => J.mejorarObra(c, q, id) });
  }
  for (const tipo of ['guias', 'cafeteria', 'tienda', 'audioguias']) {
    const coste = J.costeMejora(c, p, tipo);
    if (coste) lista.push({ nombre: tipo, coste, hacer: (q) => J.comprarMejora(c, q, tipo) });
  }
  return lista
    .map((o) => ({ ...o, rinde: ganancia(o.hacer) / o.coste.aNumero() }))
    .filter((o) => o.rinde > 0)
    .sort((a, b) => b.rinde - a.rinde);
}

/** Cuelga lo que espera en el almacén (lo que más atrae primero) en su sala o en cualquier hueco. */
function colgarAlmacen() {
  const almacen = J.obrasEnAlmacen(p).sort((a, b) => J.atractivoEn(c, p, b, c.obras.get(b).sala) - J.atractivoEn(c, p, a, c.obras.get(a).sala));
  for (const id of almacen) {
    const destino = J.huecosLibres(p, c.obras.get(id).sala) > 0 ? c.obras.get(id).sala : p.salas.find((s) => J.huecosLibres(p, s.id) > 0)?.id;
    if (destino) J.exponer(p, id, destino);
  }
}

function comprarLoQuePuedas() {
  colgarAlmacen();
  for (let i = 0; i < 50; i++) {
    const mejor = opciones()[0];
    if (!mejor || p.entradas.menorQue(mejor.coste)) return;
    const antes = p.entradas;
    p.entradas = Gran.de(1e300); // las acciones cobran por su cuenta; aquí se cobra el total del paquete
    mejor.hacer(p, true);
    p.entradas = antes.menos(mejor.coste);
  }
}

const resumen = () => {
  const porRareza = {};
  for (const id of Object.keys(p.obras)) {
    const r = c.obras.get(id).rareza;
    porRareza[r] = (porRareza[r] ?? 0) + 1;
  }
  return [
    `${formatear(p.entradas).padStart(14)} entr.`,
    `${formatear(J.visitantesPorHora(c, p), { decimales: 1 }).padStart(9)} visit./h`,
    `${formatear(J.ingresosPorHora(c, p), { decimales: 1 }).padStart(9)} entr./h`,
    `personal ${formatear(p.estadisticas.gastosPersonal, { decimales: 0 })}`,
    `${J.valoracion(c, p).toFixed(1)}★`,
    `prestigio ${p.prestigio}`,
    `salas ${p.salas.length}`,
    `obras ${Object.keys(p.obras).length} (${Object.entries(porRareza).map(([r, n]) => `${r[0]}${n}`).join(' ')})`,
    `recupera ${(() => { const o = opciones()[0]; return o ? `${(1 / o.rinde).toFixed(1)} h` : '—'; })()}`,
    `guías ${p.mejoras.guias} café ${p.mejoras.cafeteria} tienda ${p.mejoras.tienda} audio ${p.mejoras.audioguias.length}`,
  ].join(' · ');
};

console.log(`Simulación: ${dias} días, ${minutosAlDia} min al día a las ${horaSesion}:00, ${c.listaObras.length} obras en el catálogo`);
console.log('Los ritmos son los de una hora normal (afluencia 1), con el museo abierto.\n');
for (let dia = 1; dia <= dias; dia++) {
  atenderDinamizador();
  for (let minuto = 0; minuto < minutosAlDia; minuto++) {
    comprarLoQuePuedas();
    avanzar(60);
    atenderDinamizador();
  }
  avanzar(24 * 3600 - minutosAlDia * 60);
  comprarLoQuePuedas();
  if (dia <= 7 || dia % 5 === 0) console.log(`día ${String(dia).padStart(2)} · ${resumen()}`);
}
console.log(`\nDinamizador: ${eventos.aceptados} propuestas aceptadas · ${eventos.exitos} éxitos · ${eventos.fracasos} fracasos · ${eventos.cancelados} cancelados`);
