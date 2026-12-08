// Plantillas HTML de cada pantalla. Solo leen el estado: los clics llevan data-accion
// y los resuelve interfaz.js.

import * as J from '../juego.js';
import { sugerencias } from '../opiniones.js';
import * as D from '../dinamizador.js';
import * as H from '../horario.js';
import * as T from '../trabajos.js';
import * as K from '../calendario.js';
import { t } from '../i18n.js';
import { esc, attrsCoste, dinero, ritmo, miniatura, anio } from './util.js';
import { icono } from './iconos.js';

const ORDEN_RAREZA = { legendaria: 0, epica: 1, rara: 2, comun: 3 };

// ── Piezas comunes ────────────────────────────────────────────────────

function imagenObra(def, ancho = 250, clase = 'obra-img') {
  if (!def.imagen) return `<div class="${clase} obra-img-vacia" aria-hidden="true">${esc(def.titulo[0])}</div>`;
  return `<img class="${clase}" src="${esc(miniatura(def.imagen.url, ancho))}" alt="${esc(def.titulo)}" loading="lazy" decoding="async">`;
}

const etiquetaRareza = (c, r) => `<span class="rareza rareza-${r}">${esc(c.eq.rarezas[r].nombre)}</span>`;

function botonCoste(accion, texto, coste, extra = '') {
  return `<button class="boton boton-coste" type="button" data-accion="${accion}" ${extra} ${attrsCoste(coste)}>
    <span>${esc(texto)}</span>${coste ? `<span class="precio">${icono('entrada')}${dinero(coste)}</span>` : ''}
  </button>`;
}

/** Encabezado de sección: antetítulo pequeño en mayúsculas y título. */
const encabezado = (antetitulo, titulo, ico = '') => `<header class="encabezado">
    ${ico ? `<span class="encabezado-ico">${icono(ico)}</span>` : ''}
    <div><p class="antetitulo">${esc(antetitulo)}</p><h2>${esc(titulo)}</h2></div>
  </header>`;

function fichaMini(c, p, id, { accion = 'ver-obra', detalle = '' } = {}) {
  const def = c.obras.get(id);
  const enSuSala = p.obras[id]?.sala && p.obras[id].sala === def.sala;
  return `<button class="ficha-mini" type="button" data-accion="${accion}" data-id="${esc(id)}">
    ${imagenObra(def)}
    <span class="ficha-mini-titulo">${esc(def.titulo)}</span>
    <span class="ficha-mini-pie">
      <span class="punto punto-${def.rareza}" title="${esc(c.eq.rarezas[def.rareza].nombre)}"></span>
      ${enSuSala ? `<span class="ambientada" title="${esc(t('obra.ambientada'))}">★</span>` : ''}
      ${T.trabajoDeObra(p, id) ? `<span class="pendiente" title="${esc(textoTrabajo(c, T.trabajoDeObra(p, id)))}">${icono('obras')}</span>` : ''}
      ${detalle}
    </span>
  </button>`;
}

// ── Cabecera ──────────────────────────────────────────────────────────

export function cabecera(c, p, ahora = Date.now()) {
  const abierto = H.abierto(c, p, ahora);
  return {
    nombre: p.museo.nombre,
    entradas: dinero(p.entradas),
    abierto,
    estado: estadoHorario(c, p, ahora),
    // Abierto, los ritmos de ahora (la hora de cierre va en el título); cerrado, cuándo abre.
    ritmos: abierto
      ? t(H.enInauguracion(p, ahora) ? 'cabecera.ritmosInauguracion' : 'cabecera.ritmos', {
        visitantes: ritmo(J.visitantesAhora(c, p, ahora)),
        entradas: conSignoRitmo(J.ingresosAhora(c, p, ahora)),
      })
      : estadoHorario(c, p, ahora),
    nota: J.valoracion(c, p),
    sinLeer: p.opiniones.sinLeer,
  };
}

const conSignoRitmo = (x) => (x < 0 ? `−${ritmo(-x)}` : `+${ritmo(x)}`);
const horaTexto = (h) => `${String(h % 24).padStart(2, '0')}:00`;
const dosCifras = (n) => String(n).padStart(2, '0');

/** «hoy a las 10:00», «mañana a las 21:14» o «el martes a las 10:00». */
function cuandoTexto(ms, ahora) {
  const f = new Date(ms);
  const hoy = new Date(ahora);
  const hora = `${dosCifras(f.getHours())}:${dosCifras(f.getMinutes())}`;
  const dias = Math.round((new Date(f.getFullYear(), f.getMonth(), f.getDate()) - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 864e5);
  if (dias === 0) return t('cuando.hoy', { hora });
  if (dias === 1) return t('cuando.manana', { hora });
  return t('cuando.dia', { dia: t(`dia.${f.getDay()}`), hora });
}

/** «Abierto hasta las 20:00», «Cerrado · abre mañana a las 10:00» o, el primer día, la inauguración. */
export function estadoHorario(c, p, ahora = Date.now()) {
  const { abierto, cambio, inauguracion, obras } = H.proximoCambio(c, p, ahora);
  if (obras) return t('cabecera.obras', { cuando: cuandoTexto(cambio, ahora) });
  if (cambio === null) return t('cabecera.siempre');
  // En la inauguración se dice cuándo termina, aunque ese día el horario siga abierto después.
  if (inauguracion) return t('cabecera.inauguracion', { cuando: cuandoTexto(Date.parse(p.inauguracion), ahora) });
  if (abierto) return t('cabecera.abierto', { hora: horaTexto(new Date(cambio).getHours()) });
  return t('cabecera.cerrado', { cuando: cuandoTexto(cambio, ahora) });
}

/** «★★★★☆» redondeando a la estrella más cercana. */
export function estrellas(nota) {
  const llenas = Math.max(0, Math.min(5, Math.round(nota)));
  return '★'.repeat(llenas) + '☆'.repeat(5 - llenas);
}

export const notaTexto = (nota) => nota.toFixed(1).replace('.', ',');

// ── Museo ─────────────────────────────────────────────────────────────

function tarjetaSala(c, p, sala, indice) {
  const def = c.salas.get(sala.id);
  const ids = J.obrasEnSala(p, sala.id);
  const llegan = p.trabajos.filter((tr) => tr.tipo === 'mover' && tr.destino === sala.id);
  const libres = J.huecosLibres(p, sala.id);
  const costeAmpliar = J.costeAmpliarSala(c, p, sala.id);
  const ampliando = T.trabajoDeSala(p, sala.id, 'ampliar');
  const pintando = T.trabajoDeSala(p, sala.id, 'pintar');
  const huecos = [
    ...ids.map((id) => fichaMini(c, p, id)),
    ...llegan.map((tr) => `<div class="hueco hueco-reservado" title="${esc(textoTrabajo(c, tr))}">${icono('obras')}<span>${esc(t('sala.reservado', { obra: c.obras.get(tr.obra)?.titulo ?? '' }))}</span></div>`),
    ...Array.from({ length: libres }, () =>
      `<button class="hueco" type="button" data-accion="elegir-obra" data-sala="${esc(sala.id)}" aria-label="${esc(t('sala.huecoLibre'))}">${icono('mas')}</button>`),
  ].join('');
  let ampliar;
  if (ampliando) ampliar = `<p class="nota con-ico">${icono('obras')}${esc(t('sala.enObras'))}</p>`;
  else if (costeAmpliar) ampliar = botonCoste('ampliar-sala', t('sala.ampliar'), costeAmpliar, `data-sala="${esc(sala.id)}" title="${esc(t('sala.ampliarNota', { h: c.eq.trabajos.horas.ampliar }))}"`);
  else ampliar = `<p class="nota">${esc(t('sala.alMaximo'))}</p>`;

  return `<section class="sala" style="--color-sala:${esc(J.colorDeSala(c, p, sala.id))}">
    <header class="sala-cabecera">
      <div>
        <p class="antetitulo"><span class="muestra-sala"></span>${esc(t('sala.antetitulo', { n: indice + 1 }))} · ${esc(def.periodo)}</p>
        <h2>${esc(def.nombre)}</h2>
        <p class="sala-sub">${t('sala.ocupacion', { usadas: ids.length, total: sala.huecos })}${pintando
          ? ` · <span class="pintura-pendiente" style="--muestra:${esc(pintando.color ?? def.color)}">${esc(t('sala.pintando'))}</span>` : ''}</p>
      </div>
      <div class="sala-controles">
        <button class="icono" type="button" data-accion="mover-sala" data-sala="${esc(sala.id)}" data-delta="-1" ${indice === 0 ? 'disabled' : ''} aria-label="${esc(t('sala.subir'))}" title="${esc(t('sala.subir'))}">${icono('arriba')}</button>
        <button class="icono" type="button" data-accion="mover-sala" data-sala="${esc(sala.id)}" data-delta="1" ${indice === p.salas.length - 1 ? 'disabled' : ''} aria-label="${esc(t('sala.bajar'))}" title="${esc(t('sala.bajar'))}">${icono('abajo')}</button>
        <button class="icono" type="button" data-accion="pintar-sala" data-sala="${esc(sala.id)}" aria-label="${esc(t('sala.pintar'))}" title="${esc(t('sala.pintar'))}">${icono('paleta')}</button>
      </div>
    </header>
    <div class="rejilla">${huecos}</div>
    <div class="sala-pie">
      <div class="progreso" role="img" aria-label="${esc(t('sala.ocupacion', { usadas: ids.length, total: sala.huecos }))}"><span style="width:${Math.round((ids.length / sala.huecos) * 100)}%"></span></div>
      ${ampliar}
    </div>
  </section>`;
}

export function vistaMuseo(c, p) {
  const almacen = J.obrasEnAlmacen(p);
  const cerradas = c.listaSalas.filter((s) => !J.salaDeLaPartida(p, s.id));
  const costeAbrir = J.costeAbrirSala(c, p);

  return `
    ${tarjetaProgramacion(c, p, Date.now())}
    ${tarjetaTrabajos(c, p, Date.now())}

    ${p.salas.map((s, i) => tarjetaSala(c, p, s, i)).join('')}

    ${almacen.length ? `<section class="bloque">
      ${encabezado(t('almacen.antetitulo'), t('almacen.titulo', { n: almacen.length }), 'almacen')}
      <p class="nota">${esc(t('almacen.nota'))}</p>
      <div class="rejilla">${almacen.map((id) => fichaMini(c, p, id)).join('')}</div>
    </section>` : ''}

    ${cerradas.length ? `<section class="bloque bloque-plano">
      ${encabezado(t('salas.antetitulo'), t('salas.porAbrir'), 'candado')}
      <p class="nota">${esc(t('salas.notaOrden'))}</p>
      <div class="salas-cerradas">
      ${cerradas.map((s) => `<article class="sala-cerrada" style="--color-sala:${esc(s.color)}">
        <p class="antetitulo"><span class="muestra-sala"></span>${esc(s.periodo)}</p>
        <h3>${esc(s.nombre)}</h3>
        <p>${esc(s.descripcion)}</p>
        ${botonCoste('abrir-sala', t('salas.abrir'), costeAbrir, `data-sala="${esc(s.id)}"`)}
      </article>`).join('')}
      </div>
    </section>` : ''}`;
}

// ── Colección ─────────────────────────────────────────────────────────

export function vistaColeccion(c, p, filtro) {
  const obras = c.listaObras
    .filter((o) => !filtro || o.sala === filtro)
    .sort((a, b) => (J.tieneObra(p, a.id) - J.tieneObra(p, b.id))
      || (ORDEN_RAREZA[b.rareza] - ORDEN_RAREZA[a.rareza])
      || a.anio - b.anio);
  const tenidas = Object.keys(p.obras).length;

  const chips = [{ id: '', corto: t('coleccion.todas') }, ...c.listaSalas]
    .map((s) => `<button class="chip" type="button" data-accion="filtrar" data-sala="${esc(s.id)}" aria-pressed="${(filtro ?? '') === s.id}">${esc(s.corto)}</button>`)
    .join('');

  const cartas = obras.map((def) => {
    const tiene = J.tieneObra(p, def.id);
    const sala = tiene && p.obras[def.id].sala;
    const pie = tiene
      ? `<span class="estado-obra${sala ? '' : ' en-almacen'}">${icono(sala ? 'museo' : 'almacen')}${esc(sala ? t('coleccion.enSala', { sala: c.salas.get(sala).corto }) : t('coleccion.enAlmacen'))}</span>`
      : botonCoste('adquirir', t('coleccion.adquirir'), J.costeAdquirir(c, p, def.id), `data-id="${esc(def.id)}"`);
    return `<li class="carta carta-${def.rareza}${tiene ? ' tenida' : ''}">
      <button class="carta-info" type="button" data-accion="ver-obra" data-id="${esc(def.id)}">
        <span class="carta-marco">${imagenObra(def, 250, 'carta-img')}${etiquetaRareza(c, def.rareza)}</span>
        <strong class="carta-titulo">${esc(def.titulo)}</strong>
        <span class="carta-autor">${esc(def.autor)} · ${esc(anio(def.anio))}</span>
      </button>
      ${pie}
    </li>`;
  }).join('');

  return `
    <section class="resumen-coleccion">
      <div>
        <p class="antetitulo">${esc(t('coleccion.antetitulo'))}</p>
        <p class="resumen-cifra"><strong>${tenidas}</strong> / ${c.listaObras.length} <span>${esc(t('coleccion.obras'))}</span></p>
      </div>
      <div class="progreso progreso-ancho"><span style="width:${Math.round((tenidas / c.listaObras.length) * 100)}%"></span></div>
      <p class="nota">${esc(t('coleccion.resumen', { tenidas, total: c.listaObras.length }))}</p>
    </section>
    <div class="chips" role="group" aria-label="${esc(t('coleccion.filtro'))}">${chips}</div>
    <ul class="lista-obras">${cartas}</ul>`;
}

// ── Mejoras ───────────────────────────────────────────────────────────

const ICONO_MEJORA = { guias: 'personas', cafeteria: 'cafe', tienda: 'tienda', audioguias: 'audio' };

function tarjetaMejora(c, p, tipo, { nivel, efecto, actual }) {
  return `<article class="mejora mejora-${tipo}">
    <span class="mejora-ico">${icono(ICONO_MEJORA[tipo])}</span>
    <div class="mejora-texto">
      <h3>${esc(t(`mejora.${tipo}.nombre`))} <span class="nivel">${esc(nivel)}</span></h3>
      <p>${esc(efecto)}</p>
      <p class="nota">${esc(actual)}</p>
    </div>
    ${J.costeMejora(c, p, tipo)
      ? botonCoste('mejorar', t('mejora.comprar'), J.costeMejora(c, p, tipo), `data-tipo="${tipo}"`)
      : `<p class="nota">${esc(t('mejora.completa'))}</p>`}
  </article>`;
}

export function vistaMejoras(c, p) {
  const m = c.eq.mejoras;
  const expuestas = Object.values(p.obras).filter((o) => o.sala).length;
  const siguiente = J.siguienteIdioma(c, p);
  const idiomas = p.mejoras.audioguias
    .map((id) => m.audioguias.idiomas.find((i) => i.id === id)?.nombre)
    .join(', ');
  const pct = (x) => `${Math.round(x * 1000) / 10}`.replace('.', ',');

  return `
    ${bloqueHorario(c, p, Date.now())}
    ${bloqueCalendario(c, Date.now())}
    ${tarjetaMejora(c, p, 'guias', {
      nivel: t('mejora.nivel', { n: p.mejoras.guias }),
      efecto: t('mejora.guias.efecto', { pct: pct(m.guias.efecto) }),
      actual: t('mejora.guias.actual', { pct: pct(m.guias.efecto * p.mejoras.guias) }),
    })}
    ${tarjetaMejora(c, p, 'cafeteria', {
      nivel: t('mejora.nivel', { n: p.mejoras.cafeteria }),
      efecto: t('mejora.cafeteria.efecto', { x: ritmo(m.cafeteria.efecto) }),
      actual: t('mejora.cafeteria.actual', { x: ritmo(J.ingresoPorVisitante(c, p)) }),
    })}
    ${tarjetaMejora(c, p, 'tienda', {
      nivel: t('mejora.nivel', { n: p.mejoras.tienda }),
      efecto: t('mejora.tienda.efecto', { pct: pct(m.tienda.efecto) }),
      actual: t('mejora.tienda.actual', { pct: pct(m.tienda.efecto * p.mejoras.tienda * expuestas), n: expuestas }),
    })}
    ${tarjetaMejora(c, p, 'audioguias', {
      nivel: t('mejora.idiomas', { n: p.mejoras.audioguias.length }),
      efecto: siguiente
        ? t('mejora.audioguias.efecto', { pct: pct(m.audioguias.efecto), idioma: siguiente.nombre })
        : t('mejora.audioguias.todas'),
      actual: idiomas ? t('mejora.audioguias.actual', { idiomas }) : t('mejora.audioguias.ninguna'),
    })}`;
}

// ── Horario ───────────────────────────────────────────────────────────

/** Tira de 24 barras con la afluencia de cada hora del día: abiertas en color, la actual con borde. */
function tiraAfluencia(c, p, ahora) {
  const hoy = new Date(ahora);
  const valores = Array.from({ length: 24 }, (_, h) => {
    const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), h);
    return { h, x: H.afluenciaBruta(c, fecha), abierta: H.abierto(c, p, fecha) };
  });
  const maximo = Math.max(...valores.map((v) => v.x));
  const barras = valores.map(({ h, x, abierta }) => {
    const titulo = t('horario.barra', { hora: horaTexto(h), x: por(x), estado: abierta ? '' : t('horario.barraCerrado') });
    return `<span class="tira-barra${abierta ? ' abierta' : ''}${h === hoy.getHours() ? ' actual' : ''}" title="${esc(titulo)}">
      <span style="height:${Math.max(4, Math.round((x / maximo) * 100))}%"></span>
    </span>`;
  }).join('');
  const marcas = [0, 6, 12, 18].map((h) => `<span style="left:${(h / 24) * 100}%">${h}</span>`).join('');
  return `<figure class="tira">
    <figcaption>${esc(t('horario.hoy', { dia: t(`dia.${hoy.getDay()}`) }))}</figcaption>
    <div class="tira-barras" role="img" aria-label="${esc(valores.map((v) => t('horario.barra', { hora: horaTexto(v.h), x: por(v.x), estado: v.abierta ? '' : t('horario.barraCerrado') })).join('; '))}">${barras}</div>
    <div class="tira-eje" aria-hidden="true">${marcas}</div>
    <p class="nota">${esc(t('horario.leyenda'))}</p>
  </figure>`;
}

/** Una fila por día: si abre, y a qué hora abre y cierra. Los días cerrados guardan unas horas por si se vuelven a abrir. */
function bloqueHorario(c, p, ahora) {
  const porDefecto = c.eq.horario.porDefecto;
  const opciones = (desde, hasta, actual) => Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i)
    .map((h) => `<option value="${h}" ${h === actual ? 'selected' : ''}>${h === 24 ? '24:00' : horaTexto(h)}</option>`).join('');
  const filas = H.DIAS_SEMANA.map((d) => {
    const hoy = p.horario.dias[d];
    const { abre, cierra } = hoy ?? porDefecto;
    const nombre = t(`dia.${d}`);
    return `<div class="horario-dia${hoy ? '' : ' cerrado'}">
      <label class="dia" title="${esc(nombre)}">
        <input type="checkbox" name="abierto-${d}" ${hoy ? 'checked' : ''}>
        <span aria-hidden="true">${esc(t(`diaCorto.${d}`))}</span><span class="solo-lector">${esc(t('horario.abreElDia', { dia: nombre }))}</span>
      </label>
      <select name="abre-${d}" aria-label="${esc(t('horario.abreDia', { dia: nombre }))}">${opciones(0, 23, abre)}</select>
      <span aria-hidden="true">–</span>
      <select name="cierra-${d}" aria-label="${esc(t('horario.cierraDia', { dia: nombre }))}">${opciones(1, 24, cierra)}</select>
      <span class="horario-horas">${esc(hoy ? t('horario.horasDia', { h: cierra - abre }) : t('horario.cerradoDia'))}</span>
    </div>`;
  }).join('');
  const modelo = H.DIAS_SEMANA.find((d) => p.horario.dias[d]);
  const { recargoSieteDias } = c.eq.horario.personal;
  return `<section class="bloque horario">
    ${encabezado(t('horario.antetitulo'), t('horario.titulo'), 'reloj')}
    ${H.enInauguracion(p, ahora)
      ? `<p class="programacion programacion-exito">${icono('fiesta')} ${esc(t('horario.inauguracion', { cuando: cuandoTexto(Date.parse(p.inauguracion), ahora) }))}</p>`
      : `<p class="nota">${esc(estadoHorario(c, p, ahora))}</p>`}
    <form class="horario-form" data-formulario="horario">
      <fieldset class="horario-semana">
        <legend>${esc(t('horario.dias'))}</legend>
        ${filas}
      </fieldset>
    </form>
    <button class="boton boton-secundario" type="button" data-accion="horario-igualar">${esc(t('horario.igualar', { dia: t(`dia.${modelo}`) }))}</button>
    <p>${esc(t('horario.resumen', { h: H.horasSemana(c, p) }))}
      ${esc(t('horario.personal', { coste: ritmo(J.costePersonalHora(c, p)) }))}</p>
    ${H.sinDescanso(c, p) ? `<p class="nota">${esc(t('horario.recargo', { pct: Math.round(recargoSieteDias * 100) }))}</p>` : ''}
    <p class="nota">${esc(t('horario.nota'))}</p>
    ${tiraAfluencia(c, p, ahora)}
  </section>`;
}

// ── Trabajos con el museo cerrado ─────────────────────────────────────

/** «Trasladar «Las Meninas» a Siglo de Oro», «Pintar Renacimiento»… */
export function textoTrabajo(c, tr) {
  const obra = tr.obra ? c.obras.get(tr.obra)?.titulo ?? '' : '';
  const sala = c.salas.get(tr.destino ?? tr.sala)?.nombre ?? '';
  return t(`trabajo.${tr.tipo}`, { obra, sala });
}

/** Lo mismo, ya hecho (o que no se ha podido hacer), para los avisos. */
export function textoTrabajoHecho(c, tr) {
  if (tr.fallido) return t('trabajo.fallido', { trabajo: textoTrabajo(c, tr) });
  return t(`trabajo.hecho.${tr.tipo}`, {
    obra: tr.obra ? c.obras.get(tr.obra)?.titulo ?? '' : '',
    sala: c.salas.get(tr.destino ?? tr.sala)?.nombre ?? '',
  });
}

/** «Terminará hoy a las 21:00» o, si el museo no cierra nunca, que así no hay cuándo. */
export function textoFinTrabajo(c, p, horas, ahora = Date.now()) {
  const fin = T.finEstimado(c, p, horas, ahora);
  return fin === null ? t('trabajos.nunca') : t('trabajos.fin', { cuando: cuandoTexto(fin, ahora) });
}

/** Aviso dentro de una hoja: qué está pendiente, cuándo acabará y un botón para anularlo. */
function avisoPendiente(c, p, tr) {
  return `<p class="programacion programacion-pronto pendiente-aviso">${icono('obras')}
    <span>${esc(t('trabajos.pendiente', { trabajo: textoTrabajo(c, tr) }))} ${esc(textoFinTrabajo(c, p, tr.horas))}</span>
    <button class="boton boton-secundario boton-pequeno" type="button" data-accion="cancelar-trabajo" data-id="${esc(tr.id)}">${esc(t('trabajos.anular'))}</button>
  </p>`;
}

/** Tarjeta de la vista Museo con los trabajos pendientes, el cierre por obras y cuándo acabará todo. */
function tarjetaTrabajos(c, p, ahora) {
  const enCierre = H.enCierre(p, ahora);
  if (!p.trabajos.length && !enCierre) return '';
  const trabajando = !H.abierto(c, p, ahora) && p.trabajos.length;
  const filas = p.trabajos.map((tr) => {
    const hecho = Math.round((1 - tr.horas / tr.total) * 100);
    return `<li class="trabajo">
      <div class="trabajo-texto">
        <p>${esc(textoTrabajo(c, tr))}</p>
        <p class="nota">${esc(textoFinTrabajo(c, p, tr.horas, ahora))}</p>
        <div class="progreso" role="img" aria-label="${esc(t('trabajos.hecho', { pct: hecho }))}"><span style="width:${hecho}%"></span></div>
      </div>
      <button class="boton boton-secundario boton-pequeno" type="button" data-accion="cancelar-trabajo" data-id="${esc(tr.id)}">${esc(t('trabajos.anular'))}</button>
    </li>`;
  }).join('');
  let pie = '';
  if (enCierre) {
    pie = `<p>${esc(t('trabajos.enCierre', { cuando: cuandoTexto(Date.parse(p.cierre.hasta), ahora) }))}</p>
      <button class="boton boton-secundario" type="button" data-accion="reabrir">${esc(t('trabajos.reabrir'))}</button>`;
  } else if (T.convieneCerrar(c, p, ahora)) {
    pie = `<button class="boton" type="button" data-accion="cerrar-obras">${esc(t('trabajos.cerrar', { cuando: cuandoTexto(T.cierreNecesario(p, ahora), ahora) }))}</button>
      <p class="nota">${esc(t('trabajos.cerrarNota'))}</p>`;
  }
  return `<section class="bloque trabajos">
    ${encabezado(t('trabajos.antetitulo'), t('trabajos.titulo'), 'obras')}
    <p class="nota">${esc(t(trabajando ? 'trabajos.ahora' : 'trabajos.nota'))}</p>
    ${filas ? `<ul class="trabajos-lista">${filas}</ul>` : ''}
    ${pie}
  </section>`;
}

// ── Calendario ────────────────────────────────────────────────────────

/** «8 de diciembre». */
const fechaCorta = (ms) => {
  const f = new Date(ms);
  return t('fecha.corta', { d: f.getDate(), mes: t(`mes.${f.getMonth()}`) });
};

/** Nombre de un día especial de K.proximos: un festivo, un puente o una fecha señalada. */
const nombreEspecial = (d) => (d.tipo === 'festivo' ? t(`festivo.${d.id}`) : d.tipo === 'puente' ? t('calendario.puente') : t(`fecha.${d.id}`));

/** «Festivo: la Inmaculada · Navidad», o «Día normal». */
export function textoHoy(c, ahora = Date.now()) {
  const tipo = K.tipoDeDia(c, ahora);
  const partes = [
    tipo.festivo && t('calendario.festivo', { nombre: t(`festivo.${tipo.festivo}`) }),
    tipo.puente && t('calendario.puente'),
    ...tipo.fechas.map((id) => t(`fecha.${id}`)),
  ].filter(Boolean);
  return partes.length ? partes.join(' · ') : t('calendario.normal');
}

/** Qué supone un día especial: más gente, otro público u otro horario, y si trae evento. */
function efectoEspecial(c, d) {
  const cal = c.eq.calendario;
  const partes = [];
  if (d.tipo === 'festivo') partes.push(por(cal.afluenciaFestivo), t('calendario.horarioDomingo'));
  else if (d.tipo === 'puente') partes.push(por(cal.afluenciaPuente));
  else {
    const fecha = cal.fechas[d.id];
    if (fecha?.afluencia) partes.push(por(fecha.afluencia));
    for (const quien of Object.keys(fecha?.publico ?? {})) partes.push(t(`calendario.mas.${quien}`));
    if (cal.vacacionesEscolares.includes(d.id)) partes.push(t('calendario.sinColegio'));
    if (c.listaEventos.some((e) => e.fecha === d.id)) partes.push(t('calendario.evento'));
  }
  return partes.join(' · ');
}

function bloqueCalendario(c, ahora) {
  const normal = c.eq.horario.afluencia.porDia[new Date(ahora).getDay()];
  const relativo = H.factorDelDia(c, ahora) / normal;
  const proximos = K.proximos(c, ahora + 864e5, { maximo: 5 });
  return `<section class="bloque calendario">
    ${encabezado(t('calendario.antetitulo'), t('calendario.titulo'), 'calendario')}
    <p><strong>${esc(t('calendario.hoy', { fecha: fechaCorta(ahora) }))}</strong> ${esc(textoHoy(c, ahora))}${Math.abs(relativo - 1) > 0.005
      ? ` · ${esc(t('calendario.afluencia', { x: por(relativo), dia: t(`dia.${new Date(ahora).getDay()}`) }))}` : ''}</p>
    <h3>${esc(t('calendario.proximas'))}</h3>
    <ul class="calendario-lista">${proximos.map((d) => `<li>
      <span class="calendario-fecha">${esc(fechaCorta(d.fecha))}</span>
      <span><strong>${esc(nombreEspecial(d))}</strong><span class="nota">${esc(efectoEspecial(c, d))}</span></span>
    </li>`).join('')}</ul>
    <p class="nota">${esc(t('calendario.nota'))}</p>
  </section>`;
}

// ── Ajustes ───────────────────────────────────────────────────────────

export function vistaAjustes(p, version) {
  return `
    <section class="bloque">
      ${encabezado(t('ajustes.antetitulo'), t('ajustes.nombre'), 'museo')}
      <form class="fila-form" data-formulario="renombrar">
        <input name="nombre" maxlength="40" value="${esc(p.museo.nombre)}" aria-label="${esc(t('ajustes.nombre'))}" required>
        <button class="boton" type="submit">${esc(t('ajustes.guardar'))}</button>
      </form>
    </section>

    <section class="bloque">
      ${encabezado(t('ajustes.antetitulo'), t('ajustes.copia'), 'copiar')}
      <p class="nota">${esc(t('ajustes.copiaNota'))}</p>
      <button class="boton boton-secundario" type="button" data-accion="exportar">${esc(t('ajustes.exportar'))}</button>
      <textarea id="texto-exportado" class="texto-copia" readonly hidden aria-label="${esc(t('ajustes.exportar'))}"></textarea>
      <form class="pila-form" data-formulario="importar">
        <textarea name="texto" class="texto-copia" placeholder="MIMUSEO1.…" aria-label="${esc(t('ajustes.importar'))}" required></textarea>
        <button class="boton boton-secundario" type="submit">${esc(t('ajustes.importar'))}</button>
      </form>
    </section>

    <section class="bloque">
      ${encabezado(t('ajustes.antetitulo'), t('ajustes.creditos'), 'coleccion')}
      <p class="nota">${esc(t('ajustes.creditosTexto'))}</p>
    </section>

    <section class="bloque">
      <button class="boton boton-peligro" type="button" data-accion="borrar-partida">${esc(t('ajustes.borrar'))}</button>
      <p class="nota">${esc(version ? t('pie.version', { version }) : '')}</p>
    </section>`;
}

// ── Hojas (ventanas que suben desde abajo) ────────────────────────────

export function hojaObra(c, p, id) {
  const def = c.obras.get(id);
  const estado = p.obras[id];
  const img = def.imagen;
  const salaEpoca = c.salas.get(def.sala);

  let acciones;
  if (!estado) {
    acciones = `${J.obraPrestada(p) === id ? `<p class="nota">${esc(t('obra.prestada'))}</p>` : ''}
      ${botonCoste('adquirir', t('coleccion.adquirir'), J.costeAdquirir(c, p, id), `data-id="${esc(id)}"`)}`;
  } else {
    // Colgar desde el almacén es inmediato; descolgar o trasladar una obra colgada se encarga.
    const pendiente = T.trabajoDeObra(p, id);
    const destinos = p.salas
      .filter((s) => s.id !== estado.sala && (J.huecosLibres(p, s.id) > 0 || pendiente?.destino === s.id))
      .map((s) => `<button class="boton boton-secundario" type="button" data-accion="exponer" data-id="${esc(id)}" data-sala="${esc(s.id)}" aria-pressed="${pendiente?.destino === s.id}">
        ${esc(c.salas.get(s.id).corto)}${s.id === def.sala ? ' ★' : ''} · +${ritmo(J.atractivoEn(c, p, id, s.id) * J.multiplicadorVisitantes(c, p))}/h
      </button>`).join('');
    acciones = `
      <p class="nota">${esc(estado.sala
        ? t('obra.expuesta', { sala: c.salas.get(estado.sala).nombre, visitantes: ritmo(J.atractivoObra(c, p, id) * J.multiplicadorVisitantes(c, p)) })
        : t('obra.enAlmacen'))}</p>
      ${pendiente ? avisoPendiente(c, p, pendiente) : ''}
      ${botonCoste('mejorar-obra', t('obra.mejorar', { nivel: estado.nivel + 1 }), J.costeMejorarObra(c, p, id), `data-id="${esc(id)}"`)}
      ${destinos ? `<p class="nota">${esc(estado.sala ? t('obra.moverA') : t('obra.exponerEn'))}</p><div class="destinos">${destinos}</div>` : ''}
      ${estado.sala && pendiente?.tipo !== 'descolgar' ? `<button class="boton boton-secundario" type="button" data-accion="retirar" data-id="${esc(id)}">${esc(t('obra.retirar'))}</button>` : ''}
      ${estado.sala ? `<p class="nota">${esc(t('obra.trasladoNota', { h: c.eq.trabajos.horas.mover }))}</p>` : ''}`;
  }

  return `
    <figure class="obra-grande">
      ${imagenObra(def, 500, 'obra-grande-img')}
      ${img ? `<figcaption>${esc(img.autorImagen
        ? t('obra.credito', { autor: img.autorImagen, licencia: img.licencia })
        : t('obra.creditoSinAutor', { licencia: img.licencia }))}
        · <a href="${esc(img.pagina)}" target="_blank" rel="noopener">${esc(img.fuente)}</a></figcaption>` : ''}
    </figure>
    <h2 class="obra-titulo">${esc(def.titulo)}</h2>
    <p class="obra-autor">${esc(def.autor)} · ${esc(anio(def.anio))}</p>
    <p>${etiquetaRareza(c, def.rareza)} ${estado ? `<span class="nivel">${esc(t('mejora.nivel', { n: estado.nivel }))}</span>` : ''}</p>
    <p class="obra-ficha">${esc(def.ficha)}</p>
    <p class="nota">${esc(t('obra.referencia', { museo: def.museoReferencia, sala: salaEpoca?.nombre ?? '' }))}</p>
    <div class="acciones-hoja">${acciones}</div>`;
}

export function hojaElegirObra(c, p, salaId) {
  const sala = c.salas.get(salaId);
  const mult = J.multiplicadorVisitantes(c, p);
  const detalle = (id) => `<span class="aporte">+${ritmo(J.atractivoEn(c, p, id, salaId) * mult)}/h</span>`;
  const porAporte = (a, b) => J.atractivoEn(c, p, b, salaId) - J.atractivoEn(c, p, a, salaId);
  const almacen = J.obrasEnAlmacen(p).sort(porAporte);
  const otras = Object.keys(p.obras).filter((id) => p.obras[id].sala && p.obras[id].sala !== salaId).sort(porAporte);
  const rejilla = (ids) => `<div class="rejilla">${ids.map((id) => fichaMini(c, p, id, { accion: 'colgar', detalle: detalle(id) })).join('')}</div>`;

  return `
    <h2>${esc(t('elegir.titulo', { sala: sala.nombre }))}</h2>
    <p class="nota">${esc(t('elegir.nota'))}</p>
    ${almacen.length ? `<h3>${esc(t('elegir.almacen'))}</h3>${rejilla(almacen)}` : `<p>${esc(t('elegir.almacenVacio'))}</p>`}
    ${otras.length ? `<h3>${esc(t('elegir.otras'))}</h3><p class="nota">${esc(t('elegir.otrasNota', { h: c.eq.trabajos.horas.mover }))}</p>${rejilla(otras)}` : ''}
    <button class="boton boton-secundario" type="button" data-accion="ir-coleccion" data-sala="${esc(salaId)}">${esc(t('elegir.irColeccion'))}</button>`;
}

export function hojaPintar(c, p, salaId) {
  const pendiente = T.trabajoDeSala(p, salaId, 'pintar');
  const actual = pendiente ? pendiente.color ?? c.salas.get(salaId).color : J.colorDeSala(c, p, salaId);
  return `
    <h2>${esc(t('pintar.titulo', { sala: c.salas.get(salaId).nombre }))}</h2>
    <p class="nota">${esc(t('pintar.nota', { h: c.eq.trabajos.horas.pintar }))}</p>
    ${pendiente ? avisoPendiente(c, p, pendiente) : ''}
    <div class="paleta">
      ${c.eq.colores.map((color) => `<button class="color" type="button" data-accion="color" data-sala="${esc(salaId)}" data-color="${esc(color)}"
        style="--muestra:${esc(color)}" aria-pressed="${color === actual}" aria-label="${esc(color)}"></button>`).join('')}
    </div>
    <button class="boton boton-secundario" type="button" data-accion="color" data-sala="${esc(salaId)}" data-color="">${esc(t('pintar.original'))}</button>`;
}

export function hojaBienvenida(c) {
  return `
    <h2>${esc(t('bienvenida.titulo'))}</h2>
    <p>${esc(t('bienvenida.texto'))}</p>
    <p class="nota">${esc(t('bienvenida.horario', { horas: c.eq.horario.inauguracion.horas }))}</p>
    <form class="pila-form" data-formulario="empezar">
      <label class="etiqueta-campo">${esc(t('bienvenida.nombre'))}
        <input name="nombre" maxlength="40" placeholder="${esc(t('bienvenida.nombreEjemplo'))}" required>
      </label>
      <fieldset class="elige-sala">
        <legend>${esc(t('bienvenida.sala'))}</legend>
        ${c.listaSalas.map((s, i) => `<label class="opcion-sala" style="--color-sala:${esc(s.color)}">
          <input type="radio" name="sala" value="${esc(s.id)}" ${i === 3 ? 'checked' : ''}>
          <span><strong>${esc(s.nombre)}</strong><span class="nota">${esc(s.descripcion)}</span></span>
        </label>`).join('')}
      </fieldset>
      <button class="boton" type="submit">${esc(t('bienvenida.empezar'))}</button>
    </form>`;
}

export function hojaAusencia({ segundos, abierto, tope, visitantes, entradas, gastos, resenas = 0, terminado = null, propuesta = false, trabajos = [], c = null }) {
  const negativo = entradas.signo < 0;
  return `
    <p class="hoja-ico">${icono('luna')}</p>
    <h2>${esc(t('ausencia.titulo'))}</h2>
    <p>${esc(t('ausencia.tiempo', { tiempo: segundos }))}
      ${esc(abierto ? t('ausencia.abierto', { horas: abierto }) : t('ausencia.cerrado'))}</p>
    <p class="cifra-ausencia${negativo ? ' negativa' : ''}">${icono('entrada')}${negativo ? '−' : '+'}${dinero(entradas.abs())} <span>${esc(t('ausencia.entradas'))}</span></p>
    ${abierto ? `<p>${esc(t('ausencia.visitantes', { n: dinero(visitantes) }))}</p>` : ''}
    ${gastos.esCero() ? '' : `<p class="nota">${esc(t('ausencia.personal', { n: dinero(gastos) }))}</p>`}
    ${resenas ? `<p>${esc(t('ausencia.resenas', { n: resenas }))}</p>` : ''}
    ${terminado ? `<p>${esc(textoFinEvento(c, terminado))}</p>` : ''}
    ${propuesta ? `<p>${esc(t('ausencia.propuesta'))}</p>` : ''}
    ${trabajos.length ? `<p class="titulo-ico">${icono('obras')}${esc(t('ausencia.trabajos'))}</p>
      <ul class="lista-simple">${trabajos.map((tr) => `<li>${esc(textoTrabajoHecho(c, tr))}</li>`).join('')}</ul>` : ''}
    ${tope ? `<p class="nota">${esc(t('ausencia.tope', { horas: tope }))}</p>` : ''}
    <button class="boton" type="button" data-accion="cerrar-hoja" autofocus>${esc(t('ausencia.cobrar'))}</button>`;
}

// ── Opiniones de los visitantes ───────────────────────────────────────

/** Datos con los que se rellena el texto de una reseña o sugerencia. */
function variables(c, datos) {
  return {
    obra: datos.obra ? c.obras.get(datos.obra)?.titulo ?? '' : '',
    sala: datos.sala ? c.salas.get(datos.sala)?.nombre ?? '' : '',
    epoca: datos.epoca ? c.salas.get(datos.epoca)?.nombre ?? '' : '',
    servicio: datos.servicio ? t(`servicio.${datos.servicio}`) : '',
    evento: datos.evento ? c.eventos.get(datos.evento)?.nombre ?? '' : '',
    dia: datos.dia !== undefined ? t(`dia.${datos.dia}`) : '',
  };
}

export function textoResena(c, r) {
  const tono = r.positiva ? 'pos' : 'neg';
  if (r.factor === 'evento' || r.factor === 'prestamo') return t(`resena.${r.factor}.${tono}.${r.variante}`, variables(c, r));
  // Las quejas de servicios van por servicio, y las de horario por motivo.
  const detalle = !r.positiva && { servicios: r.servicio, horario: r.motivo }[r.factor];
  const clave = detalle ? `resena.${r.factor}.neg.${detalle}.${r.variante}` : `resena.${r.factor}.${tono}.${r.variante}`;
  return t(clave, variables(c, r));
}

function haceCuanto(fecha, ahora = Date.now()) {
  const min = Math.max(0, Math.floor((ahora - Date.parse(fecha)) / 60000));
  if (min < 1) return t('hace.ahora');
  if (min < 60) return t('hace.minutos', { n: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t('hace.horas', { n: h });
  return t('hace.dias', { n: Math.floor(h / 24) });
}

function textoSugerencia(s) {
  if (s.factor === 'servicios') return `sugerencia.servicios.${s.servicio}`;
  if (s.factor === 'horario') return `sugerencia.horario.${s.motivo}`;
  return `sugerencia.${s.factor}`;
}

/** Barra de progreso propia: verde si va bien, ámbar a medias y roja si va mal. */
function barraNivel(valor) {
  const nivel = valor >= 75 ? 'alto' : valor >= 50 ? 'medio' : 'bajo';
  return `<span class="progreso progreso-${nivel}"><span style="width:${valor}%"></span></span>`;
}

const COLORES_AVATAR = ['#8a2440', '#2c6aa0', '#2f6b3a', '#7a3fa0', '#b06a12', '#1f6f78', '#a8453f'];
/** Círculo con la inicial de quien firma, de un color que sale de su nombre. */
function avatar(autor) {
  const suma = [...autor].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return `<span class="avatar" style="--avatar:${COLORES_AVATAR[suma % COLORES_AVATAR.length]}" aria-hidden="true">${esc(autor.trim()[0] ?? '?')}</span>`;
}

export function hojaOpiniones(c, p) {
  const nota = J.valoracion(c, p);
  const factores = J.factoresValoracion(c, p);
  const multiplicador = J.multiplicadorValoracion(c, p);
  const pct = Math.round((multiplicador - 1) * 100);
  const hayObras = Object.values(p.obras).some((o) => o.sala);

  const barras = Object.keys(c.eq.valoracion.pesos).map((f) => {
    const valor = Math.round(factores[f] * 100);
    return `<li class="factor">
      <span>${esc(t(`factor.${f}`))}</span>
      <span class="factor-valor">${valor} %</span>
      ${barraNivel(valor)}
    </li>`;
  }).join('');

  const lista = hayObras ? sugerencias(c, p) : [];
  const hojas = lista.map((s) => `<li class="sugerencia">
      <p>${esc(t(textoSugerencia(s), variables(c, s)))}</p>
      <button class="boton boton-secundario boton-pequeno" type="button" data-accion="ir" data-destino="${esc(s.accion)}" data-sala="${esc(s.epoca ?? '')}">${esc(t(`sugerencia.ir.${s.accion}`))}</button>
    </li>`).join('');

  const resenas = p.opiniones.resenas.map((r) => `<li class="resena ${r.positiva ? 'resena-pos' : 'resena-neg'}">
      ${avatar(r.autor)}
      <div>
        <p class="resena-cabecera"><span class="resena-autor">${esc(r.autor)}</span><span class="nota">${esc(haceCuanto(r.fecha))}</span></p>
        <p class="estrellas" aria-label="${esc(t('opiniones.estrellasDe', { n: r.estrellas }))}">${estrellas(r.estrellas)}</p>
        <p>${esc(textoResena(c, r))}</p>
      </div>
    </li>`).join('');

  return `
    <h2>${esc(t('opiniones.titulo'))}</h2>
    <section class="nota-tarjeta">
      <p class="nota-grande">${esc(notaTexto(nota))}<span class="estrellas" aria-hidden="true">${estrellas(nota)}</span></p>
      <p class="pastilla ${pct >= 0 ? 'pastilla-bien' : 'pastilla-mal'}">${esc(hayObras
        ? t(pct >= 0 ? 'opiniones.efectoMas' : 'opiniones.efectoMenos', { pct: Math.abs(pct) })
        : t('opiniones.sinObras'))}</p>
      <p class="nota">${esc(textoPrestigio(c, p))}</p>
    </section>

    <h3>${esc(t('opiniones.factores'))}</h3>
    <ul class="factores">${barras}</ul>

    <h3 class="titulo-ico">${icono('buzon')}${esc(t('opiniones.buzon'))}</h3>
    ${hojas ? `<ul class="sugerencias">${hojas}</ul>` : `<p class="nota">${esc(t(hayObras ? 'opiniones.buzonVacio' : 'opiniones.sinObras'))}</p>`}

    <h3 class="titulo-ico">${icono('libro')}${esc(t('opiniones.libro'))}</h3>
    ${resenas ? `<ul class="resenas">${resenas}</ul>` : `<p class="nota">${esc(t('opiniones.libroVacio'))}</p>`}`;
}

// ── Dinamizador: propuestas y eventos ─────────────────────────────────

const pctAbs = (x) => Math.round(Math.abs(x) * 100);

/** «La noche de los museos» o «el préstamo de «Las Meninas»», para usar dentro de una frase. */
export function nombreProgramacion(c, item) {
  if (item.tipo === 'prestamo') return t('programacion.prestamoNombre', { obra: c.obras.get(item.obra)?.titulo ?? '' });
  return `«${c.eventos.get(item.id)?.nombre ?? item.id}»`;
}

const mayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

function duracion(ms) {
  const h = Math.max(0, Math.ceil(ms / 3600e3));
  if (h >= 24) {
    const dias = Math.floor(h / 24);
    const resto = h % 24;
    return resto ? t('tiempo.diasHoras', { d: dias, h: resto }) : t(dias === 1 ? 'tiempo.dia' : 'tiempo.dias', { n: dias });
  }
  return t('tiempo.soloHoras', { h: Math.max(1, h) });
}

const dias = (n) => t(n === 1 ? 'tiempo.dia' : 'tiempo.dias', { n });

export function textoPrestigio(c, p) {
  const puntos = p.prestigio ?? 0;
  const pct = Math.round((J.multiplicadorPrestigio(c, p) - 1) * 100);
  return t('prestigio.texto', { n: String(puntos).replace('-', '−'), efecto: `${pct >= 0 ? '+' : '−'}${Math.abs(pct)}` });
}

export function textoFinEvento(c, entrada) {
  const n = entrada.prestigio > 0 ? `+${entrada.prestigio}` : String(entrada.prestigio).replace('-', '−');
  return t('programacion.termina', { nombre: nombreProgramacion(c, entrada), resultado: t(`resultado.${entrada.resultado}`, { n }) });
}

/** Tarjeta de la vista Museo: propuesta pendiente o evento en curso (o nada). */
function tarjetaProgramacion(c, p, ahora) {
  const prog = p.programacion;
  if (prog.propuesta) {
    return `<section class="programacion programacion-propuesta">
      <p class="programacion-titulo">${icono('idea')}${esc(t('programacion.propuestaTitulo'))}</p>
      <p>${esc(mayuscula(nombreProgramacion(c, prog.propuesta)))}</p>
      <button class="boton" type="button" data-accion="ver-propuesta">${esc(t('programacion.verPropuesta'))}</button>
    </section>`;
  }
  const actual = prog.actual;
  if (!actual) return '';
  let acogida;
  if (!D.acogidaRevelada(c, p, ahora)) acogida = t('programacion.pronto');
  else {
    const resultado = D.resultadoDe(c, actual.acogida);
    const pct = pctAbs(J.efectoEvento(p));
    acogida = t(`programacion.acogida.${resultado}`, { pct });
  }
  const coste = String(c.eq.dinamizador.prestigioCancelar).replace('-', '−');
  return `<section class="programacion programacion-${D.acogidaRevelada(c, p, ahora) ? D.resultadoDe(c, actual.acogida) : 'pronto'}">
    <p class="programacion-titulo">${icono('fiesta')}${esc(mayuscula(nombreProgramacion(c, actual)))}</p>
    <p class="nota">${esc(t('programacion.quedan', { tiempo: duracion(Date.parse(actual.fin) - ahora) }))}</p>
    <p>${esc(acogida)}</p>
    <button class="boton boton-secundario" type="button" data-accion="cancelar-evento">${esc(t('programacion.cancelar', { n: coste }))}</button>
  </section>`;
}

export function hojaPropuesta(c, p) {
  const prop = p.programacion.propuesta;
  if (!prop) return `<p>${esc(t('propuesta.yaNo'))}</p>`;
  const { amplitud } = D.caracteristicas(c, prop);
  const coste = Math.abs(c.eq.dinamizador.prestigioCancelar);
  let cuerpo;
  if (prop.tipo === 'prestamo') {
    const def = c.obras.get(prop.obra);
    cuerpo = `
      <figure class="obra-grande">${imagenObra(def, 500, 'obra-grande-img')}</figure>
      <h2>${esc(t('propuesta.prestamoTitulo', { obra: def.titulo }))}</h2>
      <p class="obra-autor">${esc(def.autor)} · ${esc(anio(def.anio))} · ${etiquetaRareza(c, def.rareza)}</p>
      <p>${esc(t('propuesta.prestamoTexto', { museo: def.museoReferencia, dias: dias(prop.dias) }))}</p>`;
  } else {
    const evento = c.eventos.get(prop.id);
    cuerpo = `
      ${evento.fecha ? `<p class="pastilla pastilla-fecha">${icono('calendario')}${esc(t('propuesta.deFecha', { fecha: t(`fecha.${evento.fecha}`) }))}</p>` : ''}
      <h2>${esc(t('propuesta.eventoTitulo', { nombre: evento.nombre }))}</h2>
      <p>${esc(evento.descripcion)}</p>
      <p>${esc(t('propuesta.duracion', { dias: dias(prop.dias) }))}</p>`;
  }
  return `
    <p class="programacion-titulo">${icono('idea')}${esc(t('propuesta.intro'))}</p>
    ${cuerpo}
    <p>${esc(t('propuesta.potencial', { pct: pctAbs(amplitud) }))}</p>
    <blockquote class="cita-dinamizador">${esc(t(`propuesta.confianza.${D.confianza(c, prop)}`))}</blockquote>
    <p class="nota">${esc(t('propuesta.nota', { n: coste }))}</p>
    <p class="nota">${esc(t('propuesta.caduca', { tiempo: duracion(Date.parse(prop.caduca) - Date.now()) }))}</p>
    <div class="acciones-hoja">
      <button class="boton" type="button" data-accion="aceptar-propuesta">${esc(t('propuesta.aceptar'))}</button>
      <button class="boton boton-secundario" type="button" data-accion="rechazar-propuesta">${esc(t('propuesta.rechazar'))}</button>
    </div>`;
}

// ── Estadísticas del museo (panel lateral en pantallas anchas, hoja en el móvil) ──

const por = (x) => `×${x.toFixed(2).replace('.', ',')}`;
const conSigno = (n) => (n > 0 ? `+${n}` : String(n).replace('-', '−'));
const nivelAfluencia = (x) => (x < 0.6 ? 'poca' : x > 1.15 ? 'punta' : 'normal');

/** Tarjeta de indicador: icono, cifra grande y qué es. */
const kpi = (ico, valor, etiqueta) => `<div class="kpi">${icono(ico)}<strong>${esc(valor)}</strong><span>${esc(etiqueta)}</span></div>`;

function filas(lista) {
  return `<dl>${lista.filter(Boolean).map(([dt, dd]) => `<dt>${esc(dt)}</dt><dd>${dd}</dd>`).join('')}</dl>`;
}

export function estadisticas(c, p, ahora = Date.now()) {
  const ids = Object.keys(p.obras);
  const expuestas = ids.filter((id) => p.obras[id].sala).length;
  const huecos = p.salas.reduce((s, sala) => s + sala.huecos, 0);
  const porRareza = Object.keys(c.eq.rarezas)
    .map((r) => [r, ids.filter((id) => c.obras.get(id)?.rareza === r).length])
    .filter(([, n]) => n)
    .map(([r, n]) => `<span class="punto punto-${r}" title="${esc(c.eq.rarezas[r].nombre)}"></span>${n}`)
    .join(' ');
  const resenas = p.opiniones.resenas;
  const buenas = resenas.filter((r) => r.positiva).length;
  const historial = p.programacion.historial;
  const exitos = historial.filter((h) => h.resultado === 'exito').length;
  const dias = Math.max(1, Math.floor((ahora - Date.parse(p.creada)) / 86400e3) + 1);
  const actual = p.programacion.actual;
  const abierto = H.abierto(c, p, ahora);
  const afluencia = H.afluencia(c, p, ahora);

  return `
    <h2>${esc(t('estadisticas.titulo'))}</h2>

    <section class="estadisticas">
      <h3>${esc(t('estadisticas.ahora'))}</h3>
      <p class="estadisticas-estado ${abierto ? 'abierto' : 'cerrado'}">${esc(estadoHorario(c, p, ahora))}</p>
      <div class="kpis">
        ${kpi('personas', ritmo(J.visitantesAhora(c, p, ahora)), t('estadisticas.visitantesHora'))}
        ${kpi('entrada', conSignoRitmo(J.ingresosAhora(c, p, ahora)), t('estadisticas.entradasHora'))}
        ${kpi('estrella', notaTexto(J.valoracion(c, p)), t('estadisticas.valoracion'))}
        ${kpi('mejoras', conSigno(p.prestigio ?? 0), t('estadisticas.prestigio'))}
      </div>
      ${filas([[t('estadisticas.porVisitante'), ritmo(J.ingresoPorVisitante(c, p))]])}
      ${actual ? `<p class="estadisticas-evento">${icono('fiesta')}${esc(t('estadisticas.evento', { nombre: nombreProgramacion(c, actual) }))}</p>` : ''}
    </section>

    <section class="estadisticas">
      <h3>${esc(t('estadisticas.horario'))}</h3>
      ${filas([
        [t('estadisticas.afluencia'), abierto ? esc(t('estadisticas.afluenciaValor', { x: por(afluencia), nivel: t(`afluencia.${nivelAfluencia(afluencia)}`) })) : esc(t('estadisticas.cerrado'))],
        abierto && [t('estadisticas.publico'), esc(t(`publico.${H.publicoPrincipal(c, ahora)}`))],
        [t('estadisticas.hoy'), esc(textoHoy(c, ahora))],
        p.trabajos.length && [t('estadisticas.trabajos'), String(p.trabajos.length)],
        [t('estadisticas.horasSemana'), String(H.horasSemana(c, p))],
        [t('estadisticas.personalHora'), ritmo(J.costePersonalHora(c, p))],
      ])}
    </section>

    <section class="estadisticas">
      <h3>${esc(t('estadisticas.desglose'))}</h3>
      ${filas([
        [t('estadisticas.base'), `${ritmo(J.atractivoTotal(c, p))}/h`],
        [t('estadisticas.multMejoras'), por(J.multiplicadorVisitantes(c, p))],
        [t('estadisticas.multValoracion'), por(J.multiplicadorValoracion(c, p))],
        [t('estadisticas.multPrestigio'), por(J.multiplicadorPrestigio(c, p))],
        actual && [t('estadisticas.multEvento'), por(J.multiplicadorEvento(p))],
        [t('estadisticas.visitantesNormal'), `${ritmo(J.visitantesPorHora(c, p))}/h`],
        [t('estadisticas.multAfluencia'), abierto ? por(afluencia) : esc(t('estadisticas.cerrado'))],
      ])}
    </section>

    <section class="estadisticas">
      <h3>${esc(t('estadisticas.coleccion'))}</h3>
      ${filas([
        [t('estadisticas.obras'), `${ids.length} / ${c.listaObras.length}`],
        porRareza && [t('estadisticas.porRareza'), porRareza],
        [t('estadisticas.expuestas'), `${expuestas} / ${huecos}`],
        [t('estadisticas.almacen'), String(ids.length - expuestas)],
        [t('estadisticas.salas'), `${p.salas.length} / ${c.listaSalas.length}`],
      ])}
    </section>

    <section class="estadisticas">
      <h3>${esc(t('estadisticas.historia'))}</h3>
      ${filas([
        [t('estadisticas.dias'), String(dias)],
        [t('estadisticas.visitantes'), dinero(p.estadisticas.visitantes)],
        [t('estadisticas.entradas'), dinero(p.estadisticas.entradasGanadas)],
        [t('estadisticas.gastosPersonal'), dinero(p.estadisticas.gastosPersonal)],
        [t('estadisticas.resenas'), resenas.length ? t('estadisticas.resenasValor', { n: resenas.length, pct: Math.round((buenas / resenas.length) * 100) }) : '0'],
        [t('estadisticas.eventos'), historial.length ? t('estadisticas.eventosValor', { n: historial.length, exitos }) : '0'],
      ])}
    </section>`;
}
