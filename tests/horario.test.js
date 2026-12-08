import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partidaNueva } from '../js/estado.js';
import * as J from '../js/juego.js';
import * as H from '../js/horario.js';

const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const equilibrio = leer('equilibrio.json');
const c = J.crearContenido({ equilibrio, salas: leer('salas.json'), obras: leer('obras.json') });
// Fechas en hora local, para que no dependan de la zona horaria de quien pase los tests.
const el = (dia, hora, min = 0) => new Date(2026, 11, dia, hora, min).getTime(); // diciembre de 2026: el 7 es lunes

const nueva = () => partidaNueva(new Date(el(8, 9)), { horario: equilibrio.horario.porDefecto });

test('el horario inicial abre de 10 a 20 y cierra los lunes', () => {
  const p = nueva();
  assert.equal(H.abierto(c, p, el(8, 9, 59)), false);
  assert.equal(H.abierto(c, p, el(8, 10)), true);
  assert.equal(H.abierto(c, p, el(8, 19, 59)), true);
  assert.equal(H.abierto(c, p, el(8, 20)), false);
  assert.equal(H.abierto(c, p, el(7, 12)), false, 'lunes');
  assert.equal(H.horasSemana(c, p), 60);
});

test('la afluencia es baja a primera hora, alta por la tarde y mayor el fin de semana', () => {
  const p = nueva();
  assert.ok(H.afluencia(c, p, el(8, 10)) < H.afluencia(c, p, el(8, 17)));
  assert.ok(H.afluencia(c, p, el(12, 17)) > H.afluencia(c, p, el(8, 17)), 'sábado frente a martes');
  assert.equal(H.afluencia(c, p, el(8, 22)), 0);
  // En un horario normal, la hora media ronda la afluencia 1.
  const { abiertas, efectivas } = H.recorrer(c, p, el(7, 0), el(14, 0));
  assert.equal(abiertas, 60);
  assert.ok(efectivas / abiertas > 0.9 && efectivas / abiertas < 1.2, String(efectivas / abiertas));
});

test('recorrer cuenta solo los trozos de hora abiertos', () => {
  const p = nueva();
  const r = H.recorrer(c, p, el(8, 9, 30), el(8, 10, 30));
  assert.ok(Math.abs(r.abiertas - 0.5) < 1e-9);
  assert.equal(H.recorrer(c, p, el(8, 21), el(9, 9)).abiertas, 0);
});

test('cambiar el horario valida horas y días', () => {
  const p = nueva();
  assert.ok(H.cambiarHorario(c, p, { abre: 9, cierra: 21, cerrado: ['1', '2'] }).ok);
  assert.deepEqual(p.horario, { abre: 9, cierra: 21, cerrado: [1, 2] });
  assert.equal(H.cambiarHorario(c, p, { abre: 12, cierra: 14, cerrado: [] }).motivo, 'horario_corto');
  assert.equal(H.cambiarHorario(c, p, { abre: 10, cierra: 25, cerrado: [] }).motivo, 'horario_no_valido');
  assert.equal(H.cambiarHorario(c, p, { abre: 10, cierra: 20, cerrado: [0, 1, 2, 3, 4, 5, 6] }).motivo, 'horario_sin_dias');
  assert.deepEqual(p.horario.cerrado, [1, 2], 'un horario no válido no cambia nada');
});

test('cerrar en fin de semana baja la valoración del horario y trae quejas', async () => {
  const { sugerencias } = await import('../js/opiniones.js');
  const p = nueva();
  J.abrirSala(c, p, 'siglo-de-oro');
  p.obras[c.listaObras.find((o) => o.sala === 'siglo-de-oro').id] = { nivel: 1, sala: 'siglo-de-oro' };
  assert.equal(H.factorHorario(c, p), 1);
  assert.ok(!sugerencias(c, p).some((s) => s.factor === 'horario'));
  H.cambiarHorario(c, p, { abre: 10, cierra: 20, cerrado: [0, 6] });
  assert.ok(H.factorHorario(c, p) < 0.5);
  const queja = sugerencias(c, p).find((s) => s.factor === 'horario');
  assert.equal(queja.motivo, 'finde');
  assert.ok([0, 6].includes(queja.dia));
});

test('abrir los siete días encarece el personal', () => {
  const p = nueva();
  J.abrirSala(c, p, 'siglo-de-oro');
  p.obras[c.listaObras.find((o) => o.sala === 'siglo-de-oro').id] = { nivel: 1, sala: 'siglo-de-oro' };
  const conDescanso = J.costePersonalHora(c, p);
  H.cambiarHorario(c, p, { abre: 10, cierra: 20, cerrado: [] });
  assert.ok(Math.abs(J.costePersonalHora(c, p) / conDescanso - (1 + equilibrio.horario.personal.recargoSieteDias)) < 1e-9);
});

test('el próximo cambio dice cuándo abre o cierra', () => {
  const p = nueva();
  assert.deepEqual(H.proximoCambio(c, p, el(8, 12, 30)), { abierto: true, cambio: el(8, 20) });
  assert.deepEqual(H.proximoCambio(c, p, el(6, 21)), { abierto: false, cambio: el(8, 10) }, 'domingo noche → martes');
});

test('entre semana por la mañana vienen escolares, salvo en verano; el fin de semana, familias', () => {
  assert.equal(H.publicoPrincipal(c, el(9, 11)), 'escolares');
  assert.equal(H.publicoPrincipal(c, el(13, 12)), 'familias');
  assert.equal(H.publico(c, new Date(2026, 6, 8, 11)).escolares, 0);
  for (const fecha of [el(9, 11), el(9, 18), el(13, 12)]) {
    const suma = Object.values(H.publico(c, fecha)).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(suma - 1) < 1e-9);
  }
});

test('la luz de las ventanas sigue al sol', () => {
  assert.equal(H.luz(el(8, 13)), 'dia');
  assert.equal(H.luz(el(8, 23)), 'noche');
  assert.equal(H.luz(new Date(2026, 5, 20, 21, 30)), 'crepusculo');
});
