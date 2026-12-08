// Utilidades pequeñas para pintar la interfaz.

import { formatear } from '../numeros.js';

export const $ = (selector, raiz = document) => raiz.querySelector(selector);
export const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Escapa texto para meterlo en HTML. Todo lo que venga del jugador pasa por aquí. */
export const esc = (texto) => String(texto ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** Atributos para que los botones se activen solos cuando haya entradas suficientes. */
export function attrsCoste(coste) {
  if (!coste) return 'disabled';
  return `data-coste-m="${coste.m}" data-coste-e="${coste.e}"`;
}

export const dinero = (x) => formatear(x);
export const ritmo = (x) => formatear(x, { decimales: 1 });

/** Miniatura más pequeña de Commons (las URL de miniatura llevan "/500px-"). */
export function miniatura(url, ancho = 250) {
  return url ? url.replace(/\/500px-/, `/${ancho}px-`) : '';
}

/**
 * Muestra un aviso flotante. Con popover queda por encima de las hojas abiertas
 * (que van en la capa superior); sin popover, se muestra de forma normal.
 */
export function mostrarFlotante(el, texto) {
  el.textContent = texto;
  el.hidden = false;
  if (el.showPopover) {
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
  }
}

export function ocultarFlotante(el) {
  if (el.hidePopover && el.matches(':popover-open')) el.hidePopover();
  el.hidden = true;
}

export function anio(n) {
  return n < 0 ? `${-n} a. C.` : String(n);
}
