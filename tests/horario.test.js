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
// Una semana normal, sin festivos ni puentes: el(7) es el lunes 14 de diciembre de 2026, el(8) el martes…
const el = (dia, hora, min = 0) => new Date(2026, 11, dia + 7, hora, min).getTime();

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

/** Horario semanal: el mismo cada día salvo los que cierra, con cambios sueltos por día. */
const horario = ({ abre = 10, cierra = 20, cerrado = [] } = {}, cambios = {}) =>
  Array.from({ length: 7 }, (_, d) => (d in cambios ? cambios[d] : cerrado.includes(d) ? null : { abre, cierra }));

test('cada día de la semana puede tener su propio horario', () => {
  const p = nueva();
  // Jueves hasta las 22 y domingo solo por la mañana; lunes cerrado
  assert.ok(H.cambiarHorario(c, p, horario({ cerrado: [1] }, { 4: { abre: 10, cierra: 22 }, 0: { abre: '9', cierra: '14' } })).ok);
  assert.equal(H.abierto(c, p, el(10, 21)), true, 'jueves a las 21');
  assert.equal(H.abierto(c, p, el(9, 21)), false, 'miércoles a las 21');
  assert.equal(H.abierto(c, p, el(13, 9)), true, 'domingo a las 9');
  assert.equal(H.abierto(c, p, el(13, 15)), false, 'domingo a las 15');
  assert.deepEqual(p.horario.dias[0], { abre: 9, cierra: 14 });
  assert.equal(H.horasSemana(c, p), 10 * 5 + 2 + 5);
  assert.deepEqual(H.proximoCambio(c, p, el(13, 16)), { abierto: false, cambio: el(15, 10), inauguracion: false }, 'domingo tarde → martes');
});

test('cambiar el horario valida cada día y no toca nada si algo falla', () => {
  const p = nueva();
  assert.equal(H.cambiarHorario(c, p, horario({}, { 3: { abre: 12, cierra: 14 } })).motivo, 'horario_corto');
  assert.equal(H.cambiarHorario(c, p, horario({}, { 3: { abre: 10, cierra: 25 } })).motivo, 'horario_no_valido');
  assert.equal(H.cambiarHorario(c, p, Array(7).fill(null)).motivo, 'horario_sin_dias');
  assert.equal(H.cambiarHorario(c, p, horario().slice(0, 6)).motivo, 'horario_no_valido');
  assert.deepEqual(p.horario, H.semana(equilibrio.horario.porDefecto), 'sigue el horario inicial');
});

test('cerrar en fin de semana baja la valoración del horario y trae quejas', async () => {
  const { sugerencias } = await import('../js/opiniones.js');
  const p = nueva();
  J.abrirSala(c, p, 'siglo-de-oro');
  p.obras[c.listaObras.find((o) => o.sala === 'siglo-de-oro').id] = { nivel: 1, sala: 'siglo-de-oro' };
  assert.equal(H.factorHorario(c, p), 1);
  assert.ok(!sugerencias(c, p).some((s) => s.factor === 'horario'));
  H.cambiarHorario(c, p, horario({ cerrado: [0, 6] }));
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
  H.cambiarHorario(c, p, horario());
  assert.ok(Math.abs(J.costePersonalHora(c, p) / conDescanso - (1 + equilibrio.horario.personal.recargoSieteDias)) < 1e-9);
});

test('el próximo cambio dice cuándo abre o cierra', () => {
  const p = nueva();
  assert.deepEqual(H.proximoCambio(c, p, el(8, 12, 30)), { abierto: true, cambio: el(8, 20), inauguracion: false });
  assert.deepEqual(H.proximoCambio(c, p, el(6, 21)), { abierto: false, cambio: el(8, 10), inauguracion: false }, 'domingo noche → martes');
});

test('la inauguración abre sin horario y trae gente hasta de noche durante un día', () => {
  const p = nueva();
  const inicio = el(7, 22, 30); // lunes por la noche: con el horario normal estaría cerrado
  H.inaugurar(c, p, inicio);
  const fin = inicio + equilibrio.horario.inauguracion.horas * 3600e3;
  assert.ok(H.abierto(c, p, el(8, 3)));
  assert.ok(H.afluencia(c, p, el(8, 3)) >= equilibrio.horario.inauguracion.afluenciaMinima);
  // Termina el martes a las 22:30, ya fuera de horario
  assert.deepEqual(H.proximoCambio(c, p, el(8, 12)), { abierto: true, cambio: fin, inauguracion: true });
  assert.equal(H.abierto(c, p, fin + 1000), false);
  // Recorrer parte el tramo justo al terminar: media hora abierta de 22:00 a 23:00
  assert.ok(Math.abs(H.recorrer(c, p, el(8, 22), el(8, 23)).abiertas - 0.5) < 1e-9);
});

test('si la inauguración termina en horario de apertura, el museo sigue abierto hasta el cierre', () => {
  const p = nueva();
  H.inaugurar(c, p, el(8, 12)); // termina el miércoles a las 12
  assert.deepEqual(H.proximoCambio(c, p, el(8, 18)), { abierto: true, cambio: el(9, 20), inauguracion: true });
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
