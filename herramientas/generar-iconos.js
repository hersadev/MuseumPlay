// Genera los iconos PNG de la PWA sin dependencias: `npm run iconos`.
// Dibuja una fachada de museo (frontón, columnas y escalones) con supermuestreo.

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const FONDO = [0x6b, 0x1d, 0x2a];
const DORADO = [0xf0, 0xc9, 0x6a];
const MUESTRAS = 4; // 4×4 muestras por píxel para suavizar bordes

// Figuras en coordenadas 0..1, dentro de la zona segura de los iconos maskable (radio 0,4).
const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const circulo = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
function triangulo([ax, ay], [bx, by], [cx, cy]) {
  const lado = (px, py, qx, qy, x, y) => (qx - px) * (y - py) - (qy - py) * (x - px);
  return (x, y) => {
    const d1 = lado(ax, ay, bx, by, x, y);
    const d2 = lado(bx, by, cx, cy, x, y);
    const d3 = lado(cx, cy, ax, ay, x, y);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
}

const frontón = triangulo([0.5, 0.27], [0.235, 0.4], [0.765, 0.4]);
const óculo = circulo(0.5, 0.35, 0.024);
const piezas = [
  rect(0.255, 0.415, 0.745, 0.45), // arquitrabe
  ...[0.315, 0.438, 0.562, 0.685].map((cx) => rect(cx - 0.03, 0.47, cx + 0.03, 0.64)), // columnas
  rect(0.25, 0.655, 0.75, 0.69), // escalón superior
  rect(0.22, 0.705, 0.78, 0.74), // escalón inferior
];
const esDorado = (x, y) => (frontón(x, y) && !óculo(x, y)) || piezas.some((p) => p(x, y));

function esquinaRedondeada(x, y, radio) {
  const cx = Math.min(Math.max(x, radio), 1 - radio);
  const cy = Math.min(Math.max(y, radio), 1 - radio);
  return (x - cx) ** 2 + (y - cy) ** 2 <= radio * radio;
}

/** RGBA del icono. maskable = fondo a sangre; si no, esquinas redondeadas transparentes. */
function pintar(tamaño, { maskable }) {
  const px = Buffer.alloc(tamaño * tamaño * 4);
  for (let j = 0; j < tamaño; j++) {
    for (let i = 0; i < tamaño; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sj = 0; sj < MUESTRAS; sj++) {
        for (let si = 0; si < MUESTRAS; si++) {
          const x = (i + (si + 0.5) / MUESTRAS) / tamaño;
          const y = (j + (sj + 0.5) / MUESTRAS) / tamaño;
          if (!maskable && !esquinaRedondeada(x, y, 0.2)) continue;
          const c = esDorado(x, y) ? DORADO : FONDO;
          r += c[0]; g += c[1]; b += c[2]; a += 255;
        }
      }
      const n = MUESTRAS * MUESTRAS;
      const o = (j * tamaño + i) * 4;
      const cubiertas = a / 255;
      px[o] = cubiertas ? Math.round(r / cubiertas) : 0;
      px[o + 1] = cubiertas ? Math.round(g / cubiertas) : 0;
      px[o + 2] = cubiertas ? Math.round(b / cubiertas) : 0;
      px[o + 3] = Math.round(a / n);
    }
  }
  return px;
}

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = TABLA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloque(tipo, datos) {
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(datos.length);
  const cuerpo = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(cuerpo));
  return Buffer.concat([largo, cuerpo, crc]);
}
function png(tamaño, rgba) {
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(tamaño, 0);
  cabecera.writeUInt32BE(tamaño, 4);
  cabecera[8] = 8; // bits por canal
  cabecera[9] = 6; // RGBA
  const filas = Buffer.alloc(tamaño * (tamaño * 4 + 1));
  for (let j = 0; j < tamaño; j++) {
    filas[j * (tamaño * 4 + 1)] = 0; // sin filtro
    rgba.copy(filas, j * (tamaño * 4 + 1) + 1, j * tamaño * 4, (j + 1) * tamaño * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloque('IHDR', cabecera),
    bloque('IDAT', deflateSync(filas, { level: 9 })),
    bloque('IEND', Buffer.alloc(0)),
  ]);
}

const destino = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
mkdirSync(destino, { recursive: true });

const ICONOS = [
  ['icono-192.png', 192, { maskable: false }],
  ['icono-512.png', 512, { maskable: false }],
  ['icono-maskable-192.png', 192, { maskable: true }],
  ['icono-maskable-512.png', 512, { maskable: true }],
  ['apple-touch-icon.png', 180, { maskable: true }], // iOS recorta las esquinas por su cuenta
  ['favicon-32.png', 32, { maskable: false }],
];

for (const [nombre, tamaño, opciones] of ICONOS) {
  writeFileSync(join(destino, nombre), png(tamaño, pintar(tamaño, opciones)));
  console.log(`icons/${nombre}`);
}
