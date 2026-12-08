import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Gran } from '../js/numeros.js';
import { partidaNueva } from '../js/estado.js';
import * as J from '../js/juego.js';
import * as D from '../js/dinamizador.js';
import { avanzarTiempo } from '../js/tiempo.js';
import { generarResena } from '../js/opiniones.js';

const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const equilibrio = leer('equilibrio.json');
const eventos = leer('eventos.json');
const c = J.crearContenido({ equilibrio, eventos, salas: leer('salas.json'), obras: leer('obras.json') });
const d = equilibrio.dinamizador;
const HORA = 3600e3;
const T0 = Date.parse('2026-12-08T10:00:00Z');
const fijo = (x) => () => x;

function museo() {
  const p = partidaNueva(new Date(T0));
  p.entradas = Gran.de(1e6);
  J.abrirSala(c, p, 'siglo-de-oro');
  for (const o of c.listaObras.filter((o) => o.sala === 'siglo-de-oro' && o.rareza === 'comun').slice(0, 3)) J.adquirir(c, p, o.id);
  return p;
}

/** Hace pasar horas de reloj (sin tope de ausencia) y devuelve lo que ha cambiado. */
const pasar = (p, desde, horas, azar = fijo(0.5)) =>
  avanzarTiempo(c, p, { desde, ahora: desde + horas * HORA, azar });

test('los eventos del catálogo tienen los campos necesarios', () => {
  assert.ok(eventos.length >= 10);
  for (const e of eventos) {
    assert.ok(e.id && e.nombre && e.descripcion, e.id);
    assert.ok(e.dias[0] >= 1 && e.dias[1] >= e.dias[0], e.id);
    assert.ok(e.amplitud > 0 && e.amplitud <= 0.6, e.id);
    assert.ok(e.sesgo >= -1 && e.sesgo <= 1, e.id);
  }
  assert.equal(new Set(eventos.map((e) => e.id)).size, eventos.length);
});

test('el dinamizador no viene hasta que hay obras expuestas, y luego trae una propuesta', () => {
  const vacio = partidaNueva(new Date(T0));
  pasar(vacio, T0, 48);
  assert.equal(vacio.programacion.propuesta, null);

  const p = museo();
  pasar(p, T0, 0.01); // programa la primera visita
  assert.ok(p.programacion.proximaVisita);
  const llega = Date.parse(p.programacion.proximaVisita);
  assert.ok(llega - T0 <= d.primeraVisitaHoras[1] * HORA);
  const cambios = pasar(p, T0, d.primeraVisitaHoras[1] + 0.1);
  assert.ok(cambios.propuesta);
  assert.ok(['evento', 'prestamo'].includes(p.programacion.propuesta.tipo));
});

test('rechazar no cuesta nada y el dinamizador vuelve más tarde', () => {
  const p = museo();
  p.programacion.propuesta = D.crearPropuesta(c, p, T0, { azar: fijo(0.9) });
  assert.ok(D.rechazarPropuesta(c, p, T0).ok);
  assert.equal(p.programacion.propuesta, null);
  assert.equal(p.prestigio, 0);
  assert.ok(Date.parse(p.programacion.proximaVisita) - T0 >= d.visitaCadaHoras[0] * HORA);
});

test('una propuesta sin contestar caduca', () => {
  const p = museo();
  p.programacion.propuesta = D.crearPropuesta(c, p, T0, { azar: fijo(0.9) });
  const cambios = pasar(p, T0, d.propuestaCaducaHoras + 1);
  assert.ok(cambios.caducada);
});

test('un evento que gusta trae visitantes y da prestigio al terminar', () => {
  const p = museo();
  const antes = J.visitantesPorHora(c, p);
  p.programacion.propuesta = { tipo: 'evento', id: 'noche-de-los-museos', dias: 2, caduca: new Date(T0 + HORA).toISOString() };
  assert.ok(D.aceptarPropuesta(c, p, T0, { azar: fijo(0.99) }).ok);
  assert.ok(p.programacion.actual.acogida > 0);
  assert.ok(J.visitantesPorHora(c, p) > antes);
  assert.equal(D.acogidaRevelada(c, p, T0), false);
  assert.ok(D.acogidaRevelada(c, p, T0 + d.revelarTrasHoras * HORA));

  const cambios = pasar(p, T0, 49);
  assert.equal(cambios.terminado.resultado, 'exito');
  assert.ok(p.prestigio > 0);
  assert.equal(p.programacion.actual, null);
  assert.ok(J.multiplicadorPrestigio(c, p) > 1);
});

test('un evento que no cuaja resta visitantes; cancelarlo lo corta pero cuesta prestigio', () => {
  const p = museo();
  const antes = J.visitantesPorHora(c, p);
  p.programacion.propuesta = { tipo: 'evento', id: 'rodaje', dias: 3, caduca: new Date(T0 + HORA).toISOString() };
  D.aceptarPropuesta(c, p, T0, { azar: fijo(0) });
  assert.ok(J.visitantesPorHora(c, p) < antes);
  const r = D.cancelarEvento(c, p, T0 + 2 * HORA);
  assert.equal(r.resultado, 'cancelado');
  assert.equal(p.prestigio, d.prestigioCancelar);
  assert.ok(J.visitantesPorHora(c, p) < antes, 'con prestigio negativo vienen menos');
  assert.ok(J.visitantesPorHora(c, p) >= antes * equilibrio.prestigio.multiplicadorMinimo);
});

test('si el evento termina durante una ausencia, cada tramo se cobra con su efecto', () => {
  const conEvento = museo();
  conEvento.programacion.propuesta = { tipo: 'evento', id: 'noche-de-los-museos', dias: 1, caduca: new Date(T0 + HORA).toISOString() };
  D.aceptarPropuesta(c, conEvento, T0, { azar: fijo(0.99) });
  const sinEvento = museo();
  // 48 h fuera: el evento dura la primera mitad (con un horario parecido en las dos)
  const a = avanzarTiempo(c, conEvento, { desde: T0, ahora: T0 + 48 * HORA, azar: fijo(0.5) });
  const b = avanzarTiempo(c, sinEvento, { desde: T0, ahora: T0 + 48 * HORA, azar: fijo(0.5) });
  assert.ok(a.terminado);
  // Primera mitad con el evento (×1,5) y segunda con el prestigio ganado (+5 %): ≈ ×1,275 en total.
  const proporcion = a.visitantes / b.visitantes;
  assert.ok(proporcion > 1.2 && proporcion < 1.35, String(proporcion));
});

test('un préstamo cuelga una obra que no tienes y su efecto depende de la acogida', () => {
  const p = museo();
  const antes = J.visitantesPorHora(c, p);
  p.programacion.propuesta = D.crearPropuesta(c, p, T0, { azar: fijo(0) }); // azar 0 → préstamo
  assert.equal(p.programacion.propuesta.tipo, 'prestamo');
  const obra = p.programacion.propuesta.obra;
  assert.ok(!J.tieneObra(p, obra));
  D.aceptarPropuesta(c, p, T0, { azar: fijo(0.99) });
  assert.equal(J.obraPrestada(p), obra);
  assert.ok(J.visitantesPorHora(c, p) > antes);
  D.cancelarEvento(c, p, T0);
  p.prestigio = 0;
  p.programacion.propuesta = { tipo: 'prestamo', id: 'prestamo', obra, dias: 2, caduca: new Date(T0 + HORA).toISOString() };
  D.aceptarPropuesta(c, p, T0, { azar: fijo(0) });
  assert.ok(J.visitantesPorHora(c, p) < antes, 'un préstamo que no gusta también resta');
});

test('durante un evento el público lo comenta en el libro de visitas', () => {
  const p = museo();
  p.programacion.propuesta = { tipo: 'evento', id: 'escape-room', dias: 3, caduca: new Date(T0 + HORA).toISOString() };
  D.aceptarPropuesta(c, p, T0, { azar: fijo(0.5) });
  const r = generarResena(c, p, { azar: fijo(0.01) });
  assert.equal(r.factor, 'evento');
  assert.equal(r.evento, 'escape-room');
});

test('los eventos con fecha solo se proponen en ella, una vez al año', () => {
  const p = museo();
  const navidad = new Date(2026, 11, 23, 12).getTime();
  const antes = new Date(2026, 11, 16, 12).getTime();
  assert.equal(D.eventoDeFecha(c, p, antes), null);
  assert.equal(D.eventoDeFecha(c, p, navidad).evento.id, 'belen-y-villancicos');
  // Fuera de su fecha nunca sale en el sorteo
  for (let i = 0; i < 40; i++) {
    const prop = D.crearPropuesta(c, p, antes, { azar: fijo(i / 40) });
    assert.ok(!c.eventos.get(prop.id)?.fecha, prop.id);
  }
  // En su fecha, el dinamizador vuelve enseguida aunque tuviera la visita para dentro de días
  p.programacion.proximaVisita = new Date(navidad + 72 * HORA).toISOString();
  pasar(p, navidad, 0.01);
  assert.ok(Date.parse(p.programacion.proximaVisita) < navidad + HORA);
  pasar(p, navidad + 0.01 * HORA, 1);
  assert.equal(p.programacion.propuesta?.id, 'belen-y-villancicos');
  assert.ok(Date.parse(p.programacion.propuesta.caduca) <= new Date(2027, 0, 7).getTime());
  // Si se rechaza, no vuelve a proponerlo esa Navidad
  D.rechazarPropuesta(c, p, navidad + HORA, { azar: fijo(0.5) });
  assert.equal(D.eventoDeFecha(c, p, navidad + 2 * HORA), null);
  assert.ok(D.eventoDeFecha(c, p, new Date(2027, 11, 23).getTime()), 'la Navidad siguiente sí');
});
