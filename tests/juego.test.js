import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Gran } from '../js/numeros.js';
import { partidaNueva } from '../js/estado.js';
import * as J from '../js/juego.js';

const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const equilibrio = leer('equilibrio.json');

// Contenido pequeño y controlado para que los tests no dependan del catálogo real.
const c = J.crearContenido({
  equilibrio,
  salas: leer('salas.json'),
  obras: [
    { id: 'a', titulo: 'A', sala: 'antiguedad', rareza: 'comun' },
    { id: 'b', titulo: 'B', sala: 'antiguedad', rareza: 'comun' },
    { id: 'm', titulo: 'M', sala: 'medieval', rareza: 'rara' },
    { id: 'l', titulo: 'L', sala: 'siglo-de-oro', rareza: 'legendaria' },
  ],
});

const rica = () => {
  const p = partidaNueva(new Date('2026-12-08T10:00:00Z'));
  p.entradas = Gran.de(1e15);
  return p;
};

test('la primera sala es gratis y se elige libremente', () => {
  const p = partidaNueva();
  assert.ok(J.costeAbrirSala(c, p).esCero());
  assert.ok(J.abrirSala(c, p, 'siglos-xviii-xix').ok);
  assert.equal(p.salas[0].id, 'siglos-xviii-xix');
  assert.equal(J.abrirSala(c, p, 'siglos-xviii-xix').motivo, 'ya_abierta');
  // La segunda cuesta lo mismo sea cual sea.
  assert.equal(J.costeAbrirSala(c, p).aNumero(), equilibrio.salas.costesApertura[1]);
});

test('adquirir cuelga la obra en su sala si hay sitio y si no la manda al almacén', () => {
  const p = rica();
  J.abrirSala(c, p, 'antiguedad');
  assert.deepEqual(J.adquirir(c, p, 'a'), { ok: true, sala: 'antiguedad' });
  assert.deepEqual(J.adquirir(c, p, 'm'), { ok: true, sala: null });
  assert.equal(J.adquirir(c, p, 'a').motivo, 'ya_la_tienes');
  assert.deepEqual(J.obrasEnAlmacen(p), ['m']);
});

test('sin entradas no se compra nada y no se cobra', () => {
  const p = partidaNueva();
  J.abrirSala(c, p, 'antiguedad');
  assert.equal(J.adquirir(c, p, 'l').motivo, 'sin_entradas');
  assert.ok(p.entradas.esCero());
  assert.equal(J.tieneObra(p, 'l'), false);
});

test('el coste de cada rareza sube con las que ya tienes de esa rareza', () => {
  const p = rica();
  J.abrirSala(c, p, 'antiguedad');
  const primero = J.costeAdquirir(c, p, 'b');
  J.adquirir(c, p, 'a');
  const segundo = J.costeAdquirir(c, p, 'b');
  assert.ok(Math.abs(segundo.aNumero() / primero.aNumero() - equilibrio.rarezas.comun.crecimiento) < 1e-9);
  // Una rara no se encarece por tener comunes.
  assert.equal(J.costeAdquirir(c, p, 'm').aNumero(), equilibrio.rarezas.rara.coste);
});

test('la ambientación premia colgar cada obra en la sala de su época', () => {
  const p = rica();
  J.abrirSala(c, p, 'antiguedad');
  J.abrirSala(c, p, 'medieval');
  J.adquirir(c, p, 'a');
  const enSuSala = J.atractivoObra(c, p, 'a');
  assert.ok(J.exponer(p, 'a', 'medieval').ok);
  const fuera = J.atractivoObra(c, p, 'a');
  assert.ok(Math.abs(enSuSala / fuera - equilibrio.ambientacion) < 1e-9);
  J.retirar(p, 'a');
  assert.equal(J.atractivoObra(c, p, 'a'), 0);
});

test('las salas tienen huecos limitados y se pueden ampliar hasta el máximo', () => {
  const p = rica();
  J.abrirSala(c, p, 'antiguedad');
  const sala = p.salas[0];
  sala.huecos = 1;
  J.adquirir(c, p, 'a');
  J.adquirir(c, p, 'b');
  assert.equal(p.obras.b.sala, null);
  assert.equal(J.exponer(p, 'b', 'antiguedad').motivo, 'sala_llena');
  assert.ok(J.ampliarSala(c, p, 'antiguedad').ok);
  assert.ok(J.exponer(p, 'b', 'antiguedad').ok);
  sala.huecos = equilibrio.salas.huecosMaximos;
  assert.equal(J.ampliarSala(c, p, 'antiguedad').motivo, 'sala_al_maximo');
});

test('abrir una sala cuelga las obras de su época que esperaban en el almacén', () => {
  const p = rica();
  J.abrirSala(c, p, 'antiguedad');
  J.adquirir(c, p, 'm');
  assert.equal(p.obras.m.sala, null);
  J.abrirSala(c, p, 'medieval');
  assert.equal(p.obras.m.sala, 'medieval');
});

test('el jugador ordena y pinta sus salas', () => {
  const p = rica();
  J.abrirSala(c, p, 'antiguedad');
  J.abrirSala(c, p, 'medieval');
  assert.ok(J.moverSala(p, 'medieval', -1).ok);
  assert.deepEqual(p.salas.map((s) => s.id), ['medieval', 'antiguedad']);
  assert.equal(J.moverSala(p, 'medieval', -1).motivo, 'fuera_de_rango');
  assert.ok(J.pintarSala(c, p, 'medieval', equilibrio.colores[0]).ok);
  assert.equal(J.colorDeSala(c, p, 'medieval'), equilibrio.colores[0]);
  assert.equal(J.pintarSala(c, p, 'medieval', '#123456').motivo, 'color_no_valido');
  J.pintarSala(c, p, 'medieval', null);
  assert.equal(J.colorDeSala(c, p, 'medieval'), c.salas.get('medieval').color);
});

test('mejorar una obra sube su atractivo', () => {
  const p = rica();
  J.abrirSala(c, p, 'antiguedad');
  J.adquirir(c, p, 'a');
  const antes = J.atractivoObra(c, p, 'a');
  assert.ok(J.mejorarObra(c, p, 'a').ok);
  assert.equal(p.obras.a.nivel, 2);
  assert.ok(J.atractivoObra(c, p, 'a') > antes);
});

test('las mejoras multiplican visitantes e ingresos', () => {
  const p = rica();
  J.abrirSala(c, p, 'antiguedad');
  J.adquirir(c, p, 'a');
  const v0 = J.visitantesPorHora(c, p);
  const i0 = J.ingresoPorVisitante(c, p);
  J.comprarMejora(c, p, 'guias');
  J.comprarMejora(c, p, 'audioguias');
  J.comprarMejora(c, p, 'cafeteria');
  J.comprarMejora(c, p, 'tienda');
  assert.ok(J.visitantesPorHora(c, p) > v0);
  assert.ok(J.ingresoPorVisitante(c, p) > i0);
  assert.deepEqual(p.mejoras.audioguias, ['es']);
  for (let i = 1; i < equilibrio.mejoras.audioguias.idiomas.length; i++) J.comprarMejora(c, p, 'audioguias');
  assert.equal(J.costeMejora(c, p, 'audioguias'), null);
  assert.equal(J.comprarMejora(c, p, 'audioguias').motivo, 'al_maximo');
});

test('avanzar cobra las horas abiertas según la afluencia y descuenta el personal', () => {
  const p = partidaNueva();
  J.abrirSala(c, p, 'antiguedad');
  p.obras.a = { nivel: 1, sala: 'antiguedad' };
  // Martes a las 12:00 (hora local), sin festivos cerca: abierto con el horario inicial
  const desde = new Date(2026, 11, 15, 12).getTime();
  const ganado = J.avanzar(c, p, desde, desde + 100e3);
  const afluencia = equilibrio.horario.afluencia.porHora[12] * equilibrio.horario.afluencia.porDia[2];
  const ingresos = (J.ingresosPorHora(c, p) * afluencia * 100) / 3600;
  const gastos = (J.costePersonalHora(c, p) * 100) / 3600;
  assert.ok(Math.abs(ganado.entradas.aNumero() - (ingresos - gastos)) < 1e-9);
  assert.ok(Math.abs(p.entradas.aNumero() - (ingresos - gastos)) < 1e-9);
  assert.ok(p.estadisticas.visitantes > 0);
  assert.ok(p.estadisticas.gastosPersonal.aNumero() > 0);
});

test('con el museo cerrado no entra nadie ni se paga personal', () => {
  const p = partidaNueva();
  J.abrirSala(c, p, 'antiguedad');
  p.obras.a = { nivel: 1, sala: 'antiguedad' };
  const noche = new Date(2026, 11, 15, 22).getTime(); // martes a las 22:00
  const lunes = new Date(2026, 11, 14, 12).getTime(); // cierra los lunes
  for (const desde of [noche, lunes]) {
    const ganado = J.avanzar(c, p, desde, desde + 3600e3);
    assert.equal(ganado.visitantes, 0);
    assert.equal(ganado.horasAbierto, 0);
  }
  assert.ok(p.entradas.esCero());
  assert.equal(J.visitantesAhora(c, p, noche), 0);
  assert.equal(J.ingresosAhora(c, p, noche), 0);
});

test('las entradas no bajan de cero si el personal cuesta más de lo que entra', () => {
  const p = partidaNueva();
  J.abrirSala(c, p, 'antiguedad');
  p.obras.a = { nivel: 1, sala: 'antiguedad' };
  p.horario = { dias: Array(7).fill({ abre: 0, cierra: 24 }) };
  const madrugada = new Date(2026, 11, 8, 3).getTime(); // a las 3 apenas viene nadie
  const ganado = J.avanzar(c, p, madrugada, madrugada + 3600e3);
  assert.ok(ganado.entradas.signo < 0);
  assert.ok(p.entradas.esCero());
});

test('la ausencia cobra como mucho el último día y no cuenta si el reloj va hacia atrás', () => {
  const p = partidaNueva(new Date('2026-12-08T10:00:00Z'));
  const dosHoras = J.ventanaAusencia(c, p, Date.parse('2026-12-08T12:00:00Z'));
  assert.equal(dosHoras.desde, Date.parse('2026-12-08T10:00:00Z'));
  assert.equal(dosHoras.reales, 7200);
  assert.equal(dosHoras.recortado, false);
  const tresDias = J.ventanaAusencia(c, p, Date.parse('2026-12-11T10:00:00Z'));
  assert.equal(tresDias.desde, Date.parse('2026-12-11T10:00:00Z') - equilibrio.ausenciaMaximaHoras * 3600e3);
  assert.equal(tresDias.reales, 3 * 86400);
  assert.ok(tresDias.recortado);
  assert.equal(J.ventanaAusencia(c, p, Date.parse('2026-12-08T09:00:00Z')).reales, 0);
});

test('el nombre del museo se limpia y no puede quedar vacío', () => {
  const p = partidaNueva();
  assert.ok(J.renombrarMuseo(p, '  Museo   de la   Ribera ').ok);
  assert.equal(p.museo.nombre, 'Museo de la Ribera');
  assert.equal(J.renombrarMuseo(p, '   ').motivo, 'nombre_vacio');
  J.renombrarMuseo(p, 'x'.repeat(100));
  assert.equal(p.museo.nombre.length, 40);
});
