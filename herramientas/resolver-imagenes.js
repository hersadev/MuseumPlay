// Completa la imagen de cada obra de data/obras.json a partir de Wikidata y Wikimedia Commons.
//
//   npm run imagenes            → resuelve solo las obras sin imagen
//   npm run imagenes -- --todas → vuelve a resolverlas todas
//
// Para cada obra busca su elemento en Wikidata (o usa el campo "wikidata" si ya está),
// toma la imagen oficial (propiedad P18) y pide a Commons la miniatura, la licencia y
// el autor de la foto. Imprime un informe para revisar a mano lo que ha elegido:
// si una obra sale mal, pon a mano su "wikidata": "Q…" y vuelve a ejecutarlo.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const RUTA = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'obras.json');
const AGENTE = 'MiMuseoCatalogo/0.1 (herramienta de catálogo de un juego; sin datos personales)';
const ANCHO_MINIATURA = 500;
// Wikimedia limita a los clientes anónimos: mejor ir despacio que acumular errores 429.
const PAUSA_MS = 1000;
const REINTENTOS = 6;

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(base, parametros) {
  const url = new URL(base);
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', maxlag: '5', ...parametros })) {
    url.searchParams.set(k, v);
  }
  for (let intento = 1; ; intento++) {
    const respuesta = await fetch(url, { headers: { 'User-Agent': AGENTE } });
    const datos = respuesta.ok ? await respuesta.json() : null;
    // Los límites llegan como 429 o como un 200 con { error: { code } } (maxlag, ratelimited, buscador ocupado).
    const limitado = !respuesta.ok || ['maxlag', 'ratelimited', 'cirrussearch-too-busy-error'].includes(datos?.error?.code);
    if (!limitado) {
      if (datos.error) throw new Error(`${datos.error.code}: ${datos.error.info}`);
      await pausa(PAUSA_MS);
      return datos;
    }
    if (intento >= REINTENTOS || (!respuesta.ok && ![429, 500, 502, 503, 504].includes(respuesta.status))) {
      throw new Error(`${respuesta.status} ${datos?.error?.code ?? ''} en ${url}`);
    }
    const espera = Number(respuesta.headers.get('retry-after')) || 5 * 2 ** (intento - 1);
    await pausa(espera * 1000);
  }
}

const wikidata = (p) => api('https://www.wikidata.org/w/api.php', p);
const commons = (p) => api('https://commons.wikimedia.org/w/api.php', p);

const normalizar = (s = '') =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const palabras = (s) => normalizar(s).split(' ').filter((p) => p.length > 3);
const coincide = (a, b) => palabras(a).some((p) => normalizar(b).includes(p));

async function entidades(ids, props = 'claims|labels|descriptions') {
  const resultado = {};
  for (let i = 0; i < ids.length; i += 50) {
    const datos = await wikidata({
      action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props, languages: 'es|en',
    });
    Object.assign(resultado, datos.entities);
  }
  return resultado;
}

const etiqueta = (e) => e?.labels?.es?.value ?? e?.labels?.en?.value ?? '';
const valores = (e, prop) =>
  (e?.claims?.[prop] ?? []).map((c) => c.mainsnak?.datavalue?.value).filter(Boolean);

// Los autores anónimos o de taller no ayudan a buscar ni a puntuar.
const autorConocido = (autor = '') => (/^(anónimo|taller|maestro de)/i.test(autor) ? '' : autor);

async function candidatos(obra) {
  const ids = new Set();
  const porEtiqueta = await wikidata({
    action: 'wbsearchentities', search: obra.titulo, language: 'es', uselang: 'es', limit: '7',
  });
  porEtiqueta.search.forEach((r) => ids.add(r.id));
  // "busqueda" (opcional en la obra) afina la búsqueda de texto libre cuando el título es ambiguo.
  const consulta = obra.busqueda ?? `${obra.titulo} ${autorConocido(obra.autor)}`.trim();
  const textoLibre = await wikidata({
    action: 'query', list: 'search', srsearch: consulta, srlimit: '7',
  });
  textoLibre.query.search.forEach((r) => ids.add(r.title));
  return [...ids];
}

/** Elige el elemento de Wikidata que mejor encaja con la obra. */
async function elegir(obra) {
  const ids = await candidatos(obra);
  if (!ids.length) return null;
  const ents = await entidades(ids);
  const relacionados = new Set();
  for (const e of Object.values(ents)) {
    for (const v of [...valores(e, 'P170'), ...valores(e, 'P195'), ...valores(e, 'P276')]) relacionados.add(v.id);
  }
  const nombres = relacionados.size ? await entidades([...relacionados], 'labels') : {};

  let mejor = null;
  for (const id of ids) {
    const e = ents[id];
    if (!e || !valores(e, 'P18').length) continue;
    const creadores = valores(e, 'P170').map((v) => etiqueta(nombres[v.id]));
    const lugares = [...valores(e, 'P195'), ...valores(e, 'P276')].map((v) => etiqueta(nombres[v.id]));
    let puntos = 3;
    if (normalizar(etiqueta(e)) === normalizar(obra.titulo)) puntos += 2;
    else if (coincide(obra.titulo, etiqueta(e))) puntos += 1;
    if (autorConocido(obra.autor) && creadores.some((c) => coincide(obra.autor, c))) puntos += 4;
    if (obra.museoReferencia && lugares.some((l) => coincide(obra.museoReferencia, l))) puntos += 2;
    if (!mejor || puntos > mejor.puntos) {
      mejor = { id, puntos, entidad: e, creadores, lugares };
    }
  }
  return mejor;
}

// Commons añade parámetros de seguimiento (utm_…) a las miniaturas: no hacen falta.
function sinParametros(url) {
  const u = new URL(url);
  u.search = '';
  return u.toString();
}

const sinHtml = (s = '') => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

async function imagenDeCommons(archivo) {
  const datos = await commons({
    action: 'query', titles: `File:${archivo}`, prop: 'imageinfo',
    iiprop: 'url|extmetadata', iiurlwidth: String(ANCHO_MINIATURA),
  });
  const info = datos.query.pages[0]?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  return {
    archivo,
    url: sinParametros(info.thumburl ?? info.url),
    pagina: info.descriptionurl,
    fuente: 'Wikimedia Commons',
    licencia: sinHtml(meta.LicenseShortName?.value) || 'Desconocida',
    autorImagen: sinHtml(meta.Artist?.value).slice(0, 160),
  };
}

async function principal() {
  const todas = process.argv.includes('--todas');
  const obras = JSON.parse(readFileSync(RUTA, 'utf8'));
  const informe = [];

  for (const obra of obras) {
    if (obra.imagen && !todas) continue;
    try {
      let qid = obra.wikidata;
      let detalle = '(fijado a mano)';
      let archivo;
      if (qid) {
        const e = (await entidades([qid]))[qid];
        archivo = valores(e, 'P18')[0];
      } else {
        const eleccion = await elegir(obra);
        if (!eleccion) {
          informe.push(`✗ ${obra.id}: sin candidatos con imagen`);
          continue;
        }
        qid = eleccion.id;
        archivo = valores(eleccion.entidad, 'P18')[0];
        detalle = `«${etiqueta(eleccion.entidad)}» · ${eleccion.creadores.join(', ') || '—'} · ${eleccion.lugares.join(', ') || '—'} · ${eleccion.puntos} ptos`;
      }
      const imagen = archivo && (await imagenDeCommons(archivo));
      if (!imagen) {
        informe.push(`✗ ${obra.id}: ${qid} sin imagen en Commons`);
        continue;
      }
      obra.wikidata = qid;
      obra.imagen = imagen;
      informe.push(`✓ ${obra.id} → ${qid} ${detalle} · ${imagen.licencia}`);
      writeFileSync(RUTA, `${JSON.stringify(obras, null, 2)}\n`); // guarda a cada paso por si se corta
    } catch (error) {
      informe.push(`✗ ${obra.id}: ${error.message}`);
    }
    console.log(informe.at(-1));
  }

  const fallos = informe.filter((l) => l.startsWith('✗')).length;
  console.log(`\nResueltas ${informe.length - fallos} · fallidas ${fallos}`);
}

principal();
