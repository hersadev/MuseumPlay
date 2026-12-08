# Mi Museo

Juego idle web (PWA) en el que diriges un museo durante meses, con sesiones cortas cada día. Funciona sin conexión y se instala en el móvil. El plan completo está en [ROADMAP.md](ROADMAP.md).

## Probarlo en local

No hay build: los archivos se sirven tal cual.

```sh
npm run servir      # http://localhost:8080
npm test            # tests de números grandes y guardado
```

## Contenido y equilibrio

- **Obras:** se añaden en `data/obras.json` (título, autor, año, sala, rareza, ficha…). Después, `npm run imagenes` busca cada obra nueva en Wikidata y rellena su imagen de Wikimedia Commons con la licencia y el autor de la foto. Revisa el informe: si eligió mal, pon a mano `"wikidata": "Q…"` en la obra y vuelve a ejecutarlo.
- **Eventos del dinamizador:** en `data/eventos.json`. Los que llevan `fecha` (una de las de `js/calendario.js`: `carnaval`, `san-valentin`, `semana-santa`, `dia-libro`, `dia-museos`, `verano`, `difuntos` o `navidad`) solo se proponen en ella, una vez al año; `antelacion` permite proponerlos unos días antes.
- **Equilibrio:** costes y efectos están en `data/equilibrio.json`. Tras tocarlos, `npm run simular` muestra día a día cómo progresaría alguien que juega 10 minutos al día (`npm run simular -- 60 5` para 60 días a 5 minutos).

## Publicar una versión

1. Si has cambiado cualquier archivo de la app, sube `VERSION` en `sw.js` y añade los archivos nuevos a `ARCHIVOS`.
2. Fusiona en `main`. GitHub Pages publica la rama sola.
3. Quien tenga la app abierta verá el aviso «Hay una versión nueva del juego».

## Cambiar el formato de la partida

Sigue los pasos del comentario al principio de `js/estado.js`: subir `VERSION_GUARDADO` y añadir una migración. Las migraciones antiguas no se borran nunca.

## Iconos

`npm run iconos` regenera los PNG de `icons/` a partir de `herramientas/generar-iconos.js`.
