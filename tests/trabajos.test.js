import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Gran } from '../js/numeros.js';
import { partidaNueva } from '../js/estado.js';
import * as J from '../js/juego.js';
import * as H from '../js/horario.js';
import * as T from '../js/trabajos.js';
import { avanzarTiempo } from '../js/tiempo.js';

const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const equilibrio = leer('equilibrio.json');
const c = J.crearContenido({
  equilibrio,
  salas: leer('salas.json'),
  obras: [
    { id: 'a', titulo: 'A', sala: 'antiguedad', rareza: 'comun' },
    { id: 'b', titulo: 'B', sala: 'antiguedad', rareza: 'comun' },
    { id: 'm', titulo: 'M', sala: 'medieval', rareza: 'rara' },
  ],
});
const horas = equilibrio.trabajos.horas;
const HORA = 3600e3;
// Semana sin festivos: martes 15 de diciembre de 2026, horario inicial (10–20, lunes cerrado)
const el = (dia, hora, min = 0) => new Date(2026, 11, dia, hora, min).getTime();

function museo() {
  const p = partidaNueva(new Date(el(15, 9)), { horario: equilibrio.horario.porDefecto });
  p.entradas = Gran.de(1e6);
  J.abrirSala(c, p, 'antiguedad');
  J.abrirSala(c, p, 'medieval');
  J.adquirir(c, p, 'a');
  J.adquirir(c, p, 'm');
  return p;
}

test('colgar una obra del almacén en un hueco libre es inmediato', () => {
  const p = museo();
  J.retirar(p, 'a');
  const r = T.moverObra(c, p, 'a', 'medieval');
  assert.ok(r.ok && !r.encargado);
  assert.equal(p.obras.a.sala, 'medieval');
  assert.equal(p.trabajos.length, 0);
});

test('trasladar una obra colgada se encarga y aparta el hueco de destino', () => {
  const p = museo();
  const libresAntes = J.huecosLibres(p, 'medieval');
  const r = T.moverObra(c, p, 'a', 'medieval');
  assert.ok(r.encargado);
  assert.equal(p.obras.a.sala, 'antiguedad', 'sigue en su sitio hasta que se haga');
  assert.equal(J.huecosLibres(p, 'medieval'), libresAntes - 1);
  // Repetir el mismo encargo no reinicia lo avanzado
  T.trabajar(c, p, 0.5);
  assert.ok(T.moverObra(c, p, 'a', 'medieval').ok);
  assert.equal(p.trabajos[0].horas, horas.mover - 0.5);
  // Volver a elegir su sala anula el traslado
  assert.ok(T.moverObra(c, p, 'a', 'antiguedad').ok);
  assert.equal(p.trabajos.length, 0);
  assert.equal(J.huecosLibres(p, 'medieval'), libresAntes);
});

test('los trabajos solo avanzan con el museo cerrado', () => {
  const p = museo();
  T.moverObra(c, p, 'a', 'medieval');
  T.pintarSala(c, p, 'medieval', equilibrio.colores[0]);
  // De 12 a 19 está abierto: nada avanza
  let r = avanzarTiempo(c, p, { desde: el(15, 12), ahora: el(15, 19) });
  assert.equal(r.trabajos.length, 0);
  assert.equal(p.trabajos.length, 2);
  // Cierra a las 20: el traslado (1 h) acaba a las 21 y la pintura (4 h) a medianoche
  r = avanzarTiempo(c, p, { desde: el(15, 19), ahora: el(15, 21) });
  assert.deepEqual(r.trabajos.map((t) => t.tipo), ['mover']);
  assert.equal(p.obras.a.sala, 'medieval');
  r = avanzarTiempo(c, p, { desde: el(15, 21), ahora: el(16, 1) });
  assert.deepEqual(r.trabajos.map((t) => t.tipo), ['pintar']);
  assert.equal(J.colorDeSala(c, p, 'medieval'), equilibrio.colores[0]);
});

test('la previsión dice cuándo acabarán según el horario', () => {
  const p = museo();
  T.ampliarSala(c, p, 'antiguedad');
  // Martes a las 12: cierra a las 20 y necesita horas.ampliar horas cerradas
  assert.equal(T.finEstimado(c, p, horas.ampliar, el(15, 12)), el(15, 20) + horas.ampliar * HORA);
  // Abierto a todas horas: nunca
  H.cambiarHorario(c, p, Array(7).fill({ abre: 0, cierra: 24 }));
  assert.equal(T.finEstimado(c, p, horas.ampliar, el(15, 12)), null);
  assert.ok(T.convieneCerrar(c, p, el(15, 12)));
});

test('ampliar se paga al encargarlo y se devuelve si se cancela', () => {
  const p = museo();
  const antes = p.entradas;
  const coste = J.costeAmpliarSala(c, p, 'antiguedad');
  assert.ok(T.ampliarSala(c, p, 'antiguedad').encargado);
  assert.equal(T.ampliarSala(c, p, 'antiguedad').motivo, 'ya_en_obras');
  assert.ok(Math.abs(antes.menos(p.entradas).aNumero() - coste.aNumero()) < 1e-6);
  assert.ok(T.cancelarTrabajo(c, p, 'ampliar:antiguedad').ok);
  assert.ok(Math.abs(p.entradas.aNumero() - antes.aNumero()) < 1e-6);

  T.ampliarSala(c, p, 'antiguedad');
  const huecos = J.salaDeLaPartida(p, 'antiguedad').huecos;
  assert.equal(T.trabajar(c, p, horas.ampliar - 1).length, 0);
  assert.equal(T.trabajar(c, p, 1)[0].tipo, 'ampliar');
  assert.equal(J.salaDeLaPartida(p, 'antiguedad').huecos, huecos + 1);
});

test('cerrar por obras cierra el museo hasta que acaban y luego vuelve al horario', () => {
  const p = museo();
  assert.equal(T.cerrarPorObras(c, p, el(15, 12)).motivo, 'sin_trabajos');
  T.descolgarObra(c, p, 'a');
  assert.ok(T.cerrarPorObras(c, p, el(15, 12)).ok);
  assert.equal(H.abierto(c, p, el(15, 12, 30)), false);
  assert.deepEqual(H.proximoCambio(c, p, el(15, 12, 30)), { abierto: false, cambio: el(15, 13), inauguracion: false, obras: true });
  const r = avanzarTiempo(c, p, { desde: el(15, 12), ahora: el(15, 14) });
  assert.equal(r.trabajos[0].tipo, 'descolgar');
  assert.equal(p.obras.a.sala, null);
  assert.ok(r.reabierto);
  assert.equal(p.cierre, null);
  assert.equal(r.horasCerrado, 1);
  assert.equal(r.horasAbierto, 1);
});
