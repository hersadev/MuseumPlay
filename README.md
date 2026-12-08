# Mi Museo

Juego idle web (PWA) en el que diriges un museo durante meses, con sesiones cortas cada día. Funciona sin conexión y se instala en el móvil. El plan completo está en [ROADMAP.md](ROADMAP.md).

## Probarlo en local

No hay build: los archivos se sirven tal cual.

```sh
npm run servir      # http://localhost:8080
npm test            # tests de números grandes y guardado
```

Añade `?depurar` a la URL para ver los botones de prueba (multiplicar entradas, reiniciar la partida).

## Publicar una versión

1. Si has cambiado cualquier archivo de la app, sube `VERSION` en `sw.js` y añade los archivos nuevos a `ARCHIVOS`.
2. Fusiona en `main`. GitHub Pages publica la rama sola.
3. Quien tenga la app abierta verá el aviso «Hay una versión nueva del juego».

## Cambiar el formato de la partida

Sigue los pasos del comentario al principio de `js/estado.js`: subir `VERSION_GUARDADO` y añadir una migración. Las migraciones antiguas no se borran nunca.

## Iconos

`npm run iconos` regenera los PNG de `icons/` a partir de `herramientas/generar-iconos.js`.
