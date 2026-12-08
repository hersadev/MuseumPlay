import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gran, formatear } from '../js/numeros.js';

const cerca = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≉ ${b}`);

test('normaliza la mantisa entre 1 y 10', () => {
  const g = Gran.de(12345);
  cerca(g.m, 1.2345);
  assert.equal(g.e, 4);
  assert.deepEqual(Gran.de(0), Gran.CERO);
  const pequeño = Gran.de(0.005);
  cerca(pequeño.m, 5);
  assert.equal(pequeño.e, -3);
});

test('acepta { m, e } y vuelve a JSON', () => {
  const g = Gran.de({ m: 1.25, e: 6 });
  assert.equal(g.aNumero(), 1.25e6);
  assert.deepEqual(JSON.parse(JSON.stringify(g)), { m: 1.25, e: 6 });
});

test('suma, resta, multiplica y divide', () => {
  cerca(Gran.de(999).mas(1).aNumero(), 1000);
  cerca(Gran.de(1e6).menos(1).aNumero(), 999999);
  cerca(Gran.de(3e10).por(2e5).aNumero(), 6e15);
  cerca(Gran.de(6e15).entre(3e10).aNumero(), 2e5);
  assert.throws(() => Gran.de(1).entre(0), RangeError);
});

test('suma con exponentes muy distintos conserva el mayor', () => {
  const grande = new Gran(1, 300);
  assert.equal(grande.mas(1), grande);
  assert.equal(Gran.de(1).mas(grande), grande);
});

test('supera el límite de los números de JavaScript', () => {
  const g = new Gran(5, 300).por(new Gran(4, 300));
  assert.equal(g.e, 601);
  cerca(g.m, 2);
  assert.equal(g.aNumero(), Infinity);
});

test('compara con signo', () => {
  assert.ok(Gran.de(10).mayorQue(9));
  assert.ok(Gran.de(-10).menorQue(-9));
  assert.ok(Gran.de(-1).menorQue(0));
  assert.ok(new Gran(1, 100).mayorQue(new Gran(9.99, 99)));
  assert.ok(Gran.de(5).igual({ m: 5, e: 0 }));
  assert.equal(Gran.max(3, 7).aNumero(), 7);
});

test('potencias y suelo', () => {
  cerca(Gran.de(2).elevado(10).aNumero(), 1024, 1e-9);
  const g = Gran.de(1.15).elevado(1000);
  cerca(g.log10(), 1000 * Math.log10(1.15));
  assert.equal(Gran.de(12.9).suelo().aNumero(), 12);
});

test('formato por debajo del millón', () => {
  assert.equal(formatear(0), '0');
  assert.equal(formatear(7.9), '7');
  assert.equal(formatear(7.9, { decimales: 1 }), '7,9');
  assert.equal(formatear(999), '999');
  assert.equal(formatear(1234), '1.234');
  assert.equal(formatear(999999.9), '999.999');
});

test('formato con escala larga española', () => {
  assert.equal(formatear(1.2e6), '1,2 Mill.');
  assert.equal(formatear(1_999_999), '1,9 Mill.'); // trunca, no redondea
  assert.equal(formatear(1.23e9), '1.230 Mill.');
  assert.equal(formatear(3.4e12), '3,4 Bill.');
  assert.equal(formatear(5e18), '5,0 Trill.');
  assert.equal(formatear(new Gran(2.5, 24)), '2,5 Cuatrill.');
  assert.equal(formatear(new Gran(7.77, 65)), '777.000 Decill.');
  assert.equal(formatear(new Gran(1.234, 66)), '1,23e66');
  assert.equal(formatear(-1.2e6), '-1,2 Mill.');
});
