import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partidaNueva } from '../js/estado.js';
import * as J from '../js/juego.js';
import * as H from '../js/horario.js';
import * as K from '../js/calendario.js';

const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const equilibrio = leer('equilibrio.json');
const c = J.crearContenido({ equilibrio, salas: leer('salas.json'), obras: leer('obras.json') });
const fecha = (anio, mes, dia, hora = 12) => new Date(anio, mes - 1, dia, hora).getTime();
const ymd = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

test('la Pascua cae donde dice el calendario', () => {
  assert.deepEqual(ymd(K.pascua(2026)), [2026, 4, 5]);
  assert.deepEqual(ymd(K.pascua(2027)), [2027, 3, 28]);
  assert.deepEqual(ymd(K.pascua(2028)), [2028, 4, 16]);
});

test('festivos nacionales de fecha fija y el Viernes Santo', () => {
  assert.equal(K.festivo(fecha(2026, 12, 8)), 'inmaculada');
  assert.equal(K.festivo(fecha(2027, 1, 6)), 'reyes');
  assert.equal(K.festivo(fecha(2026, 4, 3)), 'viernes-santo');
  assert.equal(K.festivo(fecha(2027, 3, 26)), 'viernes-santo');
  assert.equal(K.festivo(fecha(2026, 12, 9)), null);
});

test('un día laborable entre un festivo y el fin de semana es puente', () => {
  assert.equal(K.puente(fecha(2026, 12, 7)), true, 'lunes antes de la Inmaculada en martes');
  assert.equal(K.puente(fecha(2026, 12, 9)), false);
  assert.equal(K.puente(fecha(2027, 10, 11)), true, 'lunes antes del 12 de octubre en martes');
  assert.equal(K.puente(fecha(2026, 12, 8)), false, 'el festivo no es puente');
});

test('las fechas señaladas se reconocen, también las que cruzan el año', () => {
  assert.deepEqual(K.fechasDe(fecha(2027, 1, 3)), ['navidad']);
  assert.deepEqual(K.fechasDe(fecha(2026, 12, 21)), []);
  assert.ok(K.fechasDe(fecha(2027, 8, 10)).includes('verano'));
  assert.ok(K.fechasDe(fecha(2027, 3, 25)).includes('semana-santa'));
  assert.deepEqual(K.fechasDe(fecha(2027, 5, 18)), ['dia-museos']);
  const v = K.ventana('dia-museos', fecha(2027, 5, 16), 2);
  assert.equal(v.anio, 2027);
  assert.equal(v.fin, new Date(2027, 4, 19).getTime());
  assert.equal(K.ventana('dia-museos', fecha(2027, 5, 15), 2), null);
});

test('los festivos abren con el horario del domingo y vienen como un domingo', () => {
  const p = partidaNueva(new Date(fecha(2026, 12, 1)), { horario: equilibrio.horario.porDefecto });
  // El lunes cierra, salvo si es festivo: el 12 de octubre de 2026 es lunes.
  assert.equal(H.abierto(c, p, fecha(2026, 10, 5)), false);
  assert.equal(H.abierto(c, p, fecha(2026, 10, 12)), true);
  // Domingo cerrado → el festivo también.
  p.horario.dias[0] = null;
  assert.equal(H.abierto(c, p, fecha(2026, 10, 12)), false);
  const normal = H.factorDelDia(c, fecha(2026, 12, 15));
  assert.equal(normal, equilibrio.horario.afluencia.porDia[2]);
  assert.equal(H.factorDelDia(c, fecha(2026, 12, 8)), equilibrio.calendario.afluenciaFestivo);
  assert.equal(H.factorDelDia(c, fecha(2026, 12, 7)), equilibrio.calendario.afluenciaPuente);
});

test('el Día de los Museos y el verano traen más gente; en Navidad, sin escolares y más familias', () => {
  // 18 de mayo de 2027, martes
  assert.equal(H.factorDelDia(c, fecha(2027, 5, 18)), equilibrio.horario.afluencia.porDia[2] * equilibrio.calendario.fechas['dia-museos'].afluencia);
  assert.ok(H.factorDelDia(c, fecha(2027, 7, 14)) > H.factorDelDia(c, fecha(2027, 6, 16)), 'miércoles de julio frente a uno de junio');
  const navidad = H.publico(c, fecha(2026, 12, 23, 11));
  assert.equal(navidad.escolares, 0);
  assert.ok(navidad.familias > H.publico(c, fecha(2026, 12, 16, 18)).familias);
  const verano = H.publico(c, fecha(2027, 7, 14, 18));
  assert.ok(Math.abs(Object.values(verano).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(H.publicoPrincipal(c, fecha(2027, 7, 14, 11)), 'turistas');
});

test('los próximos días especiales salen en orden', () => {
  const lista = K.proximos(c, fecha(2026, 12, 6), { maximo: 4 });
  assert.deepEqual(lista.map((d) => d.id), ['constitucion', 'puente', 'inmaculada', 'navidad']);
  assert.equal(lista[3].tipo, 'fecha');
});
