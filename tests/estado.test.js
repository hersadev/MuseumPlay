import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gran } from '../js/numeros.js';
import {
  VERSION_GUARDADO, MIGRACIONES, ErrorPartida,
  partidaNueva, migrar, serializar, deserializar, cargar, guardar, borrar,
} from '../js/estado.js';

function almacenFalso() {
  const datos = new Map();
  return {
    getItem: (k) => (datos.has(k) ? datos.get(k) : null),
    setItem: (k, v) => datos.set(k, String(v)),
    removeItem: (k) => datos.delete(k),
    datos,
  };
}

test('una partida nueva sale en la versión actual', () => {
  const p = partidaNueva(new Date('2026-12-08T15:00:00Z'));
  assert.equal(p.v, VERSION_GUARDADO);
  assert.equal(p.creada, '2026-12-08T15:00:00.000Z');
  assert.ok(p.entradas instanceof Gran);
});

test('ida y vuelta conserva los números grandes', () => {
  const p = partidaNueva();
  p.entradas = new Gran(1.25, 40);
  const vuelta = deserializar(serializar(p));
  assert.ok(vuelta.entradas instanceof Gran);
  assert.ok(vuelta.entradas.igual(p.entradas));
});

test('rellena campos que falten en partidas antiguas', () => {
  const vuelta = deserializar(JSON.stringify({ v: VERSION_GUARDADO, entradas: { m: 2, e: 3 } }));
  assert.deepEqual(vuelta.logros, []);
  assert.equal(vuelta.entradas.aNumero(), 2000);
});

test('rechaza partidas de una versión futura', () => {
  assert.throws(
    () => migrar({ v: VERSION_GUARDADO + 1 }),
    (e) => e instanceof ErrorPartida && e.codigo === 'version_futura',
  );
});

test('encadena migraciones', () => {
  const original = { ...MIGRACIONES };
  const vActual = VERSION_GUARDADO;
  try {
    // Simula partidas en v(actual-2) y v(actual-1) con dos pasos de migración falsos.
    MIGRACIONES[vActual - 2] = (p) => ({ ...p, paso1: true, v: vActual - 1 });
    MIGRACIONES[vActual - 1] = (p) => ({ ...p, paso2: true, v: vActual });
    const p = migrar({ v: vActual - 2 });
    assert.equal(p.v, vActual);
    assert.ok(p.paso1 && p.paso2);
  } finally {
    for (const k of Object.keys(MIGRACIONES)) delete MIGRACIONES[k];
    Object.assign(MIGRACIONES, original);
  }
});

test('falla si falta una migración', () => {
  assert.throws(
    () => migrar({ v: VERSION_GUARDADO - 5 }),
    (e) => e instanceof ErrorPartida && e.codigo === 'sin_migracion',
  );
});

test('guarda, carga y recupera el respaldo si la principal se daña', () => {
  const almacen = almacenFalso();
  assert.equal(cargar(almacen), null);

  const p = partidaNueva();
  p.entradas = Gran.de(10);
  guardar(p, almacen);
  p.entradas = Gran.de(20);
  guardar(p, almacen);

  const cargada = cargar(almacen);
  assert.equal(cargada.origen, 'principal');
  assert.equal(cargada.partida.entradas.aNumero(), 20);

  almacen.setItem('mimuseo:partida', '{roto');
  const recuperada = cargar(almacen);
  assert.equal(recuperada.origen, 'respaldo');
  assert.equal(recuperada.partida.entradas.aNumero(), 10);

  borrar(almacen);
  assert.equal(almacen.datos.size, 0);
});

test('no recurre al respaldo si la partida es de una versión futura', () => {
  const almacen = almacenFalso();
  almacen.setItem('mimuseo:partida', JSON.stringify({ v: VERSION_GUARDADO + 1 }));
  almacen.setItem('mimuseo:partida:respaldo', serializar(partidaNueva()));
  assert.throws(() => cargar(almacen), (e) => e.codigo === 'version_futura');
});

test('las partidas v1 y v2 pasan a horario por día, sin inauguración', () => {
  const lunesCerrado = Array.from({ length: 7 }, (_, d) => (d === 1 ? null : { abre: 10, cierra: 20 }));
  const v1 = migrar({ v: 1, entradas: 5, estadisticas: { visitantes: 3 } });
  assert.equal(v1.v, VERSION_GUARDADO);
  assert.deepEqual(v1.horario.dias, lunesCerrado);
  assert.equal(v1.inauguracion, null);
  const v2 = migrar({ v: 2, horario: { abre: 9, cierra: 21, cerrado: [0, 1] } });
  assert.equal(v2.horario.dias[0], null);
  assert.equal(v2.horario.dias[1], null);
  assert.deepEqual(v2.horario.dias[3], { abre: 9, cierra: 21 });
});
