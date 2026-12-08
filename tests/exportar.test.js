import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gran } from '../js/numeros.js';
import { partidaNueva, serializar } from '../js/estado.js';
import { exportarPartida, importarPartida } from '../js/exportar.js';

test('exportar e importar devuelve la misma partida', async () => {
  const p = partidaNueva();
  p.museo.nombre = 'Museo de Ñandú «prueba»';
  p.entradas = new Gran(3.5, 42);
  p.obras['las-meninas'] = { nivel: 4, sala: 'siglo-de-oro' };
  const texto = await exportarPartida(p);
  assert.match(texto, /^MIMUSEO1\.[A-Za-z0-9_-]+$/);
  const vuelta = await importarPartida(`  ${texto}\n`);
  assert.equal(serializar(vuelta), serializar(p));
});

test('rechaza textos que no son una copia', async () => {
  await assert.rejects(importarPartida('hola'), /formato/);
  await assert.rejects(importarPartida('MIMUSEO1.@@@'), /formato/);
});
