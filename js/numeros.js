// Números grandes: mantisa × 10^exponente, con la mantisa en [1, 10).
// Se guardan en la partida como { m, e } (ver toJSON) y se reconstruyen con Gran.de().

const DIFERENCIA_MAXIMA = 17; // por encima, el sumando pequeño no cambia el resultado

export class Gran {
  constructor(m = 0, e = 0) {
    if (!Number.isFinite(m) || !Number.isFinite(e)) {
      throw new RangeError(`Gran inválido: m=${m}, e=${e}`);
    }
    if (m === 0) {
      this.m = 0;
      this.e = 0;
      return;
    }
    // Un exponente fraccionario (por ejemplo, tras pow) pasa a la mantisa.
    const entero = Math.floor(e);
    m *= 10 ** (e - entero);
    e = entero;

    const salto = Math.floor(Math.log10(Math.abs(m)));
    m /= 10 ** salto;
    e += salto;
    // Corrige errores de redondeo de log10 en los bordes.
    if (Math.abs(m) >= 10) { m /= 10; e += 1; }
    else if (Math.abs(m) < 1) { m *= 10; e -= 1; }

    this.m = m;
    this.e = e;
  }

  static CERO = new Gran(0, 0);

  /** Acepta Gran, número, { m, e } o texto numérico. */
  static de(x) {
    if (x instanceof Gran) return x;
    if (typeof x === 'number') return new Gran(x, 0);
    if (typeof x === 'string') return new Gran(Number(x), 0);
    if (x && typeof x === 'object' && 'm' in x && 'e' in x) return new Gran(Number(x.m), Number(x.e));
    throw new TypeError(`No se puede convertir a Gran: ${JSON.stringify(x)}`);
  }

  static desdeLog10(l) {
    return new Gran(1, l);
  }

  get signo() { return Math.sign(this.m); }
  esCero() { return this.m === 0; }

  neg() { return new Gran(-this.m, this.e); }
  abs() { return new Gran(Math.abs(this.m), this.e); }

  mas(otro) {
    const b = Gran.de(otro);
    if (b.m === 0) return this;
    if (this.m === 0) return b;
    const [mayor, menor] = this.e >= b.e ? [this, b] : [b, this];
    const dif = mayor.e - menor.e;
    if (dif > DIFERENCIA_MAXIMA) return mayor;
    return new Gran(mayor.m + menor.m / 10 ** dif, mayor.e);
  }

  menos(otro) { return this.mas(Gran.de(otro).neg()); }

  por(otro) {
    const b = Gran.de(otro);
    return new Gran(this.m * b.m, this.e + b.e);
  }

  entre(otro) {
    const b = Gran.de(otro);
    if (b.m === 0) throw new RangeError('División entre cero');
    return new Gran(this.m / b.m, this.e - b.e);
  }

  /** Potencia con exponente numérico. Solo para bases positivas. */
  elevado(n) {
    if (this.m === 0) return n === 0 ? new Gran(1) : Gran.CERO;
    if (this.m < 0) throw new RangeError('elevado() solo admite bases positivas');
    return Gran.desdeLog10(this.log10() * n);
  }

  log10() {
    if (this.m <= 0) return -Infinity;
    return Math.log10(this.m) + this.e;
  }

  /** -1, 0 o 1. */
  comparar(otro) {
    const b = Gran.de(otro);
    const sa = this.signo;
    const sb = b.signo;
    if (sa !== sb) return sa > sb ? 1 : -1;
    if (sa === 0) return 0;
    if (this.e !== b.e) return (this.e > b.e ? 1 : -1) * sa;
    if (this.m === b.m) return 0;
    return this.m > b.m ? 1 : -1;
  }

  mayorQue(o) { return this.comparar(o) > 0; }
  menorQue(o) { return this.comparar(o) < 0; }
  mayorOIgual(o) { return this.comparar(o) >= 0; }
  menorOIgual(o) { return this.comparar(o) <= 0; }
  igual(o) { return this.comparar(o) === 0; }

  static max(a, b) { return Gran.de(a).mayorOIgual(b) ? Gran.de(a) : Gran.de(b); }
  static min(a, b) { return Gran.de(a).menorOIgual(b) ? Gran.de(a) : Gran.de(b); }

  /** Redondea hacia abajo. Por encima de 10^15 los decimales ya no existen. */
  suelo() {
    if (this.e >= 15) return this;
    return new Gran(Math.floor(this.aNumero()), 0);
  }

  /** Puede devolver Infinity si el número no cabe en un double. */
  aNumero() {
    return this.m * 10 ** this.e;
  }

  toJSON() {
    // 12 cifras significativas bastan y acortan la partida guardada.
    return { m: Number(this.m.toPrecision(12)), e: this.e };
  }

  toString() {
    return formatear(this);
  }
}

// ── Formato en español ────────────────────────────────────────────────
// Escala larga: millón 10^6, billón 10^12, trillón 10^18…
// Entre dos escalas se usan miles: "12.345 Mill." en vez de "12,3 mil Mill.".

const ESCALAS = [
  [60, 'Decill.'],
  [54, 'Nonill.'],
  [48, 'Octill.'],
  [42, 'Septill.'],
  [36, 'Sextill.'],
  [30, 'Quintill.'],
  [24, 'Cuatrill.'],
  [18, 'Trill.'],
  [12, 'Bill.'],
  [6, 'Mill.'],
];

const EPSILON = 1e-9;

function agrupar(entero) {
  return String(entero).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function conDecimales(valor, decimales) {
  const f = 10 ** decimales;
  const truncado = Math.floor(valor * f + EPSILON) / f;
  const [ent, dec] = truncado.toFixed(decimales).split('.');
  return dec ? `${agrupar(ent)},${dec}` : agrupar(ent);
}

/**
 * Formatea para la interfaz. Siempre trunca: nunca muestra más de lo que hay.
 *   999 → "999"   ·   12345 → "12.345"   ·   1,2e6 → "1,2 Mill."
 *   3,4e12 → "3,4 Bill."   ·   1,23e9 → "1.230 Mill."
 * @param {Gran|number|{m:number,e:number}} x
 * @param {{decimales?: number}} [opciones] decimales para valores menores de 1000 (por defecto 0)
 */
export function formatear(x, { decimales = 0 } = {}) {
  const g = Gran.de(x);
  if (g.m < 0) return `-${formatear(g.abs(), { decimales })}`;
  if (g.m === 0) return '0';

  if (g.e < 6) {
    const n = g.aNumero();
    return conDecimales(n, n < 1000 ? decimales : 0);
  }

  const escala = ESCALAS.find(([exp]) => g.e >= exp);
  if (!escala || g.e >= 66) {
    const mant = conDecimales(g.m, 2);
    return `${mant}e${g.e}`;
  }

  const [exp, nombre] = escala;
  const valor = g.m * 10 ** (g.e - exp); // entre 1 y 999.999
  const texto = valor < 1000 ? conDecimales(valor, 1) : conDecimales(valor, 0);
  return `${texto} ${nombre}`;
}
