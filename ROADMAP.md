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
- **Compresión:** `CompressionStream` (deflate) del propio navegador, sin librerías. La copia de seguridad en texto usa el mismo formato (`MIMUSEO1.…`).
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

### Un museo a tu gusto

Cada jugador monta su propio museo; no hay un camino fijo:

- **Qué obras:** el catálogo está a la vista y cada jugador elige qué adquirir. No hay sobres ni azar.
- **Qué salas y en qué orden:** la primera sala es gratis y se elige al empezar. El precio de las siguientes depende de cuántas tengas, no de cuál abras.
- **Dónde va cada obra:** cualquier obra se puede colgar en cualquier sala. Si está en la sala de su época, atrae un 50 % más (ambientación). Los huecos son limitados, así que hay que elegir qué se expone y qué queda en el almacén.
- **Cómo se ve:** nombre del museo, orden del recorrido y color de las paredes de cada sala.

### Ritmo realista

Esto no es un *clicker*: el dinero no sale de tocar un botón, sino de los visitantes que atrae el museo.

- **Visitantes por hora, no por segundo:** cada obra atrae a unas pocas personas por hora según su rareza (común 3, rara 8, épica 20, legendaria 60; un 50 % más en la sala de su época). Un museo recién abierto con tres obras recibe unas 15 personas por hora.
- **Crecimiento gradual:** con 10 minutos de juego al día, la simulación da unos 15 visitantes/h el día 1, unos 300 el día 7 y unos 3.500 el día 30 (un museo nacional grande), con las 5 salas hacia el día 40.
- **Sin taquilla manual:** no hay botón para «atender» visitantes. Lo que cuenta es qué obras se compran, dónde se cuelgan y cómo se cuida al público.

### Horario y afluencia

El museo vive en la hora real del dispositivo.

- **Horario a elegir, día a día:** cada día de la semana abre o cierra y tiene su propia hora de apertura y de cierre (al menos 4 h seguidas), por ejemplo hasta las 22:00 los jueves y solo por la mañana los domingos. De inicio, de 10:00 a 20:00 con cierre los lunes, como muchos museos españoles. Se cambia en Mejoras, se aplica al momento y un botón copia el horario de un día a todos los días abiertos.
- **Jornada de inauguración:** las primeras 24 h tras abrir el museo no hay horario y viene gente a cualquier hora (al menos el 80 % de una hora normal, también de noche), con banderines en la escena. Así quien empieza a jugar de noche no se encuentra el museo cerrado.
- **Fuera de horario no entra nadie,** pero la escena sigue viva: luces apagadas, la taquilla vacía y el vigilante haciendo la ronda con su linterna. La cabecera dice cuándo vuelve a abrir.
- **El personal cuesta por hora abierta,** venga mucha o poca gente: un 20 % de lo que ingresaría el museo en una hora normal (sin contar valoración, prestigio ni eventos), así que crece con él. Abrir los 7 días obliga a contratar un turno más (+40 %). Abrir a horas con poca gente apenas compensa, y de madrugada se pierde dinero (las entradas nunca bajan de cero).
- **Quejas por el horario:** es un factor más de la valoración (peso 0,1). Cuenta sobre todo abrir el fin de semana y, en menor medida, abrir de media al menos 8 h cada día que abre. Si cierras el sábado o el domingo llegan quejas al buzón («Vine el sábado y estaba cerrado»).
- **Ausencias:** se cobran solo las horas en que el museo estuvo abierto, con la afluencia de cada hora. El tope pasa de 8 h a las últimas 24 h de reloj, es decir, un día completo de apertura.
- **Afluencia según la hora:** poca gente a primera hora y de noche, un pico a mediodía y más por la tarde (17–19 h). Según el día, hay menos los lunes y entre semana y más el fin de semana (sábado ×1,4). Con el horario inicial, la hora media abierta ronda la afluencia 1, así que el equilibrio apenas cambia (unos 4.200 visitantes/h en una hora normal el día 30).
- **Quién viene:** entre semana por la mañana, grupos escolares (salvo en vacaciones, festivos y puentes, cuando los niños vienen con su familia); por la tarde, sobre todo adultos; el fin de semana y los festivos, familias y turistas.
- **En la escena:** más gente en hora punta; grupos escolares con su profesora y gorras iguales, familias con niños, turistas con mochila y sombrero; y por las ventanas (óculo del vestíbulo y lucernarios de las salas) se ve el día, el atardecer o la noche estrellada según la hora y el mes.
- **En las estadísticas y en Mejoras:** estado (abierto hasta / abre a), afluencia actual, público, horas a la semana, coste del personal y una tira con la afluencia del día hora a hora.

### Calendario y temporadas

El museo sigue el calendario real de España (`js/calendario.js`):

- **Festivos nacionales:** Año Nuevo, Reyes, Viernes Santo (se calcula cada año a partir de la Pascua), 1 de mayo, la Asunción, 12 de octubre, Todos los Santos, la Constitución, la Inmaculada y Navidad. Viene gente como un domingo (afluencia ×1,3 en lugar de la del día de la semana) y **abren con el horario del domingo**: si el domingo cierras, el festivo también, y un lunes festivo abre aunque los lunes cierres.
- **Puentes:** un día laborable entre un festivo y el fin de semana (el lunes antes de un festivo en martes, el viernes tras uno en jueves). Viene gente casi como un fin de semana (×1,2).
- **Temporadas:** en verano (julio y agosto) ×1,2 y más turistas; en Navidad (22 de diciembre a 6 de enero) ×1,15 y más familias; en Semana Santa (de Domingo de Ramos a Lunes de Pascua) ×1,3 y más turistas. En las tres no hay grupos escolares.
- **Día Internacional de los Museos (18 de mayo):** el doble de visitantes.
- **Otras fechas señaladas** sin efecto en la afluencia, pero con evento del dinamizador: Carnaval, San Valentín, Día del Libro y Todos los Santos.
- **En Mejoras:** un bloque de calendario dice cómo es hoy (y cuánta gente viene respecto a un día normal) y cuáles son las próximas fechas y qué traen. Las estadísticas también lo muestran.
- **En la escena:** guirnalda y árbol de Navidad en el vestíbulo, y banderines el Día de los Museos.
- Los números están en `data/equilibrio.json` (`calendario`). Con la simulación, el equilibrio fuera de fechas especiales queda igual (unos 3.800 visitantes/h el día 30 empezando en febrero), y empezando en diciembre, con el puente y la Navidad, sube a unos 5.000.

### Trabajos con el museo cerrado

Algunas cosas solo se pueden hacer con el museo cerrado. Así el horario es una decisión: cuantas más horas abre, menos tiempo queda para las obras.

- **Qué se encarga:** descolgar una obra y llevarla al almacén (1 h), trasladar una obra colgada a otra sala (1 h), pintar una sala (4 h) y ampliarla con un hueco más (8 h, y se paga al encargarla). Las horas están en `data/equilibrio.json` (`trabajos`).
- **Qué sigue siendo inmediato:** colgar en un hueco libre una obra del almacén o recién comprada, cambiar el orden del recorrido y comprar mejoras.
- **Cuándo se hacen:** se encargan a cualquier hora y los operarios trabajan solo con el museo cerrado (de noche, el día de descanso o en un cierre por obras). Todos los encargos avanzan a la vez. Cada encargo dice cuándo terminará según el horario; si el museo no cierra nunca, no hay cuándo.
- **Mientras tanto:** la obra sigue en su sitio y la sala de su color; un traslado aparta el hueco de destino para que nadie lo ocupe. Un encargo se puede anular (la ampliación devuelve lo que costó), y repetir el mismo encargo no pierde lo avanzado.
- **Cerrar por obras:** si los trabajos acabarían antes cerrando ya que esperando a la hora de cierre, se puede cerrar el museo hasta que terminen. No entra nadie, pero tampoco se paga personal. Se puede reabrir antes.
- **En la escena:** de día, un cono en cada sala con trabajos pendientes; con el museo cerrado, operarios con casco y su foco, una escalera junto a la obra que se mueve, un andamio en la sala que se amplía y la pintura nueva cubriendo la pared según avanza.
- **Al volver:** la hoja de ausencia dice qué trabajos han terminado los operarios.

### Lo que opinan los visitantes

No a todos les gusta lo mismo, y lo dicen:

- **Valoración (1–5 ★):** media ponderada de seis factores: huecos llenos, obras en la sala de su época, servicios a la altura del público (cuanta más gente, más guías, cafetería, tienda y audioguías se esperan), variedad de épocas, obras maestras y horario. Multiplica los visitantes: ×0,7 con 1 ★, ×1 con 3 ★ y ×1,3 con 5 ★.
- **Libro de visitas:** reseñas positivas y negativas que nacen de esos factores («Me he quedado sin palabras delante de Las Meninas», «Dos horas de visita y ni un café»). Escribe uno de cada 6 visitantes, así que un museo pequeño recibe pocas y uno grande, muchas; tras una ausencia se guardan como mucho 5.
- **Hojas de sugerencias:** lo que más se echa en falta, con un acceso directo a cómo arreglarlo.
- **En la escena:** bocadillos sobre los visitantes (♥, !, ☕, ☹) y un buzón en el vestíbulo que avisa de quejas nuevas.

### El dinamizador cultural

De vez en cuando (cada 12–36 h, y la primera vez a los pocos minutos de tener 3 obras expuestas) aparece el dinamizador en el vestíbulo con una propuesta:

- **Un evento de unos días** del catálogo de `data/eventos.json` (noche de los museos, taller infantil, instalación de arte contemporáneo, rodaje de una película…). Cada uno tiene su duración, su efecto máximo y su tendencia a gustar.
- **El préstamo de una obra** del catálogo que aún no tienes, que se cuelga en el vestíbulo mientras dura. Cuanto más rara, más efecto y más probable que guste.

El jugador decide:

- **Aceptar o no:** decir «ahora no» no cuesta nada; la propuesta espera 24 h y luego se va.
- **La acogida es una apuesta:** el dinamizador da su opinión («lo veo clarísimo», «es arriesgado»), pero no es segura. Mientras dura, el evento suma o resta visitantes según cómo lo reciba el público. Se sabe al cabo de una hora, aunque antes ya lo delatan los bocadillos y el libro de visitas.
- **Cancelar a medias:** si no cuaja, se puede quitar. El efecto termina en el acto, pero cuesta 3 puntos de prestigio.
- **Eventos con fecha:** algunos solo se proponen en su fecha, una vez al año: belén y villancicos en Navidad, música sacra en Semana Santa, la noche de los museos para el 18 de mayo, cine de verano, carnaval de época, amores pintados por San Valentín, lecturas por el Día del Libro y el Tenorio por Todos los Santos. Llevan `fecha` (y, si se proponen unos días antes, `antelacion`) en `data/eventos.json`. Cuando llega la fecha, el dinamizador vuelve enseguida para no dejarla pasar, y la propuesta lo avisa («Solo en Navidad»). Si se rechaza o caduca, no se repite hasta el año siguiente. Fuera de su fecha nunca salen en el sorteo.
- **Al terminar:** si ha gustado, da de 1 a 5 puntos de prestigio; si no ha cuajado, quita 1.

**Prestigio:** cada punto suma un 1 % de visitantes (y si es negativo, los resta, hasta un −20 %). Más adelante decidirá también la mezcla de visitantes de otros países.

### Visitantes de todo el mundo (mecánica)

- Cada visitante tiene un **país de origen**. La mezcla depende del prestigio del museo y de la sede actual.
- **Audioguías por idioma:** cada idioma que añades atrae más visitantes de los países que lo hablan.
- **Colección de países:** un logro por cada país del que has recibido visitantes, con un mapa que se va coloreando.
- **Temporadas turísticas:** más visitantes extranjeros en verano y en Semana Santa, ligado al calendario real. El calendario ya existe (ver «Calendario y temporadas»): falta repartir esos turistas por país.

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
| 1 · Núcleo jugable (España) | v0.1 | Visitantes y entradas, horario de apertura y afluencia, progreso offline del último día, 5 salas, 60–80 obras españolas, mejoras básicas | Una semana jugando a diario sin perder la partida |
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
- [x] Activar GitHub Pages (https://hersadev.github.io/MuseumPlay/)
- [ ] Probar la instalación en Android y en iPhone, y que abre sin conexión
- [x] Guardado local con `version_guardado` y una función de migración
- [x] Librería de números grandes y formato "1,2 Mill."

**Fase 1 · Núcleo jugable (España)**

- [x] Bucle de visitantes y cálculo del tiempo offline (al principio con tope de 8 h; ahora, las horas abiertas de las últimas 24 h)
- [x] 5 salas: Antigüedad e Hispania romana, Al-Ándalus y Medieval, Renacimiento, Siglo de Oro, Siglos XVIII–XIX
- [x] Herramienta `npm run imagenes`: busca cada obra en Wikidata y trae su imagen, licencia y autor de la foto desde Wikimedia Commons
- [x] Catálogo inicial de 80 obras de dominio público en `data/obras.json` (13–17 por sala, una legendaria en cada una), revisadas una a una, con su ficha, tipo (pintura, escultura u objeto) e imagen de Commons
- [x] Mejoras: guías, cafetería, tienda, audioguías
- [x] Exportar e importar la partida como texto, como respaldo
- [x] Personalización: elegir obras, orden de apertura de salas, dónde cuelga cada obra, orden del recorrido, color de paredes y nombre del museo
- [x] Equilibrio inicial en `data/equilibrio.json`, comprobado con `npm run simular` con el catálogo definitivo
- [x] Vista del museo en pixel art: las salas en el orden del recorrido, con el color de sus paredes, las obras colgadas en miniatura y visitantes paseando según los visitantes por hora, para que el museo se vea crecer
- [x] Escena protagonista: más grande (se adapta al alto de la pantalla), bocadillos sobre los visitantes según lo que opinan, monedas al entrar cada visitante, destellos al comprar, colgar, mejorar o abrir sala, y buzón de sugerencias en el vestíbulo que avisa de quejas nuevas
- [x] Valoración del museo (1–5 ★) según huecos llenos, ambientación, servicios, variedad y obras maestras; multiplica los visitantes (×0,7 a ×1,3)
- [x] Libro de visitas con reseñas positivas y negativas, y hojas de sugerencias que llevan a la solución
- [x] Ritmo realista: visitantes por hora según las obras expuestas, sin taquilla manual (no es un *clicker*), y equilibrio rehecho con `npm run simular`
- [x] Dinamizador cultural: propuestas aleatorias de eventos y préstamos de obras con acogida incierta, prestigio que sube o baja, y opción de rechazar o cancelar (14 eventos en `data/eventos.json`)
- [x] Estadísticas del museo (ritmo actual, de dónde salen los visitantes, colección e historia): panel lateral fijo en pantallas anchas y botón de estadísticas en la barra del móvil
- [x] Pantallas anchas a tres columnas: estadísticas a la izquierda, el museo en el centro y las opiniones de los visitantes (nota, factores, buzón y libro de visitas) a la derecha
- [x] Horario de apertura y cierre elegido por el jugador (de inicio, 10:00–20:00 con cierre los lunes): fuera de horario no entra nadie y la escena se queda a oscuras con el vigilante de ronda; el personal cuesta por hora abierta (+40 % si abre los 7 días); cerrar en fin de semana trae quejas; la ausencia cobra las horas abiertas de las últimas 24 h
- [x] Jornada de inauguración: las primeras 24 h el museo abre sin horario y viene gente a cualquier hora
- [x] Horario distinto para cada día de la semana (abrir o cerrar, y hora de apertura y de cierre de cada día), con un botón para copiar el de un día a los demás
- [x] Afluencia según la hora y el día (poca a primera hora, más por la tarde y el fin de semana), con escolares entre semana por la mañana y familias y turistas el fin de semana; la escena lo refleja con más gente en hora punta, grupos y luz de día o de noche en las ventanas
- [x] Interfaz rediseñada (galería moderna): cabecera y escena en penumbra, iconos SVG propios en lugar de emojis, barra de pestañas flotante, tarjetas con sombras suaves, botones con ficha de precio dorada, colección en cuadrícula de cartas con cada obra enmarcada, barras de progreso propias, cifras clave en tarjetas y reseñas con avatar
- [x] Calendario real: festivos nacionales (con el horario del domingo), puentes, verano, Navidad, Semana Santa y el Día Internacional de los Museos, con su efecto en la afluencia y en el público, un bloque de calendario en Mejoras y adornos en la escena
- [x] Eventos del dinamizador con fecha, que solo se proponen en ella y una vez al año (8 en `data/eventos.json`)
- [x] Trabajos con el museo cerrado: descolgar, trasladar, pintar y ampliar se encargan y los operarios los hacen en las horas de cierre, con previsión de cuándo acaban, cierre por obras y operarios en la escena
- [ ] Una semana jugando a diario sin perder la partida (condición para cerrar la fase)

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
| datos | Texto | Partida en JSON comprimido (deflate + base64url) |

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
  "wikidata": "Q208758",
  "imagen": {
    "archivo": "Las Meninas, by Diego Velázquez, from Prado in Google Earth.jpg",
    "url": "https://upload.wikimedia.org/…/500px-….jpg",
    "pagina": "https://commons.wikimedia.org/wiki/File:…",
    "fuente": "Wikimedia Commons",
    "licencia": "Public domain",
    "autorImagen": "Diego Velázquez"
  }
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
  "v": 4,
  "creada": "2026-12-08T15:00:00Z",
  "ultimoTick": "2026-12-08T15:40:00Z",
  "entradas": { "m": 1.25, "e": 6 },
  "museo": { "nombre": "Museo de la Ribera" },
  "horario": {
    "dias": [
      { "abre": 10, "cierra": 14 },
      null,
      { "abre": 10, "cierra": 20 },
      { "abre": 10, "cierra": 20 },
      { "abre": 10, "cierra": 22 },
      { "abre": 10, "cierra": 20 },
      { "abre": 10, "cierra": 20 }
    ]
  },
  "inauguracion": "2026-12-09T15:00:00Z",
  "cierre": null,
  "trabajos": [
    { "id": "obra:las-meninas", "tipo": "mover", "obra": "las-meninas", "sala": "renacimiento", "destino": "siglo-de-oro", "horas": 0.4, "total": 1 },
    { "id": "pintar:antiguedad", "tipo": "pintar", "sala": "antiguedad", "color": "#2c4a6b", "horas": 4, "total": 4 }
  ],
  "salas": [
    { "id": "siglo-de-oro", "huecos": 4, "color": null },
    { "id": "antiguedad", "huecos": 3, "color": "#2c4a6b" }
  ],
  "obras": {
    "las-meninas": { "nivel": 2, "sala": "siglo-de-oro" },
    "dama-de-elche": { "nivel": 1, "sala": null }
  },
  "mejoras": { "guias": 3, "cafeteria": 1, "tienda": 0, "audioguias": ["es", "en"] },
  "estadisticas": { "visitantes": 15230, "entradasGanadas": { "m": 4.1, "e": 7 }, "gastosPersonal": { "m": 6.2, "e": 6 } },
  "restauraciones": [{ "obra": "la-maja-vestida", "fin": "2026-12-09T03:00:00Z" }],
  "visitantesPorPais": { "ES": 15230, "FR": 812 },
  "sedes": { "actual": "madrid", "completadas": [] },
  "fundacion": null,
  "opiniones": { "resenas": [], "sinLeer": 0, "visitantesDesdeResena": 2.4 },
  "prestigio": 4,
  "programacion": {
    "proximaVisita": null,
    "propuesta": null,
    "actual": { "tipo": "evento", "id": "taller-infantil", "inicio": "2026-12-08T15:00:00Z", "fin": "2026-12-12T15:00:00Z", "acogida": 0.42, "amplitud": 0.25 },
    "historial": [{ "tipo": "prestamo", "id": "prestamo", "obra": "las-meninas", "resultado": "exito", "prestigio": 4, "fin": "2026-12-05T10:00:00Z" }],
    "fechadas": ["tenorio:2026"]
  },
  "racha": { "dias": 12, "ultimoDia": "2026-12-08" },
  "logros": ["primer-dia"]
}
```

- `horario.dias`: el horario de cada día de la semana, numerados como en JavaScript (0 = domingo, 1 = lunes… 6 = sábado). Cada día es `{ abre, cierra }` (horas de 0 a 24) o `null` si cierra. La versión 2 añadió un horario igual para todos los días; la 3 lo pasa a uno por día, y las partidas antiguas se migran solas.
- `inauguracion`: cuándo termina la jornada de inauguración (`null` en las partidas anteriores a ella).
- `trabajos`: encargos que se hacen con el museo cerrado. `horas` son las que faltan y `total` las que necesita; un traslado (`mover`) aparta un hueco en `destino`. `cierre` es `{ desde, hasta }` mientras el museo está cerrado por obras. La versión 4 añadió los trabajos, el cierre y `programacion.fechadas` (eventos con fecha ya propuestos, por año).
- `salas` son las salas abiertas, en el orden del recorrido que elige el jugador.
- `programacion.actual.acogida` (de −1 a 1) se decide al aceptar la propuesta y no se muestra hasta pasada una hora.
- En `obras`, `sala: null` significa que la obra está en el almacén y no atrae visitantes.
- Los números que pueden crecer sin límite (`entradas`, `entradasGanadas`) se guardan como mantisa y exponente.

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
│   ├── juego.js         # reglas del juego (funciones puras)
│   ├── exportar.js      # copia de seguridad en texto
│   ├── opiniones.js     # reseñas del libro de visitas y hojas de sugerencias
│   ├── dinamizador.js   # propuestas, eventos, préstamos y prestigio
│   ├── horario.js       # horario de apertura, afluencia por hora y día, público y luz
│   ├── calendario.js    # festivos, puentes, temporadas y fechas señaladas
│   ├── trabajos.js      # encargos con el museo cerrado y cierre por obras
│   ├── tiempo.js        # paso del tiempo: visitantes, trabajos y dinamizador
│   ├── i18n.js          # textos de la interfaz
│   ├── sync.js          # login, load y save contra Apps Script (fase 2)
│   └── ui/              # pantallas: interfaz.js (controlador), vistas.js (plantillas), iconos.js (SVG)
├── data/
│   ├── obras.json
│   ├── salas.json
│   ├── equilibrio.json  # costes y efectos: se ajusta sin tocar el código
│   ├── sedes.json
│   ├── paises.json
│   └── eventos.json
├── i18n/
│   └── es.json
├── icons/
├── apps-script/
│   └── Code.gs          # copia del script de la hoja, versionada
├── herramientas/
│   ├── generar-iconos.js    # genera los PNG de icons/
│   ├── resolver-imagenes.js # busca la imagen y licencia de cada obra en Wikidata/Commons
│   └── simular.js           # simula un jugador diario para comprobar el equilibrio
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
