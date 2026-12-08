# Mi Museo — Roadmap

Juego idle web (PWA) en el que diriges un museo que crece durante meses y años, con sesiones de 5 a 10 minutos al día. El juego empieza en España y se abre después a museos, obras y visitantes de todo el mundo. Cada jugador entra con un código que le das tú, y su partida se sincroniza en una Google Sheet, así que puede jugar desde cualquier dispositivo.

_Última actualización: 8 de diciembre de 2026_

---

## 1. Visión

- **Bucle diario:** entrar, cobrar lo acumulado mientras no jugabas, hacer el reto del día, comprar una mejora y salir.
- **Progreso a largo plazo:** tres capas de reinicio (Museo → Sedes → Fundación) y un catálogo de obras de dominio público que se amplía sin tocar el código.
- **De España al mundo:** primero salas, obras y sedes españolas. Después, sedes internacionales y visitantes de todos los países.
- **Acceso por invitación:** solo juega quien tenga un código generado por el administrador.
- **Sin servidor propio:** los archivos se sirven desde GitHub Pages y la base de datos es una Google Sheet con Apps Script.

---

## 2. Arquitectura

```mermaid
flowchart LR
    GP[GitHub Pages<br/>HTML, JS y JSON de contenido] -->|descarga y guarda en caché| M[Móvil / PC<br/>PWA instalada<br/>Guarda primero en localStorage]
    M <-->|POST text/plain<br/>partida comprimida| AS[Apps Script<br/>login · load · save]
    O[Otro dispositivo<br/>código + PIN] <--> AS
    AS <--> GS[(Google Sheet<br/>Jugadores · Registro)]
    ADM[Administrador<br/>menú en la hoja] -->|genera códigos| GS
```

El juego funciona entero en el dispositivo y solo usa la red para sincronizar. Apps Script hace de API entre la PWA y la hoja.

### Piezas técnicas

- **Front-end:** HTML, CSS y JavaScript sin framework ni build.
- **Contenido:** archivos JSON en `data/` (obras, salas, sedes, países, eventos), que se amplían sin tocar la lógica.
- **PWA:** `manifest.json` e iconos para instalarla, y un service worker que guarda la app en caché para usarla sin conexión.
- **API:** Apps Script vinculado a la hoja, publicado como aplicación web que se ejecuta con tu cuenta y acepta peticiones de cualquiera con la URL. La URL va en `config.js`.
- **Compresión:** LZ-String antes de enviar la partida.
- **Números grandes:** se guardan como mantisa y exponente y se muestran en formato "1,2 Mill.", "3,4 Bill.", etc.
- **Idioma:** interfaz en español, con los textos en un archivo aparte (`i18n/es.json`) para poder traducirla más adelante.

---

## 3. Acceso de jugadores (códigos por invitación)

Los jugadores no pueden crearse una cuenta: solo entran con un código que generas tú.

### Cómo das de alta a un jugador

1. Abres la Google Sheet → menú **Mi Museo → Generar código** (lo crea el propio Apps Script con `onOpen`).
2. Escribes un alias (por ejemplo, "Lucía"). Se crea una fila con un código como `MUSEO-7K2P-QX9D`, `activo = sí` y el PIN vacío.
3. Le pasas el código a esa persona.

### Primer acceso del jugador

1. Abre la app e introduce el código (`login`).
2. Si el código existe, está activo y no tiene PIN, la app le pide que elija uno de 4 a 6 cifras. Se guarda solo el hash.
3. A partir de ahí, en cualquier dispositivo entra con código y PIN.

### Gestión

- **Revocar acceso:** poner `activo = no`.
- **PIN olvidado:** vaciar `pin_hash`; el jugador elige uno nuevo en su siguiente entrada.
- **Ver actividad:** pestaña Registro.

### Sincronización

- La partida se autoguarda cada pocos minutos y al cerrar o minimizar la app (`save`), siempre enviando la `rev` que conoce el dispositivo.
- Si la `rev` de la hoja es mayor que la del dispositivo, la app muestra las dos partidas (fecha y progreso) y deja elegir cuál conservar.
- Sin conexión se sigue jugando; la sincronización se hace al volver la red.

---

## 4. De España al mundo

### Contenido por etapas

| Etapa | Sedes | Obras | Visitantes |
| --- | --- | --- | --- |
| España (v0.1–v0.5) | Ciudades españolas, por ejemplo Madrid, Barcelona, Bilbao, Valencia, Sevilla y Murcia | Arte español y obras de colecciones de museos españoles, solo de dominio público | Sobre todo nacionales, con algunos turistas europeos |
| Europa (v0.6) | París, Florencia, Ámsterdam, Londres, Viena… | Grandes colecciones europeas | Europa y América |
| Mundo (v1.0+) | Ciudad de México, Nueva York, El Cairo, Tokio, Pekín… | Arte de todos los continentes y arqueología | Visitantes de todos los países |

### Visitantes de todo el mundo (mecánica)

- Cada visitante tiene un **país de origen**. La mezcla depende del prestigio del museo y de la sede actual.
- **Audioguías por idioma:** cada idioma que añades atrae más visitantes de los países que lo hablan.
- **Colección de países:** un logro por cada país del que has recibido visitantes, con un mapa que se va coloreando.
- **Temporadas turísticas:** más visitantes extranjeros en verano y en Semana Santa, ligado al calendario real.

### Reglas para el catálogo

- Solo obras de **dominio público**. En España, como norma general, son las de autores fallecidos hace más de 80 años, y para los fallecidos desde diciembre de 1987, más de 70 años. Ante la duda, se deja fuera.
- Las imágenes deben venir de fuentes con licencia abierta (por ejemplo, Wikimedia Commons), y cada obra guarda la fuente y la licencia de su imagen.
- El museo real de cada obra se cita como referencia, sin usar logotipos ni marcas de los museos.

---

## 5. Fases

Cada fase se da por cerrada cuando cumple su condición para avanzar.

| Fase | Versión | Contenido | Pasa a la siguiente si… |
| --- | --- | --- | --- |
| 0 · Base técnica | — | Repo, PWA instalable, GitHub Pages, guardado local versionado, números grandes | Se instala en el móvil y abre sin conexión |
| 1 · Núcleo jugable (España) | v0.1 | Visitantes y entradas, progreso offline con tope de 8 h, 5 salas, 60–80 obras españolas, mejoras básicas | Una semana jugando a diario sin perder la partida |
| 2 · Jugadores y sincronización | v0.2 | Códigos por invitación, menú de administrador, PIN, Apps Script, autoguardado, conflictos | La misma partida funciona en dos dispositivos y con al menos 3 jugadores invitados |
| 3 · Hábito diario | v0.3 | Reto diario, racha, restauraciones por horas, logros, diario del director | Un mes de racha con sesiones de 5–10 minutos |
| 4 · Sedes españolas | v0.5 | Reinicio en ciudades españolas con bonus permanente, exposiciones temporales generadas | Varias sedes completadas sin que se rompa el equilibrio |
| 5 · Apertura internacional | v0.6 | Sedes europeas, visitantes por país, audioguías por idioma, mapa de países | Catálogo europeo cargado y equilibrio estable |
| 6 · Fundación | v1.0 | Sedes en todo el mundo, préstamos entre museos, excavaciones, mecenas, eventos de temporada | La 1.0 es estable y las partidas antiguas migran bien |
| 7 · Contenido continuo | v1.x | Ampliar el catálogo en JSON, eventos anuales, ajustes de equilibrio, traducciones | — |

### Tareas de las primeras fases

**Fase 0 · Base técnica**

- [x] Crear el repo y la estructura de carpetas (ver sección 7)
- [x] `manifest.json`, iconos (192 y 512 px) y service worker
- [ ] Activar GitHub Pages y probar la instalación en Android y en iPhone
- [x] Guardado local con `version_guardado` y una función de migración
- [x] Librería de números grandes y formato "1,2 Mill."

**Fase 1 · Núcleo jugable (España)**

- [ ] Bucle de visitantes y cálculo del tiempo offline (tope de 8 h)
- [ ] 5 salas: Antigüedad e Hispania romana, Al-Ándalus y Medieval, Renacimiento, Siglo de Oro, Siglos XVIII–XIX (propuesta)
- [ ] Catálogo inicial de 60–80 obras de dominio público en `data/obras.json`
- [ ] Mejoras: guías, cafetería, tienda, audioguías
- [ ] Exportar e importar la partida como texto, como respaldo

**Fase 2 · Jugadores y sincronización**

- [ ] Crear la Google Sheet con las pestañas Jugadores y Registro
- [ ] Apps Script: `login`, `setPin`, `load`, `save`, con `LockService`
- [ ] Menú de administrador en la hoja: generar código, desactivar y reiniciar PIN
- [ ] Publicar el script como aplicación web y poner la URL en `config.js`
- [ ] Pantalla de código y PIN, autoguardado y aviso de conflicto

---

## 6. Modelo de datos

### Google Sheet · pestaña Jugadores

| Columna | Tipo | Uso |
| --- | --- | --- |
| codigo | Texto, único | Identificador, por ejemplo `MUSEO-7K2P-QX9D` |
| alias | Texto | Nombre con el que identificas al jugador |
| activo | sí / no | Permite revocar el acceso |
| pin_hash | Texto | SHA-256 del PIN con sal; vacío hasta el primer acceso |
| creado | Fecha | Cuándo generaste el código |
| rev | Entero | Sube en cada guardado; sirve para detectar conflictos |
| actualizado | Fecha y hora | Último guardado (hora del servidor) |
| version_guardado | Entero | Versión del formato, para migrar partidas antiguas |
| dispositivo | Texto | Último dispositivo que guardó |
| datos | Texto | Partida en JSON comprimido con LZ-String |

### Google Sheet · pestaña Registro

| Columna | Uso |
| --- | --- |
| fecha | Cuándo ocurrió |
| codigo | Qué jugador |
| accion | login, setPin, load o save |
| resultado | ok, codigo_inactivo, pin_incorrecto o conflicto |

### Contenido · `data/obras.json` (una entrada)

```json
{
  "id": "las-meninas",
  "titulo": "Las Meninas",
  "autor": "Diego Velázquez",
  "anio": 1656,
  "pais": "ES",
  "museoReferencia": "Museo del Prado, Madrid",
  "sala": "siglo-de-oro",
  "rareza": "legendaria",
  "ficha": "Texto breve de 2–3 frases.",
  "imagen": { "url": "…", "fuente": "Wikimedia Commons", "licencia": "Dominio público" }
}
```

### Contenido · `data/sedes.json` (una entrada)

```json
{
  "id": "madrid",
  "nombre": "Madrid",
  "pais": "ES",
  "region": "espana",
  "orden": 1,
  "bonus": { "entradas": 1.1 },
  "visitantes": { "ES": 0.7, "FR": 0.08, "DE": 0.06, "GB": 0.06, "US": 0.05, "otros": 0.05 }
}
```

### Partida (campo `datos`, antes de comprimir)

```json
{
  "v": 1,
  "creada": "2026-12-08T15:00:00Z",
  "ultimoTick": "2026-12-08T15:40:00Z",
  "entradas": { "m": 1.25, "e": 6 },
  "salas": ["antiguedad", "medieval"],
  "obras": { "las-meninas": { "nivel": 2 } },
  "mejoras": { "guias": 3, "cafeteria": 1, "audioguias": ["es", "en"] },
  "restauraciones": [{ "obra": "la-maja-vestida", "fin": "2026-12-09T03:00:00Z" }],
  "visitantesPorPais": { "ES": 15230, "FR": 812 },
  "sedes": { "actual": "madrid", "completadas": [] },
  "fundacion": null,
  "racha": { "dias": 12, "ultimoDia": "2026-12-08" },
  "logros": ["primer-dia"]
}
```

---

## 7. Estructura de carpetas propuesta

```
MuseumPlay/
├── index.html
├── manifest.json
├── sw.js
├── config.js            # URL del Apps Script
├── css/
│   └── estilos.css
├── js/
│   ├── main.js          # arranque y bucle de juego
│   ├── estado.js        # guardado local, versiones y migraciones
│   ├── numeros.js       # números grandes y formato
│   ├── sync.js          # login, load y save contra Apps Script
│   └── ui/              # pantallas
├── data/
│   ├── obras.json
│   ├── salas.json
│   ├── sedes.json
│   ├── paises.json
│   └── eventos.json
├── i18n/
│   └── es.json
├── icons/
├── apps-script/
│   └── Code.gs          # copia del script de la hoja, versionada
├── herramientas/
│   └── generar-iconos.js # genera los PNG de icons/
├── tests/               # node --test, sin dependencias
└── ROADMAP.md
```

---

## 8. Riesgos

- **Excel vs. Google Sheet:** Apps Script solo trabaja con Google Sheets, así que la base de datos tiene que ser una hoja de Google. Se puede descargar como Excel cuando haga falta.
- **Tamaño de celda:** una celda admite unos 50.000 caracteres. La partida va comprimida; si algún día crece demasiado, se reparte en varias columnas.
- **Cuotas de Apps Script:** las cuentas gratuitas tienen límites diarios de ejecución. Por eso se autoguarda cada pocos minutos y al cerrar, no en cada clic.
- **Seguridad:** código + PIN es suficiente para un juego entre conocidos, pero no es una cuenta segura. No se guardan datos personales más allá del alias.
- **Derechos de las obras:** comprobar el dominio público y la licencia de cada imagen antes de añadirla.
- **CORS:** las peticiones se envían como `text/plain` para que el navegador no haga la comprobación previa que Apps Script no admite.

## 9. Decisiones abiertas

- [ ] Lista definitiva y orden de las sedes españolas
- [ ] ¿Se puede ver el museo de otros jugadores (ranking o visitas), o cada partida es individual?
- [ ] ¿El PIN es obligatorio para todos o opcional?
- [ ] Nombre definitivo del juego
