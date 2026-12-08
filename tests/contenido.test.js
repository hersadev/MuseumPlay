// Comprueba que el contenido de data/ y los textos están completos y son coherentes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, raiz), 'utf8');
const obras = JSON.parse(leer('data/obras.json'));
const salas = JSON.parse(leer('data/salas.json'));
const equilibrio = JSON.parse(leer('data/equilibrio.json'));
const textos = JSON.parse(leer('i18n/es.json'));

test('cada obra tiene los campos obligatorios y valores válidos', () => {
  const idsSalas = new Set(salas.map((s) => s.id));
  const ids = new Set();
  for (const o of obras) {
    assert.ok(!ids.has(o.id), `id repetido: ${o.id}`);
    ids.add(o.id);
    for (const campo of ['titulo', 'autor', 'museoReferencia', 'ficha']) {
      assert.ok(o[campo]?.trim(), `${o.id}: falta ${campo}`);
    }
    assert.ok(Number.isInteger(o.anio), `${o.id}: año no entero`);
    assert.ok(idsSalas.has(o.sala), `${o.id}: sala desconocida ${o.sala}`);
    assert.ok(o.rareza in equilibrio.rarezas, `${o.id}: rareza desconocida ${o.rareza}`);
    assert.ok(['pintura', 'escultura', 'objeto'].includes(o.tipo), `${o.id}: tipo desconocido ${o.tipo}`);
    assert.match(o.imagen?.url ?? '', /^https:\/\/(upload|thumb)\.wikimedia\.org\/[^?]+$/, `${o.id}: sin imagen de Commons (o con parámetros)`);
    assert.ok(o.imagen.licencia && o.imagen.pagina, `${o.id}: falta licencia o página de la imagen`);
  }
});

test('el catálogo inicial tiene entre 60 y 80 obras y todas las salas tienen obras', () => {
  assert.ok(obras.length >= 60 && obras.length <= 80, `hay ${obras.length} obras`);
  for (const s of salas) assert.ok(obras.some((o) => o.sala === s.id), `sala sin obras: ${s.id}`);
});

test('todas las claves de texto usadas en el código existen en es.json', () => {
  const archivos = ['js/main.js', ...readdirSync(new URL('js/ui/', raiz)).map((f) => `js/ui/${f}`)];
  const usadas = new Set();
  for (const archivo of archivos) {
    for (const [, clave] of leer(archivo).matchAll(/\bt\(\s*'([^']+)'/g)) usadas.add(clave);
    // Claves con el tipo de mejora dentro: t(`mejora.${tipo}.nombre`)
    for (const [, antes, despues] of leer(archivo).matchAll(/\bt\(`([^`$]*)\$\{tipo\}([^`]*)`/g)) {
      for (const tipo of Object.keys(equilibrio.mejoras)) usadas.add(`${antes}${tipo}${despues}`);
    }
  }
  for (const [, clave] of leer('index.html').matchAll(/data-i18n="([^"]+)"/g)) usadas.add(clave);
  const faltan = [...usadas].filter((k) => !(k in textos));
  assert.deepEqual(faltan, []);
});

test('hay texto para cada reseña, sugerencia y factor de la valoración', async () => {
  const { VARIANTES } = await import('../js/opiniones.js');
  const servicios = Object.keys(equilibrio.valoracion.servicios);
  const claves = ['sugerencia.ir.museo', 'sugerencia.ir.mejoras', 'sugerencia.ir.coleccion'];
  for (const factor of Object.keys(equilibrio.valoracion.pesos)) {
    claves.push(`factor.${factor}`);
    // Las quejas de servicios van por servicio, y las de horario por motivo.
    const detalles = { servicios, horario: ['finde', 'corto'] }[factor];
    if (detalles) for (const s of detalles) claves.push(`sugerencia.${factor}.${s}`);
    else claves.push(`sugerencia.${factor}`);
    for (let v = 0; v < VARIANTES; v++) {
      claves.push(`resena.${factor}.pos.${v}`);
      if (detalles) for (const s of detalles) claves.push(`resena.${factor}.neg.${s}.${v}`);
      else claves.push(`resena.${factor}.neg.${v}`);
    }
  }
  for (const s of servicios) claves.push(`servicio.${s}`);
  for (const tipo of ['evento', 'prestamo']) for (const tono of ['pos', 'neg']) for (let v = 0; v < VARIANTES; v++) claves.push(`resena.${tipo}.${tono}.${v}`);
  for (const r of ['exito', 'fracaso', 'neutro']) claves.push(`programacion.acogida.${r}`, `resultado.${r}`);
  for (const n of ['alta', 'media', 'baja']) claves.push(`propuesta.confianza.${n}`);
  claves.push('resultado.cancelado');
  assert.deepEqual(claves.filter((k) => !(k in textos)), []);
});
