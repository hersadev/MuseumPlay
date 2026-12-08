import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Gran } from '../js/numeros.js';
import { partidaNueva } from '../js/estado.js';
import * as J from '../js/juego.js';
import { generarResena, registrarResena, marcarLeidas, sugerencias, recibirOpiniones } from '../js/opiniones.js';

const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const equilibrio = leer('equilibrio.json');
const c = J.crearContenido({ equilibrio, salas: leer('salas.json'), obras: leer('obras.json') });

/** Generador pseudoaleatorio con semilla, para que los tests sean repetibles. */
function semilla(n) {
  let x = n;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

function museo({ llenas = true, servicios = 0 } = {}) {
  const p = partidaNueva();
  p.entradas = Gran.de(1e30);
  J.abrirSala(c, p, 'siglo-de-oro');
  const obras = c.listaObras.filter((o) => o.sala === 'siglo-de-oro');
  for (const o of obras.slice(0, llenas ? 3 : 1)) J.adquirir(c, p, o.id);
  for (let i = 0; i < servicios; i++) for (const t of ['guias', 'cafeteria', 'tienda', 'audioguias']) J.comprarMejora(c, p, t);
  return p;
}

test('la valoración va de 1 a 5 y sube al llenar huecos y mejorar servicios', () => {
  const vacio = partidaNueva();
  assert.equal(J.valoracion(c, vacio), 1);
  const poco = J.valoracion(c, museo({ llenas: false }));
  const lleno = J.valoracion(c, museo());
  const conServicios = J.valoracion(c, museo({ servicios: 3 }));
  assert.ok(poco < lleno && lleno <= conServicios, `${poco} < ${lleno} <= ${conServicios}`);
  assert.ok(conServicios <= 5);
});

test('la valoración multiplica los visitantes entre el mínimo y el máximo', () => {
  const { multiplicadorMin, multiplicadorMax } = equilibrio.valoracion;
  const p = museo();
  const m = J.multiplicadorValoracion(c, p);
  assert.ok(m >= multiplicadorMin && m <= multiplicadorMax);
  assert.ok(Math.abs(J.visitantesPorHora(c, p) - J.visitantesBase(c, p) * m) < 1e-9);
});

test('el público espera más servicios cuanta más gente viene', () => {
  assert.equal(J.nivelEsperado(c, 'tienda', 0), 0);
  const poco = J.nivelEsperado(c, 'guias', equilibrio.valoracion.servicios.guias.desde);
  const mucho = J.nivelEsperado(c, 'guias', 10000);
  assert.ok(mucho > poco && poco >= 1);
});

test('colgar una obra fuera de su época baja la ambientación', () => {
  const p = museo();
  J.abrirSala(c, p, 'antiguedad');
  const antes = J.factoresValoracion(c, p).ambientacion;
  const id = J.obrasEnSala(p, 'siglo-de-oro')[0];
  J.exponer(p, id, 'antiguedad');
  assert.ok(J.factoresValoracion(c, p).ambientacion < antes);
});

test('sin obras expuestas no hay reseñas', () => {
  const p = partidaNueva();
  J.abrirSala(c, p, 'siglo-de-oro');
  assert.equal(generarResena(c, p), null);
});

test('las reseñas nacen de los factores y se guardan con tope', () => {
  const p = museo();
  const azar = semilla(7);
  for (let i = 0; i < 100; i++) registrarResena(c, p, generarResena(c, p, { azar }));
  const { resenas } = p.opiniones;
  assert.equal(resenas.length, equilibrio.valoracion.resenasGuardadas);
  for (const r of resenas) {
    assert.ok(r.factor in equilibrio.valoracion.pesos);
    assert.ok(r.estrellas >= 1 && r.estrellas <= 5);
    assert.equal(r.positiva, r.estrellas >= 4);
    if (r.obra) assert.ok(c.obras.has(r.obra));
  }
  // Sin servicios en un museo con visitantes, alguien se queja de ellos.
  assert.ok(resenas.some((r) => r.factor === 'servicios' && !r.positiva && r.servicio));
  assert.ok(p.opiniones.sinLeer > 0);
  marcarLeidas(p);
  assert.equal(p.opiniones.sinLeer, 0);
});

test('las sugerencias ordenan lo que peor va y dicen dónde arreglarlo', () => {
  const p = museo({ llenas: false });
  const lista = sugerencias(c, p);
  assert.ok(lista.length > 0);
  for (let i = 1; i < lista.length; i++) assert.ok(lista[i - 1].valor <= lista[i].valor);
  assert.ok(lista.every((s) => ['museo', 'mejoras', 'coleccion'].includes(s.accion)));
  assert.ok(lista.some((s) => s.factor === 'ocupacion' && s.sala === 'siglo-de-oro'));
});

test('las reseñas llegan según los visitantes, no por tiempo', () => {
  const p = museo();
  const cada = equilibrio.valoracion.resenaCadaVisitantes;
  assert.equal(recibirOpiniones(c, p, cada - 0.5), 0);
  assert.equal(recibirOpiniones(c, p, 1, { azar: semilla(3) }), 1);
  // Tras una ausencia larga se escriben como mucho las indicadas, y el resto no se acumula.
  assert.equal(recibirOpiniones(c, p, cada * 50, { maximo: 5, azar: semilla(4) }), 5);
  assert.ok(p.opiniones.visitantesDesdeResena < cada);
});
