// Simula a un jugador que entra una vez al día para comprobar el ritmo del equilibrio.
//
//   npm run simular                 → 30 días, 10 min de juego al día
//   npm run simular -- 60 5         → 60 días, 5 min al día
//
// El jugador es voraz: compra siempre lo que más ingresos por hora da por cada entrada
// que cuesta, y si no le llega, espera a poder pagarlo. Al volver cobra la ausencia (con tope).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Gran, formatear } from '../js/numeros.js';
import { partidaNueva } from '../js/estado.js';
import * as J from '../js/juego.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (f) => JSON.parse(readFileSync(join(raiz, 'data', f), 'utf8'));
const c = J.crearContenido({ obras: leer('obras.json'), salas: leer('salas.json'), equilibrio: leer('equilibrio.json') });

const dias = Number(process.argv[2] ?? 30);
const minutosAlDia = Number(process.argv[3] ?? 10);
const HORAS_FUERA = 24;

const p = partidaNueva(new Date(0), { entradasIniciales: c.eq.entradasIniciales });
J.abrirSala(c, p, c.listaSalas[3].id); // empieza por el Siglo de Oro, como haría mucha gente

const clonar = (x) => ({
  ...structuredClone({ ...x, entradas: null, estadisticas: null }),
  entradas: Gran.de(1e300),
  estadisticas: { visitantes: 0, entradasGanadas: Gran.CERO },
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
    if (!huecoLibre(p) && J.huecosLibres(p, obra.sala) <= 0) {
      const abrir = !J.salaDeLaPartida(p, obra.sala) && J.costeAbrirSala(c, p);
      const ampliables = p.salas
        .map((s) => ({ id: s.id, coste: J.costeAmpliarSala(c, p, s.id) }))
        .filter((s) => s.coste)
        .sort((a, b) => a.coste.comparar(b.coste));
      if (abrir && (!ampliables[0] || abrir.menorQue(ampliables[0].coste))) {
        extra = abrir;
        preparar = (q) => J.abrirSala(c, q, obra.sala);
      } else if (ampliables[0]) {
        extra = ampliables[0].coste;
        preparar = (q) => J.ampliarSala(c, q, ampliables[0].id);
      } else {
        // Museo lleno: la nueva sustituye a la obra expuesta que menos atrae.
        const peor = Object.keys(p.obras)
          .filter((id) => p.obras[id].sala)
          .sort((a, b) => J.atractivoObra(c, p, a) - J.atractivoObra(c, p, b))[0];
        if (!peor) continue;
        preparar = (q) => J.retirar(q, peor);
      }
    }
    const hacer = (q) => {
      preparar(q);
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

function comprarLoQuePuedas() {
  for (let i = 0; i < 50; i++) {
    const mejor = opciones()[0];
    if (!mejor || p.entradas.menorQue(mejor.coste)) return;
    const antes = p.entradas;
    p.entradas = Gran.de(1e300); // las acciones cobran por su cuenta; aquí se cobra el total del paquete
    mejor.hacer(p);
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
    `${J.valoracion(c, p).toFixed(1)}★`,
    `salas ${p.salas.length}`,
    `obras ${Object.keys(p.obras).length} (${Object.entries(porRareza).map(([r, n]) => `${r[0]}${n}`).join(' ')})`,
    `recupera ${(() => { const o = opciones()[0]; return o ? `${(1 / o.rinde).toFixed(1)} h` : '—'; })()}`,
    `guías ${p.mejoras.guias} café ${p.mejoras.cafeteria} tienda ${p.mejoras.tienda} audio ${p.mejoras.audioguias.length}`,
  ].join(' · ');
};

console.log(`Simulación: ${dias} días, ${minutosAlDia} min al día, ${c.listaObras.length} obras en el catálogo\n`);
for (let dia = 1; dia <= dias; dia++) {
  for (let s = 0; s < minutosAlDia * 60; s++) {
    J.avanzar(c, p, 1);
    if (s % 60 === 0) comprarLoQuePuedas();
  }
  J.avanzar(c, p, Math.min(HORAS_FUERA, c.eq.ausenciaMaximaHoras) * 3600);
  comprarLoQuePuedas();
  if (dia <= 7 || dia % 5 === 0) console.log(`día ${String(dia).padStart(2)} · ${resumen()}`);
}
