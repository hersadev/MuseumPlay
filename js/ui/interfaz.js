// Controlador de la interfaz: pestañas, hojas, clics y el bucle de tiempo.

import { Gran } from '../numeros.js';
import * as J from '../juego.js';
import { t } from '../i18n.js';
import { exportarPartida, importarPartida } from '../exportar.js';
import { $, $$, mostrarFlotante, ocultarFlotante } from './util.js';
import * as V from './vistas.js';
import { crearEscena } from './escena.js';
import { recibirOpiniones, marcarLeidas } from '../opiniones.js';
import * as D from '../dinamizador.js';

const AUSENCIA_MINIMA_PARA_AVISAR = 60; // segundos
const MOTIVOS = {
  sin_entradas: 'error.sinEntradas',
  sala_llena: 'error.salaLlena',
  sala_cerrada: 'error.salaCerrada',
  evento_en_curso: 'error.eventoEnCurso',
  ya_la_tienes: 'error.prestamoComprada',
  nombre_vacio: 'error.nombreVacio',
};

/**
 * @param {object} opciones
 * @param {ReturnType<typeof J.crearContenido>} opciones.contenido
 * @param {() => object} opciones.partida       devuelve la partida actual
 * @param {(p: object) => void} opciones.reemplazar  cambia la partida (importar, borrar)
 * @param {() => void} opciones.guardar
 * @param {() => object} opciones.nueva         crea una partida nueva
 */
export function crearInterfaz({ contenido: c, partida, reemplazar, guardar, nueva }) {
  const ui = { pestana: 'museo', filtro: '', version: '', hoja: null };
  const vista = $('#vista');
  const hoja = $('#hoja');
  const cuerpoHoja = $('#hoja-cuerpo');
  const contenedorEscena = $('#escena');
  const escena = crearEscena(contenedorEscena, {
    alTocarObra: (id) => abrirHoja({ tipo: 'obra', id }),
    alTocarHueco: (sala) => abrirHoja({ tipo: 'elegir', sala }),
    alTocarBuzon: () => abrirOpiniones(),
    alTocarDinamizador: () => abrirHoja({ tipo: 'propuesta' }),
  });

  /** La escena solo se anima cuando se ve: pestaña Museo, app en primer plano y sin hoja abierta. */
  function animarEscena() {
    contenedorEscena.hidden = ui.pestana !== 'museo';
    escena.activar(ui.pestana === 'museo' && document.visibilityState === 'visible' && !ui.hoja);
  }
  document.addEventListener('visibilitychange', animarEscena);

  // ── Pintado ──────────────────────────────────────────────────────

  function pintarCabecera() {
    const cab = V.cabecera(c, partida());
    $('#nombre-museo').textContent = cab.nombre;
    $('#entradas').textContent = cab.entradas;
    $('#ritmos').textContent = cab.ritmos;
    $('#nota-estrellas').textContent = V.estrellas(cab.nota);
    $('#nota-numero').textContent = V.notaTexto(cab.nota);
    const quejas = $('#quejas');
    quejas.hidden = !cab.sinLeer;
    quejas.textContent = cab.sinLeer > 9 ? '9+' : String(cab.sinLeer);
    $('#nota-museo').setAttribute('aria-label', t('opiniones.botonCabecera', { nota: V.notaTexto(cab.nota), n: cab.sinLeer }));
  }

  function pintarVista() {
    const p = partida();
    const scroll = window.scrollY;
    if (ui.pestana === 'museo') vista.innerHTML = V.vistaMuseo(c, p);
    else if (ui.pestana === 'coleccion') vista.innerHTML = V.vistaColeccion(c, p, ui.filtro);
    else if (ui.pestana === 'mejoras') vista.innerHTML = V.vistaMejoras(c, p);
    else vista.innerHTML = V.vistaAjustes(p, ui.version);
    window.scrollTo(0, scroll);
    for (const b of $$('[data-pestana]')) b.setAttribute('aria-current', b.dataset.pestana === ui.pestana ? 'page' : 'false');
    animarEscena();
    actualizarBotones();
  }

  function pintarHoja() {
    if (!ui.hoja) return;
    const p = partida();
    const { tipo, id, sala } = ui.hoja;
    if (tipo === 'obra') cuerpoHoja.innerHTML = V.hojaObra(c, p, id);
    else if (tipo === 'elegir') cuerpoHoja.innerHTML = V.hojaElegirObra(c, p, sala);
    else if (tipo === 'pintar') cuerpoHoja.innerHTML = V.hojaPintar(c, p, sala);
    else if (tipo === 'opiniones') cuerpoHoja.innerHTML = V.hojaOpiniones(c, p);
    else if (tipo === 'propuesta') cuerpoHoja.innerHTML = V.hojaPropuesta(c, p);
    else if (tipo === 'estadisticas') cuerpoHoja.innerHTML = V.estadisticas(c, p);
    actualizarBotones();
  }

  // En pantallas anchas las estadísticas van en un panel al lado; en el móvil, en una hoja.
  const pantallaAncha = matchMedia('(min-width: 64rem)');
  const panel = $('#panel-estadisticas');

  /** Refresca las estadísticas que estén a la vista (panel lateral u hoja abierta). */
  function pintarEstadisticas() {
    if (pantallaAncha.matches && document.visibilityState === 'visible') panel.innerHTML = V.estadisticas(c, partida());
    if (ui.hoja?.tipo === 'estadisticas') pintarHoja();
  }
  pantallaAncha.addEventListener('change', () => {
    if (pantallaAncha.matches && ui.hoja?.tipo === 'estadisticas') cerrarHoja();
    pintarEstadisticas();
  });

  // El panel se pega justo debajo de la barra, que cambia de alto según el contenido.
  const barra = $('.barra');
  new ResizeObserver(() => document.documentElement.style.setProperty('--alto-barra', `${barra.offsetHeight}px`)).observe(barra);

  function pintarTodo() {
    escena.actualizar(c, partida());
    pintarCabecera();
    pintarVista();
    pintarHoja();
    pintarEstadisticas();
  }

  /** Activa o desactiva los botones con precio según las entradas que hay. */
  function actualizarBotones() {
    const entradas = partida().entradas;
    for (const b of $$('[data-coste-m]')) {
      b.disabled = entradas.menorQue(new Gran(Number(b.dataset.costeM), Number(b.dataset.costeE)));
    }
  }

  // ── Hojas ────────────────────────────────────────────────────────

  function abrirHoja(estado, html) {
    ui.hoja = estado;
    hoja.classList.toggle('sin-cerrar', estado.tipo === 'bienvenida');
    if (html) cuerpoHoja.innerHTML = html;
    else pintarHoja();
    if (!hoja.open) hoja.showModal();
    hoja.scrollTop = 0;
    animarEscena();
  }

  function cerrarHoja() {
    ui.hoja = null;
    if (hoja.open) hoja.close();
    animarEscena();
  }

  /** Abre las opiniones: al leerlas, las quejas dejan de contar como nuevas. */
  function abrirOpiniones() {
    abrirHoja({ tipo: 'opiniones' });
    marcarLeidas(partida());
    guardar();
    pintarCabecera();
  }

  hoja.addEventListener('close', () => {
    ui.hoja = null;
    animarEscena();
  });
  // Tocar fuera del contenido (en el fondo oscuro) cierra la hoja, salvo la de bienvenida.
  hoja.addEventListener('click', (e) => {
    if (e.target === hoja && ui.hoja?.tipo !== 'bienvenida') cerrarHoja();
  });
  hoja.addEventListener('cancel', (e) => {
    if (ui.hoja?.tipo === 'bienvenida') e.preventDefault();
  });

  // ── Avisos ───────────────────────────────────────────────────────

  let temporizadorAviso;
  function avisar(texto) {
    const el = $('#mensaje');
    mostrarFlotante(el, texto);
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(() => ocultarFlotante(el), 2500);
  }

  function resultado(r, exito, celebrar) {
    if (r.ok) {
      guardar();
      pintarTodo();
      if (celebrar) escena.celebrar(celebrar);
      if (exito) avisar(exito);
    } else {
      avisar(t(MOTIVOS[r.motivo] ?? 'error.generico'));
    }
    return r.ok;
  }

  // ── Acciones ─────────────────────────────────────────────────────

  const acciones = {
    opiniones: abrirOpiniones,
    estadisticas: () => abrirHoja({ tipo: 'estadisticas' }),
    'ver-propuesta': () => abrirHoja({ tipo: 'propuesta' }),
    'aceptar-propuesta': () => {
      const p = partida();
      const nombre = p.programacion.propuesta && V.nombreProgramacion(c, p.programacion.propuesta);
      const r = D.aceptarPropuesta(c, p, Date.now());
      if (r.ok) cerrarHoja();
      resultado(r, r.ok ? t('aviso.eventoEmpieza', { nombre }) : null);
      if (r.ok && J.obraPrestada(p)) escena.celebrar({ obra: J.obraPrestada(p) });
    },
    'rechazar-propuesta': () => {
      const r = D.rechazarPropuesta(c, partida(), Date.now());
      if (r.ok) cerrarHoja();
      resultado(r, t('aviso.propuestaRechazada'));
    },
    'cancelar-evento': () => {
      const p = partida();
      if (!p.programacion.actual) return;
      const n = Math.abs(c.eq.dinamizador.prestigioCancelar);
      if (!confirm(t('programacion.cancelarConfirmar', { nombre: V.nombreProgramacion(c, p.programacion.actual), n }))) return;
      const r = D.cancelarEvento(c, p, Date.now());
      resultado(r, r.ok ? V.textoFinEvento(c, r) : null);
    },
    ir: ({ destino, sala }) => {
      cerrarHoja();
      if (destino === 'coleccion') ui.filtro = sala ?? '';
      cambiarPestana(destino);
    },
    'ver-obra': ({ id }) => abrirHoja({ tipo: 'obra', id }),
    'elegir-obra': ({ sala }) => abrirHoja({ tipo: 'elegir', sala }),
    'pintar-sala': ({ sala }) => abrirHoja({ tipo: 'pintar', sala }),
    'cerrar-hoja': cerrarHoja,
    adquirir: ({ id }) => {
      const r = J.adquirir(c, partida(), id);
      if (r.ok) {
        resultado(r, r.sala
          ? t('aviso.adquiridaEnSala', { sala: c.salas.get(r.sala).corto })
          : t('aviso.adquiridaAlmacen'), { obra: id });
      } else resultado(r);
    },
    'mejorar-obra': ({ id }) => resultado(J.mejorarObra(c, partida(), id), null, { obra: id }),
    exponer: ({ id, sala }) => resultado(J.exponer(partida(), id, sala), null, { obra: id }),
    colgar: ({ id }) => {
      const sala = ui.hoja?.sala;
      if (resultado(J.exponer(partida(), id, sala), null, { obra: id }) && J.huecosLibres(partida(), sala) <= 0) cerrarHoja();
    },
    retirar: ({ id }) => resultado(J.retirar(partida(), id)),
    'abrir-sala': ({ sala }) => resultado(J.abrirSala(c, partida(), sala), t('aviso.salaAbierta', { sala: c.salas.get(sala).nombre }), { sala }),
    'ampliar-sala': ({ sala }) => resultado(J.ampliarSala(c, partida(), sala)),
    'mover-sala': ({ sala, delta }) => resultado(J.moverSala(partida(), sala, Number(delta))),
    color: ({ sala, color }) => {
      if (resultado(J.pintarSala(c, partida(), sala, color || null))) cerrarHoja();
    },
    mejorar: ({ tipo }) => resultado(J.comprarMejora(c, partida(), tipo)),
    filtrar: ({ sala }) => {
      ui.filtro = sala;
      pintarVista();
    },
    'ir-coleccion': ({ sala }) => {
      cerrarHoja();
      ui.filtro = sala;
      cambiarPestana('coleccion');
    },
    exportar: async () => {
      const area = $('#texto-exportado');
      area.value = await exportarPartida(partida());
      area.hidden = false;
      area.select();
      try {
        await navigator.clipboard.writeText(area.value);
        avisar(t('aviso.copiado'));
      } catch {
        avisar(t('aviso.seleccionado'));
      }
    },
    'borrar-partida': () => {
      if (!confirm(t('ajustes.borrarConfirmar'))) return;
      reemplazar(nueva());
      guardar();
      cambiarPestana('museo');
      bienvenida();
    },
  };

  document.addEventListener('click', (e) => {
    const pestana = e.target.closest('[data-pestana]');
    if (pestana) {
      cambiarPestana(pestana.dataset.pestana);
      return;
    }
    const el = e.target.closest('[data-accion]');
    if (!el || el.disabled) return;
    acciones[el.dataset.accion]?.(el.dataset);
  });

  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-formulario]');
    if (!form) return;
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(form));
    if (form.dataset.formulario === 'renombrar') {
      resultado(J.renombrarMuseo(partida(), datos.nombre), t('aviso.renombrado'));
    } else if (form.dataset.formulario === 'importar') {
      try {
        const importada = await importarPartida(datos.texto);
        if (!confirm(t('ajustes.importarConfirmar'))) return;
        reemplazar(importada);
        guardar();
        pintarTodo();
        avisar(t('aviso.importado'));
      } catch (error) {
        avisar(t(error.codigo === 'version_futura' ? 'guardado.versionFutura' : 'error.importar'));
      }
    } else if (form.dataset.formulario === 'empezar') {
      const p = partida();
      J.renombrarMuseo(p, datos.nombre);
      J.abrirSala(c, p, datos.sala);
      guardar();
      cerrarHoja();
      pintarTodo();
      avisar(t('aviso.bienvenida'));
    }
  });

  function cambiarPestana(nombre) {
    ui.pestana = nombre;
    pintarVista();
    window.scrollTo(0, 0);
  }

  // ── Arranque y ausencias ─────────────────────────────────────────

  function bienvenida() {
    abrirHoja({ tipo: 'bienvenida' }, V.hojaBienvenida(c));
  }

  /** Cobra el tiempo fuera (con tope) y lo cuenta si ha sido largo. */
  function cobrarAusencia(ahora = Date.now()) {
    const p = partida();
    const { contados, reales } = J.segundosAusente(c, p, ahora);
    const ganado = D.avanzarConProgramacion(c, p, { contados, reales, ahora });
    const resenas = recibirOpiniones(c, p, ganado.visitantes, { maximo: c.eq.valoracion.resenasPorAusencia, repartirEn: contados, ahora: new Date(ahora) });
    p.ultimoTick = new Date(ahora).toISOString();
    if (reales >= AUSENCIA_MINIMA_PARA_AVISAR && ganado.entradas.mayorQue(0) && !ui.hoja) {
      abrirHoja({ tipo: 'ausencia' }, V.hojaAusencia({
        segundos: duracionLegible(reales),
        tope: reales > contados ? c.eq.ausenciaMaximaHoras : 0,
        visitantes: ganado.visitantes,
        entradas: ganado.entradas,
        resenas,
        terminado: ganado.terminado,
        propuesta: ganado.propuesta,
        c,
      }));
    } else {
      avisarProgramacion(ganado);
    }
    guardar();
  }

  const duracionLegible = (s) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h ? t('tiempo.horas', { h, m }) : t('tiempo.minutos', { m: Math.max(1, m) });
  };

  // El bucle avanza por tiempo real. Si la pestaña se congela (móvil en segundo plano),
  // el salto se trata como una ausencia, con su tope.
  let ultimo = Date.now();
  let acogidaVista = false;

  /** Avisa de lo que ha hecho el dinamizador: un evento que acaba o una propuesta nueva. */
  function avisarProgramacion({ terminado, propuesta }) {
    if (terminado) avisar(V.textoFinEvento(c, terminado));
    else if (propuesta) avisar(t('aviso.dinamizador'));
  }

  function bucle() {
    const ahora = Date.now();
    const segundos = (ahora - ultimo) / 1000;
    ultimo = ahora;
    if (segundos > 5) {
      cobrarAusencia(ahora);
      pintarTodo();
    } else {
      const cambios = D.avanzarConProgramacion(c, partida(), { contados: segundos, ahora });
      const { visitantes } = cambios;
      const revelada = D.acogidaRevelada(c, partida(), ahora);
      if (cambios.terminado || cambios.propuesta || cambios.caducada || revelada !== acogidaVista) {
        acogidaVista = revelada;
        guardar();
        pintarTodo();
        avisarProgramacion(cambios);
      }
      if (recibirOpiniones(c, partida(), visitantes, { maximo: 1, ahora: new Date(ahora) }) && ui.hoja?.tipo === 'opiniones') {
        marcarLeidas(partida());
      }
      partida().ultimoTick = new Date(ahora).toISOString();
    }
    pintarCabecera();
    requestAnimationFrame(bucle);
  }

  return {
    iniciar() {
      cobrarAusencia();
      pintarTodo();
      if (!partida().salas.length) bienvenida();
      ultimo = Date.now();
      requestAnimationFrame(bucle);
      setInterval(actualizarBotones, 500);
      setInterval(pintarEstadisticas, 1000);
    },
    ponerVersion(version) {
      ui.version = version;
      if (ui.pestana === 'ajustes') pintarVista();
    },
    avisar,
  };
}
