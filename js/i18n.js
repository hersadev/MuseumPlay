// Textos de la interfaz. Hoy solo español; para traducir, añade i18n/<idioma>.json.

let textos = {};

export async function cargarTextos(idioma = 'es') {
  const respuesta = await fetch(`i18n/${idioma}.json`);
  if (!respuesta.ok) throw new Error(`No se pudieron cargar los textos (${respuesta.status})`);
  textos = await respuesta.json();
}

/** t('pie.version', { version: '0.1' }) → "Versión 0.1". Si falta la clave, devuelve la clave. */
export function t(clave, variables = {}) {
  const plantilla = textos[clave] ?? clave;
  return plantilla.replace(/\{(\w+)\}/g, (_, nombre) => String(variables[nombre] ?? `{${nombre}}`));
}

/** Rellena los elementos con data-i18n="clave". */
export function aplicarTextos(raiz = document) {
  for (const el of raiz.querySelectorAll('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n);
  }
}
