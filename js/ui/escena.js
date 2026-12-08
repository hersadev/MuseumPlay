// Vista del museo en pixel art: vestíbulo y salas en el orden del recorrido, con sus colores,
// las obras colgadas (pixeladas a partir de su imagen real) y visitantes que pasean y opinan.
// Sigue la hora real: por las ventanas se ve el día o la noche, entra más gente en hora punta
// (escolares entre semana por la mañana, familias y turistas el fin de semana) y, fuera de
// horario, las luces se apagan y el vigilante hace la ronda con su linterna. Si hay trabajos
// encargados, los operarios aprovechan el cierre (con su foco, escalera, andamio o rodillo) y,
// de día, unos conos avisan de que hay obras pendientes. Según el calendario, el vestíbulo se
// adorna: árbol y guirnalda en Navidad, banderines el Día de los Museos.
//
// Se dibuja en un lienzo de baja resolución que el CSS amplía sin suavizar (image-rendering: pixelated).

import * as J from '../juego.js';
import * as H from '../horario.js';
import * as K from '../calendario.js';
import { sugerencias } from '../opiniones.js';

const ALTO = 72;
const ANCHO_VESTIBULO = 52;
const ANCHO_SALA = 92;
const SUELO = 52; // y donde empieza el suelo
const FPS = 15;

const MARCO = { comun: '#7a4e2d', rara: '#9fb3c8', epica: '#a678c8', legendaria: '#e8c45a' };
const PIELES = ['#f1c9a5', '#e0ac85', '#c68a5e', '#9c6644', '#6f4a33'];
const ROPA = ['#c0392b', '#2e86de', '#27ae60', '#f39c12', '#8e44ad', '#16a085', '#d35400', '#34495e', '#e84393', '#f5f6fa'];
const PELO = ['#2d1b12', '#5a3a22', '#a0522d', '#d8b45f', '#888888', '#111111'];

// El buzón de sugerencias del vestíbulo se puede tocar
const TAQUILLA = { x: 28, w: 20 };
const BUZON = { x: 21, y: 28, w: 6, h: 9 };
// El dinamizador espera junto a la puerta cuando trae una propuesta, y la obra prestada ocupa el cartel
const DINAMIZADOR = { x: 20, y: SUELO + 1, w: 7, h: 11 };
const PRESTAMO = { x: 30, y: 11, w: 16, h: 12 };
const BANDERINES = ['#e0245e', '#f0c96a', '#2e86de', '#27ae60', '#f39c12'];
const GUIRNALDA = ['#c0392b', '#27ae60', '#f0c96a'];
const ARBOL = { x: 23, base: SUELO - 1 }; // árbol de Navidad del vestíbulo, bajo el buzón
const CIELO = { dia: '#87b5d6', crepusculo: '#d98a68', noche: '#1b2340' };
// Cuánto se oscurece el museo con las luces apagadas, según la luz que entra por las ventanas
const OSCURIDAD = { dia: 0.35, crepusculo: 0.5, noche: 0.65 };
const UNIFORMES = ['#c0392b', '#2e86de', '#27ae60', '#f39c12', '#8e44ad']; // gorras de cada grupo escolar

// Iconos de 5×5 para los bocadillos (1 = píxel pintado)
const ICONOS = {
  corazon: { color: '#e0245e', filas: ['.1.1.', '11111', '11111', '.111.', '..1..'] },
  asombro: { color: '#d4a017', filas: ['..1..', '..1..', '..1..', '.....', '..1..'] },
  cafe: { color: '#6f4a33', filas: ['1111.', '11111', '1111.', '1111.', '.11..'] },
  tienda: { color: '#b0413e', filas: ['.111.', '.1.1.', '11111', '11111', '11111'] },
  audio: { color: '#2c4a6b', filas: ['.111.', '1...1', '1...1', '11.11', '11.11'] },
  duda: { color: '#555555', filas: ['.111.', '1...1', '..11.', '.....', '..1..'] },
  puntos: { color: '#555555', filas: ['.....', '.....', '1.1.1', '.....', '.....'] },
  aburrido: { color: '#555555', filas: ['1111.', '..1..', '.1...', '1111.', '.....'] },
  nota: { color: '#7a3fa0', filas: ['..111', '..1.1', '..1.1', '111.1', '11.11'] },
  enfado: { color: '#a12a2a', filas: ['1...1', '.1.1.', '.....', '.111.', '1...1'] },
  reloj: { color: '#2c4a6b', filas: ['.111.', '1.1.1', '1.11.', '1...1', '.111.'] },
  idea: { color: '#d4a017', filas: ['.111.', '11111', '.111.', '..1..', '.111.'] },
};

// Qué icono pone cara a cada queja
const ICONO_QUEJA = {
  ocupacion: 'puntos',
  ambientacion: 'duda',
  variedad: 'puntos',
  obrasMaestras: 'aburrido',
  servicios: { guias: 'duda', cafeteria: 'cafe', tienda: 'tienda', audioguias: 'audio' },
  horario: 'reloj',
};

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

const dentro = (zona, x, y) => x >= zona.x - 1 && x <= zona.x + zona.w + 1 && y >= zona.y - 1 && y <= zona.y + zona.h + 1;

export function crearEscena(contenedor, { alTocarObra, alTocarHueco, alTocarBuzon, alTocarDinamizador }) {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'escena-lienzo';
  lienzo.setAttribute('role', 'img');
  contenedor.append(lienzo);
  const ctx = lienzo.getContext('2d');

  let c = null;
  let p = null;
  let disposicion = { ancho: ANCHO_VESTIBULO, salas: [], marcos: [] };
  let visitantes = [];
  let particulas = [];
  let quejas = []; // iconos de las quejas actuales, de la peor a la menos mala
  let animoPositivo = 0.5; // probabilidad de que un visitante esté contento
  let evento = null; // evento o préstamo en curso
  let hayPropuesta = false; // el dinamizador espera en el vestíbulo
  let momento = { abierto: true, luz: 'dia', publico: { adultos: 1 } }; // hora real: horario, luz y público
  let ultimoMomento = -Infinity;
  const vigilante = { x: 30, mira: 1, paso: 0 };
  const miniaturas = new Map(); // clave → canvas pixelado (o null mientras carga)
  let activo = false;
  let ultimoFrame = 0;
  let reloj = 0;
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

  // ── Tamaño y disposición ────────────────────────────────────────

  /** Escala entera para que la escena ocupe algo más de un tercio de la pantalla. */
  function escala() {
    return Math.max(3, Math.min(6, Math.round((window.innerHeight * 0.36) / ALTO)));
  }

  function calcularDisposicion() {
    const salas = [];
    const marcos = [];
    let x = ANCHO_VESTIBULO;
    for (const sala of p.salas) {
      const ids = J.obrasEnSala(p, sala.id);
      posicionesHuecos(sala.huecos).forEach((pos, i) => {
        marcos.push({ ...pos, x: x + pos.x, sala: sala.id, id: ids[i] ?? null });
      });
      salas.push({ id: sala.id, x, color: J.colorDeSala(c, p, sala.id) });
      x += ANCHO_SALA;
    }
    const prestada = J.obraPrestada(p);
    if (prestada) marcos.push({ ...PRESTAMO, sala: null, id: prestada, prestada: true });
    disposicion = { ancho: x, salas, marcos };
    const e = escala();
    lienzo.width = x;
    lienzo.height = ALTO;
    lienzo.style.width = `${x * e}px`;
    lienzo.style.height = `${ALTO * e}px`;
    const nombres = p.salas.map((s) => c.salas.get(s.id).nombre).join(', ');
    lienzo.setAttribute('aria-label', `Vista del museo${momento.abierto ? '' : ' (cerrado)'}: vestíbulo${nombres ? `, ${nombres}` : ''}`);
  }

  /** Lee la hora real: si está abierto, qué luz entra por las ventanas y qué público viene. */
  function leerMomento() {
    const ahora = Date.now();
    const abierto = H.abierto(c, p, ahora);
    if (abierto !== momento.abierto) pendienteDibujo = true;
    const fechas = K.tipoDeDia(c, ahora).fechas;
    momento = {
      abierto,
      luz: H.luz(ahora),
      publico: H.publico(c, ahora),
      inauguracion: H.enInauguracion(p, ahora),
      navidad: fechas.includes('navidad'),
      fiesta: fechas.includes('dia-museos'),
    };
    ultimoMomento = reloj;
  }

  /** Qué opinan ahora los visitantes: decide sus bocadillos. */
  function calcularAnimo() {
    animoPositivo = Math.max(0.15, Math.min(0.9, (J.valoracion(c, p) - 1) / 4));
    quejas = sugerencias(c, p).map((s) => {
      const icono = ICONO_QUEJA[s.factor];
      return typeof icono === 'string' ? icono : icono?.[s.servicio] ?? 'duda';
    });
    evento = p.programacion?.actual ?? null;
    hayPropuesta = Boolean(p.programacion?.propuesta);
  }

  // ── Visitantes ──────────────────────────────────────────────────

  /** Cuánta gente se ve a la vez: pocas personas en un museo pequeño, más (sin agobiar) en uno grande y en hora punta. */
  function cuantosVisitantes() {
    const porHora = J.visitantesAhora(c, p, Date.now());
    if (porHora <= 0) return 0;
    return Math.max(1, Math.min(30, Math.round(1 + 3 * Math.log10(1 + porHora / 4))));
  }

  function persona({ x, y, nino = false, lider = null, ropa = elegir(ROPA) }) {
    return {
      x,
      y,
      destino: null,
      obra: null,
      espera: azar(0, 2),
      velocidad: azar(7, 13),
      piel: elegir(PIELES),
      ropa,
      pantalon: elegir(['#2c3e50', '#3d3d3d', '#5d4037', '#1e3799', '#7f8c8d']),
      pelo: elegir(PELO),
      nino,
      lider,
      dx: lider ? azar(-9, 9) : 0,
      dy: lider ? azar(-4, 4) : 0,
      paso: 0,
      mira: 1,
      salir: false,
      bocadillo: null,
    };
  }

  /** Tipo de público al azar según la hora: escolares, familias, turistas o adultos. */
  function elegirPublico() {
    let tirada = Math.random();
    for (const [tipo, peso] of Object.entries(momento.publico)) {
      tirada -= peso;
      if (tirada <= 0) return tipo;
    }
    return 'adultos';
  }

  /**
   * Llega una persona o un grupo: los escolares vienen con su profesora y gorras iguales, las
   * familias con sus hijos y los turistas con mochila y sombrero. Los del grupo siguen a quien lo guía.
   */
  function nuevoGrupo(enLaPuerta = true) {
    if (enLaPuerta) soltarMoneda();
    const x = enLaPuerta ? 6 : azar(8, disposicion.ancho - 8);
    const y = azar(SUELO + 4, ALTO - 3);
    const tipo = elegirPublico();
    const guia = persona({ x, y });
    const grupo = [guia];
    const sigue = (extra) => grupo.push(persona({ x: x - azar(1, 6), y, lider: guia, ...extra }));
    if (tipo === 'escolares') {
      guia.acreditacion = true;
      guia.velocidad = 7;
      const gorra = elegir(UNIFORMES);
      // Un grupo no llena por sí solo un museo pequeño
      const n = Math.min(4 + Math.floor(Math.random() * 3), Math.max(2, cuantosVisitantes() - 1));
      for (let i = 0; i < n; i++) sigue({ nino: true });
      for (const nino of grupo.slice(1)) nino.gorra = gorra;
    } else if (tipo === 'familias') {
      sigue({});
      for (let i = 0, n = 1 + Math.floor(Math.random() * 2); i < n; i++) sigue({ nino: true });
    } else if (tipo === 'turistas') {
      guia.mochila = true;
      guia.sombrero = Math.random() < 0.5 ? '#e8d9a8' : null;
      if (Math.random() < 0.4) {
        sigue({});
        grupo[1].mochila = true;
      }
    }
    return grupo;
  }

  function elegirDestino(v) {
    const ocupados = disposicion.marcos.filter((m) => m.id);
    // Se van si sobra gente aun sin ellos (por ejemplo, al cerrar) y, a veces, porque ya han visto bastante.
    const grupo = visitantes.filter((o) => o === v || o.lider === v).length;
    if (!ocupados.length || visitantes.length - grupo >= cuantosVisitantes() || Math.random() < 0.12) {
      v.destino = 4;
      v.salir = true;
      return;
    }
    const m = elegir(ocupados);
    v.destino = m.x + m.w / 2 + azar(-3, 3);
    v.obra = m.id;
  }

  /** Al pararse ante una obra, a veces dice lo que piensa. */
  function opinar(v) {
    if (Math.random() > 0.6) return;
    let icono;
    if (evento && Math.random() < 0.4) {
      // Lo que piensan del evento delata si está cuajando, antes incluso de que se sepa la acogida.
      icono = Math.random() < (evento.acogida + 1) / 2 ? 'nota' : 'enfado';
    } else if (Math.random() < animoPositivo || !quejas.length) {
      const rareza = c.obras.get(v.obra)?.rareza;
      icono = rareza === 'epica' || rareza === 'legendaria' ? 'asombro' : 'corazon';
    } else {
      icono = elegir(quejas.slice(0, 2));
    }
    v.bocadillo = { icono, vida: 2.5 };
  }

  function moverVisitantes(dt) {
    const objetivo = cuantosVisitantes();
    if (visitantes.length < objetivo && Math.random() < dt * 1.5) visitantes.push(...nuevoGrupo());
    // Primero quien va por libre o guía un grupo…
    visitantes = visitantes.filter((v) => {
      if (v.bocadillo && (v.bocadillo.vida -= dt) <= 0) v.bocadillo = null;
      if (v.lider) return true;
      if (v.espera > 0) {
        v.espera -= dt;
        return true;
      }
      if (v.destino === null) elegirDestino(v);
      const dx = v.destino - v.x;
      if (Math.abs(dx) < 1) {
        if (v.salir) return false;
        opinar(v);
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
    // …y luego los del grupo, que van detrás (y se marchan con él).
    const presentes = new Set(visitantes);
    visitantes = visitantes.filter((v) => {
      if (!v.lider) return true;
      if (!presentes.has(v.lider)) return false;
      const dx = v.lider.x + v.dx - v.x;
      const dy = Math.max(SUELO + 3, Math.min(ALTO - 2, v.lider.y + v.dy)) - v.y;
      if (Math.abs(dx) > 0.8) {
        v.mira = Math.sign(dx);
        v.x += v.mira * Math.min(Math.abs(dx), v.lider.velocidad * 1.3 * dt);
        v.paso += dt * 8;
      } else {
        v.paso = 0;
        if (v.lider.espera > 0 && !v.bocadillo && Math.random() < dt * 0.15) {
          v.obra = v.lider.obra;
          opinar(v);
        }
      }
      v.y += Math.sign(dy) * Math.min(Math.abs(dy), 4 * dt);
      return true;
    });
  }

  /** El vigilante recorre el museo de punta a punta mientras está cerrado. */
  function moverVigilante(dt) {
    if (momento.abierto) return;
    vigilante.x += vigilante.mira * 6 * dt;
    vigilante.paso += dt * 5;
    if (vigilante.x > disposicion.ancho - 6) vigilante.mira = -1;
    if (vigilante.x < 6) vigilante.mira = 1;
  }

  // ── Partículas: monedas y destellos ──────────────────────────────

  function soltarMoneda() {
    if (particulas.length > 60) return;
    particulas.push({ tipo: 'moneda', x: azar(33, 43), y: 36, vy: -10, vida: 1.2, total: 1.2 });
  }

  function destellos(x, y, w, h, n = 10) {
    for (let i = 0; i < n; i++) {
      particulas.push({ tipo: 'destello', x: azar(x - 2, x + w + 2), y: azar(y - 2, y + h + 2), vy: -3, vida: azar(0.5, 1.1), total: 1.1 });
    }
  }

  function moverParticulas(dt) {
    particulas = particulas.filter((q) => {
      q.vida -= dt;
      q.y += q.vy * dt;
      return q.vida > 0;
    });
  }

  // ── Dibujo ──────────────────────────────────────────────────────

  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function icono(nombre, x, y) {
    const { color, filas } = ICONOS[nombre];
    filas.forEach((fila, j) => {
      for (let i = 0; i < fila.length; i++) if (fila[i] === '1') rect(x + i, y + j, 1, 1, color);
    });
  }

  function dibujarVestibulo() {
    rect(0, 0, ANCHO_VESTIBULO, SUELO, '#e9dcc3');
    rect(0, 0, ANCHO_VESTIBULO, 7, '#5b4636');
    rect(0, 7, ANCHO_VESTIBULO, 2, '#c8b28e');
    // Puerta de entrada con arco
    rect(4, 22, 14, SUELO - 22, '#3b2a20');
    rect(6, 19, 10, 3, '#3b2a20');
    rect(8, 17, 6, 2, '#3b2a20');
    rect(6, 24, 10, SUELO - 24, CIELO[momento.luz]);
    rect(10, 24, 1, SUELO - 24, '#3b2a20');
    // Buzón de sugerencias: la bandera roja parpadea si hay quejas sin leer
    rect(BUZON.x, BUZON.y, BUZON.w, BUZON.h - 2, '#2c4a6b');
    rect(BUZON.x + 1, BUZON.y + 2, BUZON.w - 2, 1, '#10202f');
    rect(BUZON.x + 2, BUZON.y + BUZON.h - 2, 2, 2, '#5b4636');
    if (p?.opiniones?.sinLeer > 0 && Math.floor(reloj * 2) % 2 === 0) {
      rect(BUZON.x + BUZON.w, BUZON.y - 3, 1, 5, '#3d3d3d');
      rect(BUZON.x + BUZON.w + 1, BUZON.y - 3, 2, 2, '#e0245e');
    }
    // Taquilla, con su taquillera solo en horario de apertura
    rect(TAQUILLA.x, 40, TAQUILLA.w, 12, '#7a2a35');
    rect(TAQUILLA.x, 39, TAQUILLA.w, 2, '#a8453f');
    if (momento.abierto) {
      rect(36, 33, 4, 3, '#f1c9a5');
      rect(36, 32, 4, 1, '#2d1b12');
      rect(35, 36, 6, 4, '#2c4a6b');
    }
    // Cartel (si hay una obra prestada, se cuelga aquí en su lugar)
    if (J.obraPrestada(p ?? {})) return;
    rect(28, 13, 20, 9, '#6b1d2a');
    rect(29, 14, 18, 7, '#f0c96a');
    rect(31, 16, 14, 1, '#6b1d2a');
    rect(31, 18, 10, 1, '#6b1d2a');
  }

  /** Un trozo de cielo: azul de día, anaranjado al amanecer y al atardecer, y con estrellas de noche. */
  function cielo(x, y, w, h) {
    rect(x, y, w, h, CIELO[momento.luz]);
    if (momento.luz !== 'noche') return;
    for (let i = x + 1; i < x + w - 1; i += 3) {
      const semilla = (i * 7919) % 13;
      if (semilla < 3 && Math.floor(reloj * 0.5 + semilla) % 4) rect(i, y + (semilla % h), 1, 1, '#f5f6fa');
    }
  }

  /** Óculo sobre la puerta y lucernarios en el techo de cada sala. */
  function dibujarVentanas() {
    rect(8, 10, 6, 6, '#3b2a20');
    cielo(9, 11, 4, 4);
    for (const { x } of disposicion.salas) {
      const ancho = 28;
      const x0 = x + (ANCHO_SALA - ancho) / 2;
      cielo(x0, 1, ancho, 5);
      for (let i = 0; i <= ancho; i += 7) rect(x0 + i, 1, 1, 5, '#2a1f1a');
    }
  }

  /** Luces apagadas: todo en penumbra salvo lo que entra por las ventanas. */
  function dibujarOscuridad() {
    ctx.fillStyle = `rgba(8,12,30,${OSCURIDAD[momento.luz]})`;
    ctx.fillRect(0, 0, disposicion.ancho, ALTO);
    rect(6, 24, 10, SUELO - 24, CIELO[momento.luz]);
    rect(10, 24, 1, SUELO - 24, '#3b2a20');
    dibujarVentanas();
  }

  /** El vigilante, de uniforme azul y gorra, con la linterna encendida. */
  function dibujarVigilante() {
    const x = Math.round(vigilante.x);
    const y = ALTO - 8;
    const m = vigilante.mira;
    ctx.fillStyle = 'rgba(255,236,170,0.22)';
    ctx.beginPath();
    ctx.moveTo(x + 2 * m, y - 5);
    ctx.lineTo(x + 26 * m, y - 14);
    ctx.lineTo(x + 26 * m, y + 3);
    ctx.closePath();
    ctx.fill();
    const zancada = Math.floor(vigilante.paso) % 2;
    rect(x - 2, y - 10, 5, 1, '#111111');
    rect(x - 1, y - 9, 3, 1, '#111111');
    rect(x - 1, y - 8, 3, 2, '#e0ac85');
    rect(x - 2, y - 6, 5, 4, '#1e2a4a');
    rect(x, y - 5, 1, 1, '#f0c96a'); // placa
    rect(x + 2 * m, y - 5, 1, 1, '#fff6c8'); // linterna
    rect(x - 1, y - 2, 1, 2 - zancada, '#14182a');
    rect(x + 1, y - 2, 1, 1 + zancada, '#14182a');
    rect(x - 2, y, 5, 1, 'rgba(0,0,0,0.18)');
  }

  /** Guirnalda de banderines bajo la moldura mientras dura un evento (roja, verde y dorada en Navidad). */
  function dibujarBanderines(colores = BANDERINES) {
    for (let x = 1, i = 0; x < disposicion.ancho - 2; x += 4, i++) {
      const color = colores[i % colores.length];
      rect(x, 9, 3, 1, color);
      rect(x + 1, 10, 1, 1, color);
    }
    rect(0, 8, disposicion.ancho, 1, '#5b4636');
  }

  /** El dinamizador: chaleco naranja, carpeta y una bombilla encima cuando trae una idea. */
  function dibujarDinamizador() {
    const x = DINAMIZADOR.x + 3;
    const y = DINAMIZADOR.y + 10;
    rect(x - 1, y - 10, 3, 1, '#2d1b12');
    rect(x - 1, y - 9, 3, 2, '#e0ac85');
    rect(x - 2, y - 7, 5, 5, '#e67e22');
    rect(x, y - 7, 1, 5, '#f5f6fa');
    rect(x + 2, y - 6, 2, 3, '#f5f6fa'); // carpeta
    rect(x - 1, y - 2, 1, 2, '#2c3e50');
    rect(x + 1, y - 2, 1, 2, '#2c3e50');
    rect(x - 2, y, 5, 1, 'rgba(0,0,0,0.18)');
    if (Math.floor(reloj * 2) % 2 === 0) {
      const bx = x - 3;
      const by = y - 19;
      rect(bx, by + 1, 7, 5, '#ffffff');
      rect(bx + 1, by, 5, 7, '#ffffff');
      rect(bx + 2, by + 7, 2, 1, '#ffffff');
      icono('idea', bx + 1, by + 1);
    }
  }

  // ── Trabajos y adornos ──────────────────────────────────────────

  /** Árbol de Navidad con luces que parpadean y estrella dorada. */
  function dibujarArbol() {
    const { x, base } = ARBOL;
    rect(x - 1, base - 1, 2, 2, '#5d4037');
    const filas = [7, 7, 5, 5, 3, 3, 1];
    filas.forEach((w, i) => rect(x - Math.floor(w / 2), base - 2 - i * 1.5, w, 2, i % 2 ? '#1e7a3c' : '#27ae60'));
    const luces = ['#e0245e', '#f0c96a', '#2e86de'];
    for (let i = 0; i < 5; i++) {
      if ((Math.floor(reloj * 2) + i) % 3) rect(x - 2 + ((i * 3) % 5), base - 3 - i * 2, 1, 1, luces[i % luces.length]);
    }
    rect(x, base - 13, 1, 1, '#f0c96a');
    rect(x - 1, base - 12, 3, 1, '#f0c96a');
  }

  /** Dónde trabaja cada encargo: junto a la obra, en el borde de la pintura o al fondo de la sala. */
  function puestosDeTrabajo() {
    const puestos = [];
    for (const tr of p.trabajos ?? []) {
      if (tr.obra) {
        const m = disposicion.marcos.find((k) => k.id === tr.obra && !k.prestada);
        if (m) puestos.push({ tr, x: m.x + m.w / 2, marco: m });
        continue;
      }
      const sala = disposicion.salas.find((k) => k.id === tr.sala);
      if (!sala) continue;
      if (tr.tipo === 'pintar') puestos.push({ tr, x: sala.x + 3 + (ANCHO_SALA - 6) * avance(tr), sala });
      else puestos.push({ tr, x: sala.x + ANCHO_SALA - 12, sala });
    }
    return puestos;
  }

  const avance = (tr) => Math.max(0, Math.min(1, 1 - tr.horas / tr.total));

  /** La pintura nueva cubre la pared de izquierda a derecha según avanza el trabajo. */
  function dibujarPinturaNueva() {
    for (const tr of p.trabajos ?? []) {
      if (tr.tipo !== 'pintar') continue;
      const sala = disposicion.salas.find((k) => k.id === tr.sala);
      const ancho = Math.round((ANCHO_SALA - 3) * avance(tr));
      if (!sala || ancho <= 0) continue;
      const color = tr.color ?? c.salas.get(tr.sala).color;
      rect(sala.x + 3, 9, ancho, SUELO - 12, color);
      for (let i = 6; i < ancho; i += 6) rect(sala.x + 3 + i, 10, 1, SUELO - 13, tono(color, -0.06));
    }
  }

  /** Escaleras y andamios: se quedan montados mientras el trabajo no termina. */
  function dibujarAndamiaje() {
    for (const { tr, x, marco, sala } of puestosDeTrabajo()) {
      if (marco) {
        // Escalera apoyada junto a la obra que se descuelga o se traslada
        const x0 = Math.round(marco.x + marco.w + 1);
        const arriba = marco.y + 2;
        rect(x0, arriba, 1, ALTO - 6 - arriba, '#b08a5a');
        rect(x0 + 3, arriba, 1, ALTO - 6 - arriba, '#b08a5a');
        for (let y = arriba + 2; y < ALTO - 6; y += 3) rect(x0, y, 4, 1, '#b08a5a');
      } else if (tr.tipo === 'ampliar') {
        // Andamio al fondo de la sala, con su plancha
        const x0 = Math.round(x - 4);
        for (const dx of [0, 9]) rect(x0 + dx, 12, 1, ALTO - 18, '#9aa4ad');
        for (const y of [20, 34, 48]) rect(x0 - 1, y, 12, 1, '#7b8790');
        rect(x0 - 1, 33, 12, 2, '#c59b62');
      } else if (tr.tipo === 'pintar' && sala) {
        rect(Math.round(x) + 3, ALTO - 9, 3, 3, '#ecf0f1'); // bote de pintura
        rect(Math.round(x) + 3, ALTO - 9, 3, 1, tr.color ?? c.salas.get(tr.sala).color);
      }
    }
  }

  /** Un operario de casco amarillo y mono naranja, trabajando (los brazos se mueven). */
  function dibujarOperario(x0, tipo, fase) {
    const x = Math.round(x0);
    const y = ALTO - 8;
    const golpe = Math.floor(reloj * 3 + fase) % 2;
    rect(x - 2, y - 10, 5, 1, '#f1c40f');
    rect(x - 1, y - 11, 3, 1, '#f1c40f');
    rect(x - 1, y - 9, 3, 2, '#e0ac85');
    rect(x - 2, y - 7, 5, 5, '#e67e22');
    rect(x - 2, y - 5, 5, 1, '#f5f6fa'); // banda reflectante
    rect(x - 1, y - 2, 1, 2, '#34495e');
    rect(x + 1, y - 2, 1, 2, '#34495e');
    rect(x - 2, y, 5, 1, 'rgba(0,0,0,0.18)');
    if (tipo === 'pintar') {
      // Rodillo con alargador, de arriba abajo
      const alto = 18 + golpe * 4;
      rect(x + 3, y - 6 - alto, 1, alto, '#7f8c8d');
      rect(x + 2, y - 8 - alto, 4, 2, '#ecf0f1');
    } else if (tipo === 'ampliar') {
      rect(x + 3, y - 8 - golpe * 2, 1, 3, '#5d4037'); // martillo
      rect(x + 2, y - 9 - golpe * 2, 3, 1, '#7f8c8d');
    } else {
      rect(x + 3, y - 9 - golpe, 1, 4, '#e67e22'); // brazo hacia la obra
    }
  }

  /** Con el museo cerrado, cada encargo tiene su foco y su operario. */
  function dibujarOperarios() {
    puestosDeTrabajo().forEach(({ tr, x }, i) => {
      ctx.fillStyle = 'rgba(255,236,170,0.16)';
      ctx.fillRect(Math.round(x) - 13, 9, 26, ALTO - 9);
      dibujarOperario(x - 3, tr.tipo, i);
    });
  }

  /** De día, un cono en cada sala con trabajos pendientes. */
  function dibujarConos() {
    const salas = new Set((p.trabajos ?? []).flatMap((tr) => [tr.sala, tr.destino]).filter(Boolean));
    for (const s of disposicion.salas) {
      if (!salas.has(s.id)) continue;
      const x = s.x + ANCHO_SALA - 7;
      const y = SUELO + 6;
      rect(x + 1, y - 5, 1, 1, '#e67e22');
      rect(x, y - 4, 3, 1, '#f5f6fa');
      rect(x, y - 3, 3, 2, '#e67e22');
      rect(x - 1, y - 1, 5, 1, '#e67e22');
      rect(x - 1, y, 5, 1, 'rgba(0,0,0,0.2)');
    }
  }

  function dibujarSala(sala) {
    const { x, color } = sala;
    rect(x, 0, ANCHO_SALA, SUELO, color);
    for (let i = 0; i < ANCHO_SALA; i += 6) rect(x + i, 10, 1, SUELO - 10, tono(color, -0.06)); // textura
    rect(x, 0, ANCHO_SALA, 7, '#3a2c24'); // techo
    rect(x, 7, ANCHO_SALA, 2, tono(color, 0.35)); // moldura
    rect(x, SUELO - 3, ANCHO_SALA, 3, tono(color, -0.35)); // zócalo
    rect(x, 18, 3, SUELO - 18, tono(color, -0.55)); // paso entre salas
    rect(x + 1, 16, 1, 2, tono(color, -0.55));
  }

  function dibujarMarco(m) {
    const def = m.id ? c.obras.get(m.id) : null;
    if (momento.abierto) rect(m.x + m.w / 2 - 1, 7, 3, 1, '#fff3b0'); // foco
    if (!def) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.setLineDash([1, 1]);
      ctx.strokeRect(m.x + 0.5, m.y + 0.5, m.w - 1, m.h - 1);
      ctx.setLineDash([]);
      return;
    }
    if ((def.tipo ?? 'pintura') === 'pintura') {
      if (momento.abierto) {
        ctx.fillStyle = 'rgba(255,240,190,0.06)'; // halo de luz
        ctx.fillRect(m.x - 2, m.y - 3, m.w + 4, m.h + 6);
      }
      rect(m.x + 1, m.y + 1, m.w, m.h, 'rgba(0,0,0,0.35)'); // sombra
      rect(m.x, m.y, m.w, m.h, MARCO[def.rareza]);
      const img = miniatura(def, m.w - 2, m.h - 2);
      if (img) ctx.drawImage(img, m.x + 1, m.y + 1);
      else rect(m.x + 1, m.y + 1, m.w - 2, m.h - 2, '#cbbba0');
      if (def.rareza === 'legendaria' && Math.floor(reloj * 1.5) % 2 === 0) {
        rect(m.x - 1, m.y - 1, 1, 1, '#fff6c8');
        rect(m.x + m.w, m.y + m.h, 1, 1, '#fff6c8');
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
    rect(2, SUELO + 2, 20, ALTO - SUELO - 3, '#8e2b2b'); // alfombra de la entrada
    rect(3, SUELO + 3, 18, 1, '#c0504d');
  }

  function dibujarVisitante(v) {
    const x = Math.round(v.x);
    const y = Math.round(v.y);
    const zancada = Math.floor(v.paso) % 2;
    if (v.nino) {
      rect(x - 1, y - 6, 3, 1, v.gorra ?? v.pelo);
      if (v.gorra) rect(x + v.mira, y - 6, 2, 1, v.gorra); // visera
      rect(x - 1, y - 5, 3, 2, v.piel);
      rect(x - 1, y - 3, 3, 2, v.ropa);
      rect(x - 1 + zancada, y - 1, 1, 1, v.pantalon);
      rect(x + 1 - zancada, y - 1, 1, 1, v.pantalon);
      rect(x - 1, y, 3, 1, 'rgba(0,0,0,0.18)');
      return;
    }
    if (v.sombrero) {
      rect(x - 2, y - 9, 5, 1, v.sombrero);
      rect(x - 1, y - 10, 3, 1, v.sombrero);
    } else {
      rect(x - 1, y - 9, 3, 1, v.pelo);
    }
    rect(x - 1, y - 8, 3, 2, v.piel);
    rect(x - 2, y - 6, 5, 4, v.ropa);
    if (v.mochila) rect(x - 3 * v.mira, y - 6, 1, 3, '#6b4f2a');
    if (v.acreditacion) rect(x, y - 6, 1, 2, '#f0c96a');
    rect(x - 1, y - 2, 1, 2 - zancada, v.pantalon);
    rect(x + 1, y - 2, 1, 1 + zancada, v.pantalon);
    rect(x - 2, y, 5, 1, 'rgba(0,0,0,0.18)');
  }

  function dibujarBocadillo(v) {
    if (!v.bocadillo) return;
    const x = Math.round(v.x) - 3;
    const y = Math.round(v.y) - (v.nino ? 15 : 18);
    rect(x, y + 1, 7, 5, '#ffffff');
    rect(x + 1, y, 5, 7, '#ffffff');
    rect(x + 2, y + 7, 2, 1, '#ffffff'); // pico
    icono(v.bocadillo.icono, x + 1, y + 1);
  }

  function dibujarParticulas() {
    for (const q of particulas) {
      ctx.globalAlpha = Math.min(1, q.vida / (q.total * 0.5));
      if (q.tipo === 'moneda') {
        rect(q.x, q.y, 2, 2, '#e8c45a');
        rect(q.x, q.y, 1, 1, '#fff6c8');
      } else {
        const brillo = Math.floor(q.vida * 8) % 2 ? '#ffffff' : '#f0c96a';
        rect(q.x, q.y, 1, 1, brillo);
        rect(q.x - 1, q.y, 1, 1, brillo);
        rect(q.x + 1, q.y, 1, 1, brillo);
        rect(q.x, q.y - 1, 1, 1, brillo);
        rect(q.x, q.y + 1, 1, 1, brillo);
      }
    }
    ctx.globalAlpha = 1;
  }

  function dibujar() {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    dibujarVestibulo();
    disposicion.salas.forEach(dibujarSala);
    dibujarPinturaNueva();
    dibujarVentanas();
    if (momento.navidad && !evento) dibujarBanderines(GUIRNALDA);
    else if (evento || momento.inauguracion || momento.fiesta) dibujarBanderines(); // también la inauguración y el Día de los Museos
    disposicion.marcos.forEach(dibujarMarco);
    dibujarSuelo();
    if (momento.navidad) dibujarArbol();
    if (p.trabajos?.length) {
      if (momento.abierto) dibujarConos();
      else dibujarAndamiaje();
    }
    const ordenados = [...visitantes].sort((a, b) => a.y - b.y);
    ordenados.forEach(dibujarVisitante);
    if (hayPropuesta) dibujarDinamizador();
    if (!momento.abierto) {
      dibujarOscuridad();
      dibujarOperarios();
      dibujarVigilante();
    }
    ordenados.forEach(dibujarBocadillo);
    dibujarParticulas();
  }

  // ── Bucle y eventos ─────────────────────────────────────────────

  function bucle(ahora) {
    if (!activo) return;
    const dt = Math.min((ahora - ultimoFrame) / 1000, 0.5);
    if (dt >= 1 / FPS) {
      ultimoFrame = ahora;
      reloj += dt;
      if (reloj - ultimoMomento > 5) leerMomento();
      moverVisitantes(dt);
      moverVigilante(dt);
      moverParticulas(dt);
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
    if (hayPropuesta && dentro(DINAMIZADOR, x, y)) return alTocarDinamizador();
    if (dentro(BUZON, x, y)) return alTocarBuzon();
    const m = disposicion.marcos.find((k) => dentro(k, x, y));
    if (!m) return;
    if (m.id) alTocarObra(m.id);
    else alTocarHueco(m.sala);
  });

  const reducirMovimiento = matchMedia('(prefers-reduced-motion: reduce)');
  window.addEventListener('resize', () => {
    if (p) {
      calcularDisposicion();
      pendienteDibujo = true;
      if (!activo) dibujar();
    }
  });

  return {
    /** Vuelve a calcular salas, obras y opiniones tras cualquier cambio en la partida. */
    actualizar(contenido, partida) {
      const salaNueva = p && partida.salas.length > p.salas.length;
      c = contenido;
      p = partida;
      leerMomento();
      calcularDisposicion();
      calcularAnimo();
      if (!visitantes.length) {
        const n = cuantosVisitantes();
        while (visitantes.length < n) visitantes.push(...nuevoGrupo(false));
      }
      pendienteDibujo = true;
      if (salaNueva) contenedor.scrollTo({ left: contenedor.scrollWidth, behavior: 'smooth' });
      if (!activo) dibujar();
    },
    /** Anima solo mientras se ve (pestaña Museo y app en primer plano). */
    activar(si) {
      const quiere = si && !reducirMovimiento.matches;
      if (quiere === activo) return;
      activo = quiere;
      if (activo) {
        ultimoFrame = performance.now();
        requestAnimationFrame(bucle);
      } else if (c) {
        dibujar();
      }
    },
    /** Destellos sobre una obra (al comprarla, colgarla o mejorarla) o sobre una sala entera. */
    celebrar({ obra, sala }) {
      if (obra) {
        const m = disposicion.marcos.find((k) => k.id === obra);
        if (m) destellos(m.x, m.y, m.w, m.h);
      } else if (sala) {
        const s = disposicion.salas.find((k) => k.id === sala);
        if (s) destellos(s.x, 10, ANCHO_SALA, SUELO - 14, 30);
      }
      pendienteDibujo = true;
    },
  };
}
