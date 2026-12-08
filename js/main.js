// Arranque de la app. En la fase 0 es un banco de pruebas: un contador que sube solo,
// se guarda en el dispositivo y se formatea con números grandes. El juego real llega en la fase 1.

import { CONFIG } from '../config.js';
import { Gran, formatear } from './numeros.js';
import { cargar, guardar, borrar, partidaNueva, ErrorPartida } from './estado.js';
import { cargarTextos, aplicarTextos, t } from './i18n.js';

const RITMO_PRUEBA = new Gran(1); // entradas por segundo, solo para la fase 0

const $ = (selector) => document.querySelector(selector);

let partida;
let bloqueada = false; // true si la partida es de una versión futura: no se sobrescribe
let ultimoFrame = performance.now();

function mostrarMensaje(texto) {
  const el = $('#mensaje');
  el.textContent = texto;
  el.hidden = !texto;
}

function iniciarPartida() {
  try {
    const cargada = cargar();
    if (!cargada) return partidaNueva();
    if (cargada.origen === 'respaldo') mostrarMensaje(t('guardado.respaldo'));
    return cargada.partida;
  } catch (error) {
    if (error instanceof ErrorPartida && error.codigo === 'version_futura') {
      bloqueada = true;
      mostrarMensaje(t('guardado.versionFutura'));
    } else {
      console.error(error);
    }
    return partidaNueva();
  }
}

function guardarAhora() {
  if (bloqueada) return;
  partida.ultimoTick = new Date().toISOString();
  try {
    guardar(partida);
    const hora = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    $('#guardado').textContent = t('guardado.hace', { hora });
  } catch (error) {
    console.error(error);
    mostrarMensaje(t('guardado.error'));
  }
}

function pintar() {
  $('#entradas').textContent = formatear(partida.entradas);
  $('#ritmo').textContent = t('marcador.ritmo', { valor: formatear(RITMO_PRUEBA, { decimales: 1 }) });
}

function bucle(ahora) {
  const segundos = Math.min((ahora - ultimoFrame) / 1000, 1); // si la pestaña se congela, no se acumula aquí
  ultimoFrame = ahora;
  partida.entradas = partida.entradas.mas(RITMO_PRUEBA.por(segundos));
  pintar();
  requestAnimationFrame(bucle);
}

function pintarRed() {
  const el = $('#estado-red');
  const conectado = navigator.onLine;
  el.textContent = t(conectado ? 'red.conectado' : 'red.desconectado');
  el.classList.toggle('desconectado', !conectado);
}

function prepararControles() {
  $('#btn-vender').addEventListener('click', () => {
    partida.entradas = partida.entradas.mas(1);
    pintar();
  });

  if (new URLSearchParams(location.search).has('depurar')) {
    $('#depuracion').hidden = false;
    $('[data-multiplicar]').addEventListener('click', (e) => {
      partida.entradas = Gran.max(partida.entradas, 1).por(Number(e.currentTarget.dataset.multiplicar));
      pintar();
    });
    $('[data-reiniciar]').addEventListener('click', () => {
      borrar();
      partida = partidaNueva();
      pintar();
    });
  }

  addEventListener('online', pintarRed);
  addEventListener('offline', pintarRed);
  // Al minimizar o cerrar en el móvil, visibilitychange es lo único fiable.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') guardarAhora();
  });
  addEventListener('pagehide', guardarAhora);
  setInterval(guardarAhora, CONFIG.guardadoLocalSegundos * 1000);
}

// ── Service worker y actualizaciones ──────────────────────────────────

function avisarActualizacion(trabajador) {
  const aviso = $('#aviso-actualizacion');
  aviso.hidden = false;
  aviso.querySelector('button').onclick = () => {
    guardarAhora();
    trabajador.postMessage({ tipo: 'saltarEspera' });
  };
}

async function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;

  // En la primera visita no hay controlador: tomar el control no es una actualización.
  const habiaControlador = Boolean(sw.controller);
  let recargando = false;
  sw.addEventListener('controllerchange', () => {
    if (!habiaControlador) {
      sw.controller?.postMessage({ tipo: 'version' });
      return;
    }
    if (recargando) return;
    recargando = true;
    location.reload();
  });

  sw.addEventListener('message', (evento) => {
    if (evento.data?.tipo === 'version') {
      $('#version').textContent = t('pie.version', { version: evento.data.version });
    }
  });

  const registro = await sw.register('sw.js');
  if (registro.waiting && sw.controller) avisarActualizacion(registro.waiting);
  registro.addEventListener('updatefound', () => {
    const nuevo = registro.installing;
    nuevo?.addEventListener('statechange', () => {
      if (nuevo.state === 'installed' && sw.controller) avisarActualizacion(nuevo);
    });
  });

  sw.controller?.postMessage({ tipo: 'version' });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registro.update().catch(() => {});
  });
}

async function arrancar() {
  await cargarTextos('es');
  aplicarTextos();

  partida = iniciarPartida();
  prepararControles();
  pintarRed();
  pintar();
  requestAnimationFrame(bucle);

  // Pide al navegador que no borre los datos por falta de espacio (importante en iOS).
  navigator.storage?.persist?.().catch(() => {});

  registrarServiceWorker().catch((error) => console.error('Service worker:', error));
}

arrancar();
