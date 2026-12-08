// Arranque: carga textos y contenido, recupera la partida y monta la interfaz.

import { CONFIG } from '../config.js';
import { cargar, guardar, partidaNueva, ErrorPartida } from './estado.js';
import { crearContenido } from './juego.js';
import { cargarTextos, aplicarTextos, t } from './i18n.js';
import { crearInterfaz } from './ui/interfaz.js';
import { $, mostrarFlotante } from './ui/util.js';

let partida;
let bloqueada = false; // la partida guardada es de una versión futura: no se sobrescribe
let interfaz;
let version = ''; // la dice el service worker, quizá antes de que exista la interfaz

async function cargarJson(ruta) {
  const respuesta = await fetch(ruta);
  if (!respuesta.ok) throw new Error(`${ruta}: ${respuesta.status}`);
  return respuesta.json();
}

async function cargarContenido() {
  const [obras, salas, equilibrio, eventos] = await Promise.all([
    cargarJson('data/obras.json'),
    cargarJson('data/salas.json'),
    cargarJson('data/equilibrio.json'),
    cargarJson('data/eventos.json'),
  ]);
  return crearContenido({ obras, salas, equilibrio, eventos });
}

function mostrarError(texto) {
  mostrarFlotante($('#mensaje'), texto);
}

function recuperarPartida(nueva) {
  try {
    const cargada = cargar();
    if (!cargada) return nueva();
    if (cargada.origen === 'respaldo') setTimeout(() => interfaz?.avisar(t('guardado.respaldo')), 500);
    return cargada.partida;
  } catch (error) {
    if (error instanceof ErrorPartida && error.codigo === 'version_futura') {
      bloqueada = true;
      mostrarError(t('guardado.versionFutura'));
    } else {
      console.error(error);
    }
    return nueva();
  }
}

function guardarAhora() {
  if (bloqueada || !partida) return;
  try {
    guardar(partida);
  } catch (error) {
    console.error(error);
    interfaz?.avisar(t('guardado.error'));
  }
}

function pintarRed() {
  const el = $('#estado-red');
  el.hidden = navigator.onLine;
  el.textContent = t('red.desconectado');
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
    if (evento.data?.tipo !== 'version') return;
    version = evento.data.version;
    interfaz?.ponerVersion(version);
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
  // Lo primero: si el arranque falla, el aviso de versión nueva tiene que poder salir igual.
  registrarServiceWorker().catch((error) => console.error('Service worker:', error));
  await cargarTextos('es');
  aplicarTextos();
  const contenido = await cargarContenido();
  const nueva = () => partidaNueva(new Date(), { entradasIniciales: contenido.eq.entradasIniciales, horario: contenido.eq.horario.porDefecto });

  partida = recuperarPartida(nueva);
  interfaz = crearInterfaz({
    contenido,
    partida: () => partida,
    reemplazar: (p) => {
      partida = p;
      bloqueada = false;
    },
    guardar: guardarAhora,
    nueva,
  });
  interfaz.iniciar();
  if (version) interfaz.ponerVersion(version);

  addEventListener('online', pintarRed);
  addEventListener('offline', pintarRed);
  pintarRed();
  // Al minimizar o cerrar en el móvil, visibilitychange es lo único fiable.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') guardarAhora();
  });
  addEventListener('pagehide', guardarAhora);
  setInterval(guardarAhora, CONFIG.guardadoLocalSegundos * 1000);

  // Pide al navegador que no borre los datos por falta de espacio (importante en iOS).
  navigator.storage?.persist?.().catch(() => {});
}

arrancar().catch((error) => {
  console.error(error);
  mostrarError(`No se ha podido arrancar el juego: ${error.message}`);
});
