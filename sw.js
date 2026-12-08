// Service worker: guarda la app en caché para que funcione sin conexión.
//
// En cada despliegue que cambie cualquier archivo de ARCHIVOS, sube VERSION.
// El navegador detecta que sw.js ha cambiado, instala la versión nueva y la app
// muestra el aviso «Hay una versión nueva del juego».

const VERSION = '0.1.0-dev.10';
const CACHE = `mimuseo-${VERSION}`;
// Las imágenes de las obras no cambian entre versiones: van en su propia caché, que no se borra.
const CACHE_IMAGENES = 'imagenes-mimuseo';
// Commons sirve las miniaturas desde thumb.wikimedia.org y los originales desde upload.wikimedia.org.
const ORIGENES_IMAGENES = ['https://upload.wikimedia.org', 'https://thumb.wikimedia.org'];

const ARCHIVOS = [
  './',
  'index.html',
  'manifest.json',
  'config.js',
  'css/estilos.css',
  'js/main.js',
  'js/estado.js',
  'js/numeros.js',
  'js/i18n.js',
  'js/juego.js',
  'js/opiniones.js',
  'js/dinamizador.js',
  'js/horario.js',
  'js/calendario.js',
  'js/trabajos.js',
  'js/tiempo.js',
  'js/exportar.js',
  'js/ui/interfaz.js',
  'js/ui/vistas.js',
  'js/ui/util.js',
  'js/ui/escena.js',
  'js/ui/iconos.js',
  'i18n/es.json',
  'data/obras.json',
  'data/salas.json',
  'data/equilibrio.json',
  'data/eventos.json',
  'icons/icono-192.png',
  'icons/icono-512.png',
  'icons/icono-maskable-192.png',
  'icons/icono-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE).then((cache) =>
      // cache: 'reload' evita que se cuele una copia vieja de la caché HTTP.
      cache.addAll(ARCHIVOS.map((url) => new Request(url, { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const claves = await caches.keys();
      await Promise.all(
        claves.filter((c) => c.startsWith('mimuseo-') && c !== CACHE).map((c) => caches.delete(c)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (evento) => {
  const tipo = evento.data?.tipo;
  if (tipo === 'saltarEspera') self.skipWaiting();
  if (tipo === 'version') evento.source?.postMessage({ tipo: 'version', version: VERSION });
});

// Contenido (data/*.json): se sirve la copia guardada y se actualiza por detrás.
async function cacheYActualiza(peticion) {
  const cache = await caches.open(CACHE);
  const guardada = await cache.match(peticion);
  const deRed = fetch(peticion)
    .then((respuesta) => {
      if (respuesta.ok) cache.put(peticion, respuesta.clone());
      return respuesta;
    })
    .catch(() => guardada);
  return guardada ?? deRed;
}

// Imágenes de Commons: primero la caché; si no está, se descarga y se guarda.
async function imagen(peticion) {
  const cache = await caches.open(CACHE_IMAGENES);
  const guardada = await cache.match(peticion);
  if (guardada) return guardada;
  const respuesta = await fetch(peticion);
  if (respuesta.ok || respuesta.type === 'opaque') cache.put(peticion, respuesta.clone());
  return respuesta;
}

// App: primero la caché; si no está, la red.
async function primeroCache(peticion) {
  const guardada = await caches.match(peticion, { ignoreSearch: true });
  return guardada ?? fetch(peticion);
}

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (ORIGENES_IMAGENES.includes(url.origin)) {
    evento.respondWith(imagen(request));
    return;
  }
  if (url.origin !== self.location.origin) return; // Apps Script y demás: siempre a la red

  if (request.mode === 'navigate') {
    evento.respondWith(
      caches.match('index.html').then((guardada) => guardada ?? fetch(request)),
    );
    return;
  }

  if (url.pathname.includes('/data/')) {
    evento.respondWith(cacheYActualiza(request));
    return;
  }

  evento.respondWith(primeroCache(request));
});
