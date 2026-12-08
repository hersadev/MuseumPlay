// Copia de seguridad de la partida como texto: "MIMUSEO1." + base64url(deflate(JSON)).
// Usa CompressionStream, que ya trae el navegador (y Node 18+), así que no hace falta ninguna librería.

import { serializar, deserializar } from './estado.js';

const PREFIJO = 'MIMUSEO1.';

async function transformar(bytes, flujo) {
  const salida = new Blob([bytes]).stream().pipeThrough(flujo);
  return new Uint8Array(await new Response(salida).arrayBuffer());
}

function aBase64Url(bytes) {
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deBase64Url(texto) {
  const base64 = texto.replace(/-/g, '+').replace(/_/g, '/');
  const binario = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

export async function exportarPartida(partida) {
  const json = new TextEncoder().encode(serializar(partida));
  return PREFIJO + aBase64Url(await transformar(json, new CompressionStream('deflate-raw')));
}

/** @throws {Error} si el texto no es una copia válida (o es de una versión futura) */
export async function importarPartida(texto) {
  const limpio = String(texto).replace(/\s+/g, '');
  if (!limpio.startsWith(PREFIJO)) throw new Error('formato');
  let json;
  try {
    const bytes = await transformar(deBase64Url(limpio.slice(PREFIJO.length)), new DecompressionStream('deflate-raw'));
    json = new TextDecoder().decode(bytes);
  } catch {
    throw new Error('formato');
  }
  return deserializar(json);
}
