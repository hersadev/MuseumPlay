// Vista del museo en pixel art: vestíbulo y salas en el orden del recorrido, con sus colores,
// las obras colgadas (pixeladas a partir de su imagen real) y visitantes paseando.
//
// Se dibuja en un lienzo de baja resolución que el CSS amplía sin suavizar (image-rendering: pixelated).

import * as J from '../juego.js';

const ESCALA = 3;
const ALTO = 72;
const ANCHO_VESTIBULO = 52;
const ANCHO_SALA = 92;
const SUELO = 52; // y donde empieza el suelo
const FPS = 15;

const MARCO = { comun: '#7a4e2d', rara: '#9fb3c8', epica: '#a678c8', legendaria: '#e8c45a' };
const PIELES = ['#f1c9a5', '#e0ac85', '#c68a5e', '#9c6644', '#6f4a33'];
const ROPA = ['#c0392b', '#2e86de', '#27ae60', '#f39c12', '#8e44ad', '#16a085', '#d35400', '#34495e', '#e84393', '#f5f6fa'];
const PELO = ['#2d1b12', '#5a3a22', '#a0522d', '#d8b45f', '#888888', '#111111'];

const azar = (a, b) => a + Math.random() * (b - a);
const elegir = (lista) => lista[Math.floor(Math.random() * lista.length)];

/** Aclara (+) u oscurece (−) un color #rrggbb. */
function tono(hex, cantidad) {
  const n = parseInt(hex.slice(1), 16);
  const canal = (desplazamiento) => {
    const v = (n >> desplazamiento) & 255;
    return Math.max(0, Math.min(255, Math.round(cantidad > 0 ? v + (255 - v) * cantidad : v * (1 + cantidad))));
  };
  return `rgb(${canal(16)},${canal(8)},${canal(0)})`;
}

/** Posiciones de los huecos en la pared de una sala (coordenadas relativas a la sala). */
function posicionesHuecos(huecos) {
  const filas = huecos > 4 ? 2 : 1;
  const porFila = Math.ceil(huecos / filas);
  const ancho = 15;
  const alto = filas === 2 ? 13 : 16;
  const hueco = (ANCHO_SALA - 8 - porFila * ancho) / (porFila + 1);
  const posiciones = [];
  for (let i = 0; i < huecos; i++) {
    const fila = Math.floor(i / porFila);
    const col = i % porFila;
    posiciones.push({
      x: Math.round(4 + hueco + col * (ancho + hueco)),
      y: filas === 2 ? 15 + fila * 18 : 22,
      w: ancho,
      h: alto,
    });
  }
  return posiciones;
}

export function crearEscena(contenedor, { alTocarObra, alTocarHueco }) {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'escena-lienzo';
  lienzo.setAttribute('role', 'img');
  contenedor.append(lienzo);
  const ctx = lienzo.getContext('2d');

  let c = null;
  let p = null;
  let disposicion = { ancho: ANCHO_VESTIBULO, salas: [], marcos: [] };
  let visitantes = [];
  const miniaturas = new Map(); // id → canvas pixelado (o null mientras carga)
  let activo = false;
  let ultimoFrame = 0;
  let pendienteDibujo = true;

  // ── Imágenes de las obras, pixeladas ─────────────────────────────

  function miniatura(def, w, h) {
    const clave = `${def.id}:${w}x${h}`;
    if (miniaturas.has(clave)) return miniaturas.get(clave);
    miniaturas.set(clave, null);
    if (!def.imagen?.url) return null;
    // Sin crossOrigin: el lienzo queda «contaminado», pero nunca se leen sus píxeles.
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      // Recorte centrado para llenar el marco, y reducción con suavizado (promedia colores):
      // al ampliarla sin suavizar queda como pixel art de la obra real.
      const lado = Math.min(img.width / w, img.height / h);
      const sw = w * lado;
      const sh = h * lado;
      const peq = document.createElement('canvas');
      peq.width = w;
      peq.height = h;
      const pctx = peq.getContext('2d');
      pctx.imageSmoothingEnabled = true;
      pctx.imageSmoothingQuality = 'high';
      pctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
      miniaturas.set(clave, peq);
      pendienteDibujo = true;
    };
    img.src = def.imagen.url.replace(/\/500px-/, '/120px-');
    return null;
  }

  // ── Disposición ─────────────────────────────────────────────────

  function calcularDisposicion() {
    const salas = [];
    const marcos = [];
    let x = ANCHO_VESTIBULO;
    for (const sala of p.salas) {
      const ids = J.obrasEnSala(p, sala.id);
      const posiciones = posicionesHuecos(sala.huecos);
      posiciones.forEach((pos, i) => {
        marcos.push({ ...pos, x: x + pos.x, sala: sala.id, id: ids[i] ?? null });
      });
      salas.push({ id: sala.id, x, color: J.colorDeSala(c, p, sala.id) });
      x += ANCHO_SALA;
    }
    disposicion = { ancho: x, salas, marcos };
    lienzo.width = x;
    lienzo.height = ALTO;
    lienzo.style.width = `${x * ESCALA}px`;
    lienzo.style.height = `${ALTO * ESCALA}px`;
    const nombres = p.salas.map((s) => c.salas.get(s.id).nombre).join(', ');
    lienzo.setAttribute('aria-label', `Vista del museo: vestíbulo${nombres ? `, ${nombres}` : ''}`);
  }

  // ── Visitantes ──────────────────────────────────────────────────

  function cuantosVisitantes() {
    const v = J.visitantesPorSegundo(c, p);
    if (v <= 0) return 0;
    return Math.max(1, Math.min(36, Math.round(2 + 5 * Math.log10(1 + v * 5))));
  }

  function nuevoVisitante(enLaPuerta = true) {
    return {
      x: enLaPuerta ? 6 : azar(8, disposicion.ancho - 8),
      y: azar(SUELO + 4, ALTO - 3),
      destino: null,
      espera: azar(0, 2),
      velocidad: azar(7, 13),
      piel: elegir(PIELES),
      ropa: elegir(ROPA),
      pantalon: elegir(['#2c3e50', '#3d3d3d', '#5d4037', '#1e3799', '#7f8c8d']),
      pelo: elegir(PELO),
      paso: 0,
      mira: 1,
      salir: false,
    };
  }

  function elegirDestino(v) {
    const ocupados = disposicion.marcos.filter((m) => m.id);
    if (!ocupados.length || Math.random() < 0.12) {
      v.destino = 4;
      v.salir = true;
      return;
    }
    const m = elegir(ocupados);
    v.destino = m.x + m.w / 2 + azar(-3, 3);
  }

  function moverVisitantes(dt) {
    const objetivo = cuantosVisitantes();
    if (visitantes.length < objetivo && Math.random() < dt * 1.5) visitantes.push(nuevoVisitante());
    visitantes = visitantes.filter((v) => {
      if (v.espera > 0) {
        v.espera -= dt;
        return true;
      }
      if (v.destino === null) elegirDestino(v);
      const dx = v.destino - v.x;
      if (Math.abs(dx) < 1) {
        if (v.salir) return visitantes.length <= objetivo ? (Object.assign(v, nuevoVisitante()), true) : false;
        v.destino = null;
        v.espera = azar(2, 6);
        v.paso = 0;
        return true;
      }
      v.mira = Math.sign(dx);
      v.x += v.mira * Math.min(Math.abs(dx), v.velocidad * dt);
      v.paso += dt * 6;
      return true;
    });
  }

  // ── Dibujo ──────────────────────────────────────────────────────

  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function dibujarVestibulo() {
    rect(0, 0, ANCHO_VESTIBULO, SUELO, '#e9dcc3');
    rect(0, 0, ANCHO_VESTIBULO, 7, '#5b4636');
    rect(0, 7, ANCHO_VESTIBULO, 2, '#c8b28e');
    // Puerta de entrada con arco
    rect(6, 22, 14, SUELO - 22, '#3b2a20');
    rect(8, 19, 10, 3, '#3b2a20');
    rect(10, 17, 6, 2, '#3b2a20');
    rect(8, 24, 10, SUELO - 24, '#87b5d6');
    rect(12, 24, 1, SUELO - 24, '#3b2a20');
    // Taquilla
    rect(28, 40, 20, 12, '#7a2a35');
    rect(28, 39, 20, 2, '#a8453f');
    rect(36, 33, 4, 3, '#f1c9a5'); // cabeza
    rect(35, 36, 6, 4, '#2c4a6b'); // uniforme
    // Cartel
    rect(28, 13, 20, 9, '#6b1d2a');
    rect(29, 14, 18, 7, '#f0c96a');
    rect(31, 16, 14, 1, '#6b1d2a');
    rect(31, 18, 10, 1, '#6b1d2a');
  }

  function dibujarSala(sala) {
    const { x, color } = sala;
    rect(x, 0, ANCHO_SALA, SUELO, color);
    // Textura sutil de la pared
    for (let i = 0; i < ANCHO_SALA; i += 6) rect(x + i, 10, 1, SUELO - 10, tono(color, -0.06));
    rect(x, 0, ANCHO_SALA, 7, '#3a2c24'); // techo
    rect(x, 7, ANCHO_SALA, 2, tono(color, 0.35)); // moldura
    rect(x, SUELO - 3, ANCHO_SALA, 3, tono(color, -0.35)); // zócalo
    // Paso entre salas
    rect(x, 18, 3, SUELO - 18, tono(color, -0.55));
    rect(x + 1, 16, 1, 2, tono(color, -0.55));
  }

  function dibujarMarco(m) {
    const def = m.id ? c.obras.get(m.id) : null;
    // Foco de luz en el techo
    rect(m.x + m.w / 2 - 1, 7, 3, 1, '#fff3b0');
    if (!def) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.setLineDash([1, 1]);
      ctx.strokeRect(m.x + 0.5, m.y + 0.5, m.w - 1, m.h - 1);
      ctx.setLineDash([]);
      return;
    }
    const tipo = def.tipo ?? 'pintura';
    if (tipo === 'pintura') {
      // Halo de luz sobre la pared
      ctx.fillStyle = 'rgba(255,240,190,0.06)';
      ctx.fillRect(m.x - 2, m.y - 3, m.w + 4, m.h + 6);
      rect(m.x + 1, m.y + 1, m.w, m.h, 'rgba(0,0,0,0.35)'); // sombra
      rect(m.x, m.y, m.w, m.h, MARCO[def.rareza]);
      const img = miniatura(def, m.w - 2, m.h - 2);
      if (img) ctx.drawImage(img, m.x + 1, m.y + 1);
      else rect(m.x + 1, m.y + 1, m.w - 2, m.h - 2, '#cbbba0');
      if (def.rareza === 'legendaria') {
        rect(m.x - 1, m.y - 1, 1, 1, '#fff6c8');
        rect(m.x + m.w, m.y - 1, 1, 1, '#fff6c8');
      }
    } else {
      // Escultura u objeto: hornacina iluminada con peana
      rect(m.x, m.y, m.w, m.h, 'rgba(0,0,0,0.3)');
      rect(m.x + 1, m.y + 1, m.w - 2, m.h - 3, 'rgba(255,240,200,0.25)');
      const img = miniatura(def, m.w - 4, m.h - 5);
      if (img) ctx.drawImage(img, m.x + 2, m.y + 1);
      rect(m.x + 1, m.y + m.h - 3, m.w - 2, 3, MARCO[def.rareza]);
    }
  }

  function dibujarSuelo() {
    const { ancho } = disposicion;
    rect(0, SUELO, ancho, ALTO - SUELO, '#a0764b');
    for (let y = SUELO; y < ALTO; y += 4) {
      rect(0, y, ancho, 1, '#8a6440');
      const desfase = (y / 4) % 2 ? 0 : 7;
      for (let x = desfase; x < ancho; x += 14) rect(x, y, 1, 4, '#8a6440');
    }
    // Alfombra roja en el vestíbulo
    rect(4, SUELO + 2, 22, ALTO - SUELO - 3, '#8e2b2b');
    rect(5, SUELO + 3, 20, 1, '#c0504d');
  }

  function dibujarVisitante(v) {
    const x = Math.round(v.x);
    const y = Math.round(v.y);
    const zancada = Math.floor(v.paso) % 2;
    rect(x - 1, y - 9, 3, 1, v.pelo); // pelo
    rect(x - 1, y - 8, 3, 2, v.piel); // cara
    rect(x - 2, y - 6, 5, 4, v.ropa); // cuerpo
    rect(x - 1, y - 2, 1, 2 - zancada, v.pantalon); // piernas
    rect(x + 1, y - 2, 1, 1 + zancada, v.pantalon);
    rect(x - 2, y, 5, 1, 'rgba(0,0,0,0.18)'); // sombra
  }

  function dibujar() {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    dibujarVestibulo();
    disposicion.salas.forEach(dibujarSala);
    disposicion.marcos.forEach(dibujarMarco);
    dibujarSuelo();
    [...visitantes].sort((a, b) => a.y - b.y).forEach(dibujarVisitante);
  }

  // ── Bucle y eventos ─────────────────────────────────────────────

  function bucle(ahora) {
    if (!activo) return;
    const dt = Math.min((ahora - ultimoFrame) / 1000, 0.5);
    if (dt >= 1 / FPS) {
      ultimoFrame = ahora;
      moverVisitantes(dt);
      dibujar();
      pendienteDibujo = false;
    } else if (pendienteDibujo) {
      dibujar();
      pendienteDibujo = false;
    }
    requestAnimationFrame(bucle);
  }

  lienzo.addEventListener('click', (e) => {
    const r = lienzo.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * lienzo.width;
    const y = ((e.clientY - r.top) / r.height) * lienzo.height;
    const m = disposicion.marcos.find((k) => x >= k.x - 1 && x <= k.x + k.w + 1 && y >= k.y - 1 && y <= k.y + k.h + 1);
    if (!m) return;
    if (m.id) alTocarObra(m.id);
    else alTocarHueco(m.sala);
  });

  const reducirMovimiento = matchMedia('(prefers-reduced-motion: reduce)');

  return {
    /** Vuelve a calcular salas y obras tras cualquier cambio en la partida. */
    actualizar(contenido, partida) {
      const salaNueva = p && partida.salas.length > p.salas.length;
      c = contenido;
      p = partida;
      calcularDisposicion();
      if (!visitantes.length) {
        visitantes = Array.from({ length: cuantosVisitantes() }, () => nuevoVisitante(false));
      }
      pendienteDibujo = true;
      if (salaNueva) contenedor.scrollTo({ left: contenedor.scrollWidth, behavior: 'smooth' });
      if (!activo || reducirMovimiento.matches) dibujar();
    },
    /** Anima solo mientras se ve (pestaña Museo y app en primer plano). */
    activar(si) {
      if (si === activo) return;
      activo = si && !reducirMovimiento.matches;
      if (activo) {
        ultimoFrame = performance.now();
        requestAnimationFrame(bucle);
      } else if (c) {
        dibujar();
      }
    },
  };
}
