// Plantillas HTML de cada pantalla. Solo leen el estado: los clics llevan data-accion
// y los resuelve interfaz.js.

import * as J from '../juego.js';
import { sugerencias } from '../opiniones.js';
import { t } from '../i18n.js';
import { esc, attrsCoste, dinero, ritmo, miniatura, anio } from './util.js';

const ORDEN_RAREZA = { legendaria: 0, epica: 1, rara: 2, comun: 3 };

// ── Piezas comunes ────────────────────────────────────────────────────

function imagenObra(def, ancho = 250, clase = 'obra-img') {
  if (!def.imagen) return `<div class="${clase} obra-img-vacia" aria-hidden="true">${esc(def.titulo[0])}</div>`;
  return `<img class="${clase}" src="${esc(miniatura(def.imagen.url, ancho))}" alt="${esc(def.titulo)}" loading="lazy" decoding="async">`;
}

const etiquetaRareza = (c, r) => `<span class="rareza rareza-${r}">${esc(c.eq.rarezas[r].nombre)}</span>`;

function botonCoste(accion, texto, coste, extra = '') {
  return `<button class="boton boton-coste" type="button" data-accion="${accion}" ${extra} ${attrsCoste(coste)}>
    <span>${esc(texto)}</span>${coste ? `<span class="precio">${dinero(coste)}</span>` : ''}
  </button>`;
}

function fichaMini(c, p, id, { accion = 'ver-obra', detalle = '' } = {}) {
  const def = c.obras.get(id);
  const enSuSala = p.obras[id]?.sala && p.obras[id].sala === def.sala;
  return `<button class="ficha-mini" type="button" data-accion="${accion}" data-id="${esc(id)}">
    ${imagenObra(def)}
    <span class="ficha-mini-titulo">${esc(def.titulo)}</span>
    <span class="ficha-mini-pie">
      <span class="punto punto-${def.rareza}" title="${esc(c.eq.rarezas[def.rareza].nombre)}"></span>
      ${enSuSala ? `<span class="ambientada" title="${esc(t('obra.ambientada'))}">★</span>` : ''}
      ${detalle}
    </span>
  </button>`;
}

// ── Cabecera ──────────────────────────────────────────────────────────

export function cabecera(c, p) {
  return {
    nombre: p.museo.nombre,
    entradas: dinero(p.entradas),
    ritmos: t('cabecera.ritmos', {
      visitantes: ritmo(J.visitantesPorHora(c, p)),
      entradas: ritmo(J.ingresosPorHora(c, p)),
    }),
    nota: J.valoracion(c, p),
    sinLeer: p.opiniones.sinLeer,
  };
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
  const libres = sala.huecos - ids.length;
  const costeAmpliar = J.costeAmpliarSala(c, p, sala.id);
  const huecos = [
    ...ids.map((id) => fichaMini(c, p, id)),
    ...Array.from({ length: libres }, () =>
      `<button class="hueco" type="button" data-accion="elegir-obra" data-sala="${esc(sala.id)}" aria-label="${esc(t('sala.huecoLibre'))}">+</button>`),
  ].join('');

  return `<section class="sala" style="--color-sala:${esc(J.colorDeSala(c, p, sala.id))}">
    <header class="sala-cabecera">
      <div>
        <h2>${esc(def.nombre)}</h2>
        <p class="sala-sub">${esc(def.periodo)} · ${t('sala.ocupacion', { usadas: ids.length, total: sala.huecos })}</p>
      </div>
      <div class="sala-controles">
        <button class="icono" type="button" data-accion="mover-sala" data-sala="${esc(sala.id)}" data-delta="-1" ${indice === 0 ? 'disabled' : ''} aria-label="${esc(t('sala.subir'))}">↑</button>
        <button class="icono" type="button" data-accion="mover-sala" data-sala="${esc(sala.id)}" data-delta="1" ${indice === p.salas.length - 1 ? 'disabled' : ''} aria-label="${esc(t('sala.bajar'))}">↓</button>
        <button class="icono" type="button" data-accion="pintar-sala" data-sala="${esc(sala.id)}" aria-label="${esc(t('sala.pintar'))}">🎨</button>
      </div>
    </header>
    <div class="rejilla">${huecos}</div>
    ${costeAmpliar ? botonCoste('ampliar-sala', t('sala.ampliar'), costeAmpliar, `data-sala="${esc(sala.id)}"`) : `<p class="nota">${esc(t('sala.alMaximo'))}</p>`}
  </section>`;
}

export function vistaMuseo(c, p) {
  const almacen = J.obrasEnAlmacen(p);
  const cerradas = c.listaSalas.filter((s) => !J.salaDeLaPartida(p, s.id));
  const costeAbrir = J.costeAbrirSala(c, p);

  return `
    ${p.salas.map((s, i) => tarjetaSala(c, p, s, i)).join('')}

    ${almacen.length ? `<section class="bloque">
      <h2>${esc(t('almacen.titulo', { n: almacen.length }))}</h2>
      <p class="nota">${esc(t('almacen.nota'))}</p>
      <div class="rejilla">${almacen.map((id) => fichaMini(c, p, id)).join('')}</div>
    </section>` : ''}

    ${cerradas.length ? `<section class="bloque">
      <h2>${esc(t('salas.porAbrir'))}</h2>
      <p class="nota">${esc(t('salas.notaOrden'))}</p>
      ${cerradas.map((s) => `<article class="sala-cerrada" style="--color-sala:${esc(s.color)}">
        <h3>${esc(s.nombre)}</h3>
        <p class="sala-sub">${esc(s.periodo)}</p>
        <p>${esc(s.descripcion)}</p>
        ${botonCoste('abrir-sala', t('salas.abrir'), costeAbrir, `data-sala="${esc(s.id)}"`)}
      </article>`).join('')}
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

  const filas = obras.map((def) => {
    const tiene = J.tieneObra(p, def.id);
    const estado = tiene
      ? `<span class="estado-obra">${esc(p.obras[def.id].sala ? t('coleccion.enSala', { sala: c.salas.get(p.obras[def.id].sala).corto }) : t('coleccion.enAlmacen'))}</span>`
      : botonCoste('adquirir', t('coleccion.adquirir'), J.costeAdquirir(c, p, def.id), `data-id="${esc(def.id)}"`);
    return `<li class="fila-obra${tiene ? ' tenida' : ''}">
      <button class="fila-obra-info" type="button" data-accion="ver-obra" data-id="${esc(def.id)}">
        ${imagenObra(def, 250, 'fila-obra-img')}
        <span>
          <strong>${esc(def.titulo)}</strong>
          <span class="fila-obra-autor">${esc(def.autor)} · ${esc(anio(def.anio))}</span>
          ${etiquetaRareza(c, def.rareza)}
        </span>
      </button>
      ${estado}
    </li>`;
  }).join('');

  return `
    <p class="nota">${esc(t('coleccion.resumen', { tenidas, total: c.listaObras.length }))}</p>
    <div class="chips" role="group" aria-label="${esc(t('coleccion.filtro'))}">${chips}</div>
    <ul class="lista-obras">${filas}</ul>`;
}

// ── Mejoras ───────────────────────────────────────────────────────────

function tarjetaMejora(c, p, tipo, { nivel, efecto, actual }) {
  return `<article class="mejora">
    <div>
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
    })}

    <section class="bloque estadisticas">
      <h2>${esc(t('estadisticas.titulo'))}</h2>
      <dl>
        <dt>${esc(t('estadisticas.visitantes'))}</dt><dd>${dinero(p.estadisticas.visitantes)}</dd>
        <dt>${esc(t('estadisticas.entradas'))}</dt><dd>${dinero(p.estadisticas.entradasGanadas)}</dd>
        <dt>${esc(t('estadisticas.obras'))}</dt><dd>${Object.keys(p.obras).length} / ${c.listaObras.length}</dd>
      </dl>
    </section>`;
}

// ── Ajustes ───────────────────────────────────────────────────────────

export function vistaAjustes(p, version) {
  return `
    <section class="bloque">
      <h2>${esc(t('ajustes.nombre'))}</h2>
      <form class="fila-form" data-formulario="renombrar">
        <input name="nombre" maxlength="40" value="${esc(p.museo.nombre)}" aria-label="${esc(t('ajustes.nombre'))}" required>
        <button class="boton" type="submit">${esc(t('ajustes.guardar'))}</button>
      </form>
    </section>

    <section class="bloque">
      <h2>${esc(t('ajustes.copia'))}</h2>
      <p class="nota">${esc(t('ajustes.copiaNota'))}</p>
      <button class="boton boton-secundario" type="button" data-accion="exportar">${esc(t('ajustes.exportar'))}</button>
      <textarea id="texto-exportado" class="texto-copia" readonly hidden aria-label="${esc(t('ajustes.exportar'))}"></textarea>
      <form class="pila-form" data-formulario="importar">
        <textarea name="texto" class="texto-copia" placeholder="MIMUSEO1.…" aria-label="${esc(t('ajustes.importar'))}" required></textarea>
        <button class="boton boton-secundario" type="submit">${esc(t('ajustes.importar'))}</button>
      </form>
    </section>

    <section class="bloque">
      <h2>${esc(t('ajustes.creditos'))}</h2>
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
    acciones = botonCoste('adquirir', t('coleccion.adquirir'), J.costeAdquirir(c, p, id), `data-id="${esc(id)}"`);
  } else {
    const destinos = p.salas
      .filter((s) => s.id !== estado.sala && J.huecosLibres(p, s.id) > 0)
      .map((s) => `<button class="boton boton-secundario" type="button" data-accion="exponer" data-id="${esc(id)}" data-sala="${esc(s.id)}">
        ${esc(c.salas.get(s.id).corto)}${s.id === def.sala ? ' ★' : ''} · +${ritmo(J.atractivoEn(c, p, id, s.id) * J.multiplicadorVisitantes(c, p))}/h
      </button>`).join('');
    acciones = `
      <p class="nota">${esc(estado.sala
        ? t('obra.expuesta', { sala: c.salas.get(estado.sala).nombre, visitantes: ritmo(J.atractivoObra(c, p, id) * J.multiplicadorVisitantes(c, p)) })
        : t('obra.enAlmacen'))}</p>
      ${botonCoste('mejorar-obra', t('obra.mejorar', { nivel: estado.nivel + 1 }), J.costeMejorarObra(c, p, id), `data-id="${esc(id)}"`)}
      ${destinos ? `<p class="nota">${esc(estado.sala ? t('obra.moverA') : t('obra.exponerEn'))}</p><div class="destinos">${destinos}</div>` : ''}
      ${estado.sala ? `<button class="boton boton-secundario" type="button" data-accion="retirar" data-id="${esc(id)}">${esc(t('obra.retirar'))}</button>` : ''}`;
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
    ${otras.length ? `<h3>${esc(t('elegir.otras'))}</h3>${rejilla(otras)}` : ''}
    <button class="boton boton-secundario" type="button" data-accion="ir-coleccion" data-sala="${esc(salaId)}">${esc(t('elegir.irColeccion'))}</button>`;
}

export function hojaPintar(c, p, salaId) {
  const actual = J.colorDeSala(c, p, salaId);
  return `
    <h2>${esc(t('pintar.titulo', { sala: c.salas.get(salaId).nombre }))}</h2>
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

export function hojaAusencia({ segundos, tope, visitantes, entradas, resenas = 0 }) {
  return `
    <h2>${esc(t('ausencia.titulo'))}</h2>
    <p>${esc(t('ausencia.tiempo', { tiempo: segundos }))}</p>
    <p class="cifra-ausencia">+${dinero(entradas)} <span>${esc(t('ausencia.entradas'))}</span></p>
    <p>${esc(t('ausencia.visitantes', { n: dinero(visitantes) }))}</p>
    ${resenas ? `<p>${esc(t('ausencia.resenas', { n: resenas }))}</p>` : ''}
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
  };
}

export function textoResena(c, r) {
  const tono = r.positiva ? 'pos' : 'neg';
  const clave = r.factor === 'servicios' && !r.positiva
    ? `resena.servicios.neg.${r.servicio}.${r.variante}`
    : `resena.${r.factor}.${tono}.${r.variante}`;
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
      <meter min="0" max="100" low="50" high="75" optimum="100" value="${valor}"></meter>
      <span class="factor-valor">${valor} %</span>
    </li>`;
  }).join('');

  const lista = hayObras ? sugerencias(c, p) : [];
  const hojas = lista.map((s) => `<li class="sugerencia">
      <p>${esc(t(s.factor === 'servicios' ? `sugerencia.servicios.${s.servicio}` : `sugerencia.${s.factor}`, variables(c, s)))}</p>
      <button class="boton boton-secundario" type="button" data-accion="ir" data-destino="${esc(s.accion)}" data-sala="${esc(s.epoca ?? '')}">${esc(t(`sugerencia.ir.${s.accion}`))}</button>
    </li>`).join('');

  const resenas = p.opiniones.resenas.map((r) => `<li class="resena ${r.positiva ? 'resena-pos' : 'resena-neg'}">
      <p class="resena-cabecera"><span class="estrellas" aria-label="${esc(t('opiniones.estrellasDe', { n: r.estrellas }))}">${estrellas(r.estrellas)}</span>
        <span class="nota">${esc(r.autor)} · ${esc(haceCuanto(r.fecha))}</span></p>
      <p>${esc(textoResena(c, r))}</p>
    </li>`).join('');

  return `
    <h2>${esc(t('opiniones.titulo'))}</h2>
    <p class="nota-grande"><span class="estrellas" aria-hidden="true">${estrellas(nota)}</span> ${esc(notaTexto(nota))}</p>
    <p class="nota">${esc(hayObras
      ? t(pct >= 0 ? 'opiniones.efectoMas' : 'opiniones.efectoMenos', { pct: Math.abs(pct) })
      : t('opiniones.sinObras'))}</p>

    <h3>${esc(t('opiniones.factores'))}</h3>
    <ul class="factores">${barras}</ul>

    <h3>${esc(t('opiniones.buzon'))}</h3>
    ${hojas ? `<ul class="sugerencias">${hojas}</ul>` : `<p class="nota">${esc(t(hayObras ? 'opiniones.buzonVacio' : 'opiniones.sinObras'))}</p>`}

    <h3>${esc(t('opiniones.libro'))}</h3>
    ${resenas ? `<ul class="resenas">${resenas}</ul>` : `<p class="nota">${esc(t('opiniones.libroVacio'))}</p>`}`;
}
