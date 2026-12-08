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
import { avanzarTiempo } from '../tiempo.js';
import * as H from '../horario.js';
import * as T from '../trabajos.js';

const AUSENCIA_MINIMA_PARA_AVISAR = 60; // segundos
const MOTIVOS = {
  sin_entradas: 'error.sinEntradas',
  sala_llena: 'error.salaLlena',
  sala_cerrada: 'error.salaCerrada',
  evento_en_curso: 'error.eventoEnCurso',
  ya_la_tienes: 'error.prestamoComprada',
  nombre_vacio: 'error.nombreVacio',
  horario_sin_dias: 'error.horarioSinDias',
  horario_no_valido: 'error.horarioNoValido',
  ya_en_obras: 'error.yaEnObras',
  sala_al_maximo: 'sala.alMaximo',
  sin_trabajos: 'error.sinTrabajos',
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
  const barra = $('.barra');
  const escena = crearEscena(contenedorEscena, {
    alTocarObra: (id) => abrirHoja({ tipo: 'obra', id }),
    alTocarHueco: (sala) => abrirHoja({ tipo: 'elegir', sala }),
    alTocarBuzon: () => acciones.opiniones(),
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
    barra.classList.toggle('barra-cerrado', !cab.abierto);
    $('#nombre-museo').textContent = cab.nombre;
    $('#entradas').textContent = cab.entradas;
    $('#ritmos').textContent = cab.ritmos;
    $('#ritmos').title = cab.estado;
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

  // En pantallas anchas las estadísticas van en un panel a la izquierda y las opiniones en otro
  // a la derecha; en el móvil, cada cosa en su hoja.
  const pantallaAncha = matchMedia('(min-width: 64rem)');
  const panelEstadisticas = $('#panel-estadisticas');
  const panelOpiniones = $('#panel-opiniones');
  const TIPOS_EN_PANEL = ['estadisticas', 'opiniones'];

  /** Solo se reescribe un panel si su contenido cambia: así no se pierden clics ni la selección. */
  function rellenar(el, html) {
    if (el.dataset.html !== html) {
      el.innerHTML = html;
      el.dataset.html = html;
    }
  }

  /** Refresca los paneles y la hoja de estadísticas que estén a la vista. */
  function pintarPaneles() {
    if (pantallaAncha.matches && document.visibilityState === 'visible') {
      rellenar(panelEstadisticas, V.estadisticas(c, partida()));
      rellenar(panelOpiniones, V.hojaOpiniones(c, partida()));
    }
    if (ui.hoja?.tipo === 'estadisticas') pintarHoja();
  }
  pantallaAncha.addEventListener('change', () => {
    if (pantallaAncha.matches && TIPOS_EN_PANEL.includes(ui.hoja?.tipo)) cerrarHoja();
    pintarPaneles();
  });
  // En el panel, las quejas se dan por leídas en cuanto se pasa por encima.
  panelOpiniones.addEventListener('pointerenter', () => leerOpiniones());

  // Los paneles se pegan justo debajo de la barra, que cambia de alto según el contenido.
  new ResizeObserver(() => document.documentElement.style.setProperty('--alto-barra', `${barra.offsetHeight}px`)).observe(barra);

  function pintarTodo() {
    escena.actualizar(c, partida());
    pintarCabecera();
    pintarVista();
    pintarHoja();
    pintarPaneles();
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

  /** Al leer las opiniones, las quejas dejan de contar como nuevas. */
  function leerOpiniones() {
    if (!partida().opiniones.sinLeer) return;
    marcarLeidas(partida());
    guardar();
    pintarCabecera();
  }

  /** En el móvil abre la hoja de opiniones; en pantalla ancha lleva al panel de la derecha. */
  function abrirOpiniones() {
    if (pantallaAncha.matches) {
      panelOpiniones.scrollTo({ top: 0, behavior: 'smooth' });
      panelOpiniones.classList.remove('destacado');
      void panelOpiniones.offsetWidth; // reinicia la animación
      panelOpiniones.classList.add('destacado');
    } else {
      abrirHoja({ tipo: 'opiniones' });
    }
    leerOpiniones();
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

  /**
   * Resultado de algo que puede hacerse ya (colgar desde el almacén) o encargarse para cuando
   * el museo cierre (trasladar, descolgar, pintar, ampliar): avisa de cuándo estará hecho.
   */
  function encargo(r, { inmediato = null, celebrar = null } = {}) {
    if (r.ok && r.encargado) {
      const trabajo = partida().trabajos.at(-1);
      return resultado(r, t('aviso.encargado', { fin: V.textoFinTrabajo(c, partida(), trabajo.horas) }));
    }
    return resultado(r, inmediato, celebrar);
  }

  // ── Acciones ─────────────────────────────────────────────────────

  const acciones = {
    opiniones: abrirOpiniones,
    estadisticas: () => {
      if (pantallaAncha.matches) panelEstadisticas.scrollTo({ top: 0, behavior: 'smooth' });
      else abrirHoja({ tipo: 'estadisticas' });
    },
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
    exponer: ({ id, sala }) => encargo(T.moverObra(c, partida(), id, sala), { celebrar: { obra: id } }),
    colgar: ({ id }) => {
      const sala = ui.hoja?.sala;
      if (encargo(T.moverObra(c, partida(), id, sala), { celebrar: { obra: id } }) && J.huecosLibres(partida(), sala) <= 0) cerrarHoja();
    },
    retirar: ({ id }) => encargo(T.descolgarObra(c, partida(), id)),
    'cancelar-trabajo': ({ id }) => resultado(T.cancelarTrabajo(c, partida(), id), t('aviso.trabajoAnulado')),
    'cerrar-obras': () => {
      const p = partida();
      const ahora = Date.now();
      if (!confirm(t('trabajos.cerrarConfirmar', { horas: Math.ceil(T.horasPendientes(p)) }))) return;
      resultado(T.cerrarPorObras(c, p, ahora), t('aviso.cerradoObras', { estado: V.estadoHorario(c, p, ahora) }));
    },
    reabrir: () => resultado(T.reabrir(partida(), Date.now()), t('aviso.reabierto')),
    'abrir-sala': ({ sala }) => resultado(J.abrirSala(c, partida(), sala), t('aviso.salaAbierta', { sala: c.salas.get(sala).nombre }), { sala }),
    'ampliar-sala': ({ sala }) => encargo(T.ampliarSala(c, partida(), sala)),
    'mover-sala': ({ sala, delta }) => resultado(J.moverSala(partida(), sala, Number(delta))),
    color: ({ sala, color }) => {
      if (encargo(T.pintarSala(c, partida(), sala, color || null))) cerrarHoja();
    },
    mejorar: ({ tipo }) => resultado(J.comprarMejora(c, partida(), tipo)),
    // Copia el horario del primer día abierto (de lunes a domingo) a todos los días abiertos.
    'horario-igualar': () => {
      const { dias } = partida().horario;
      const modelo = dias[H.DIAS_SEMANA.find((d) => dias[d])];
      aplicarHorario(dias.map((d) => (d ? { ...modelo } : null)));
    },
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
      H.inaugurar(c, p, Date.now());
      guardar();
      cerrarHoja();
      pintarTodo();
      avisar(t('aviso.bienvenida'));
    }
  });

  /** Aplica un horario de siete días (0 = domingo; null si cierra) y avisa si no vale. */
  function aplicarHorario(dias) {
    const r = H.cambiarHorario(c, partida(), dias);
    if (r.ok) resultado(r, t('aviso.horario'));
    else {
      avisar(r.motivo === 'horario_corto'
        ? t('error.horarioCorto', { dia: t(`dia.${r.dia}`), n: c.eq.horario.horasMinimas })
        : t(MOTIVOS[r.motivo] ?? 'error.generico'));
      pintarVista(); // vuelve a mostrar el horario que sigue vigente
    }
  }

  // El horario se aplica en cuanto se toca un desplegable o un día.
  document.addEventListener('change', (e) => {
    const form = e.target.closest('[data-formulario="horario"]');
    if (!form) return;
    const datos = new FormData(form);
    aplicarHorario(Array.from({ length: 7 }, (_, d) => (datos.has(`abierto-${d}`)
      ? { abre: datos.get(`abre-${d}`), cierra: datos.get(`cierra-${d}`) }
      : null)));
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

  /** Cobra las horas abiertas del tiempo fuera (con tope) y lo cuenta si ha sido largo. */
  function cobrarAusencia(ahora = Date.now()) {
    const p = partida();
    const { desde, reales, recortado } = J.ventanaAusencia(c, p, ahora);
    const ganado = avanzarTiempo(c, p, { desde, ahora });
    const resenas = recibirOpiniones(c, p, ganado.visitantes, { maximo: c.eq.valoracion.resenasPorAusencia, repartirEn: (ahora - desde) / 1000, ahora: new Date(ahora) });
    p.ultimoTick = new Date(ahora).toISOString();
    const algoQueContar = ganado.horasAbierto > 0 || ganado.terminado || ganado.propuesta || ganado.trabajos.length;
    if (reales >= AUSENCIA_MINIMA_PARA_AVISAR && algoQueContar && !ui.hoja) {
      abrirHoja({ tipo: 'ausencia' }, V.hojaAusencia({
        segundos: duracionLegible(reales),
        abierto: ganado.horasAbierto > 0 ? duracionLegible(ganado.horasAbierto * 3600) : '',
        tope: recortado ? c.eq.ausenciaMaximaHoras : 0,
        visitantes: ganado.visitantes,
        entradas: ganado.entradas,
        gastos: ganado.gastos,
        resenas,
        terminado: ganado.terminado,
        propuesta: ganado.propuesta,
        trabajos: ganado.trabajos,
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
  let abiertoVisto = null;

  /** Avisa de lo que ha pasado solo: un evento que acaba, una propuesta nueva o trabajos terminados. */
  function avisarProgramacion({ terminado, propuesta, trabajos = [], reabierto = false }) {
    for (const tr of trabajos) {
      if (tr.fallido) continue;
      if (tr.obra) escena.celebrar({ obra: tr.obra });
      else escena.celebrar({ sala: tr.sala });
    }
    if (terminado) avisar(V.textoFinEvento(c, terminado));
    else if (propuesta) avisar(t('aviso.dinamizador'));
    else if (trabajos.length === 1) avisar(V.textoTrabajoHecho(c, trabajos[0]));
    else if (trabajos.length > 1) avisar(t('aviso.trabajosHechos', { n: trabajos.length }));
    else if (reabierto) avisar(t('aviso.reabierto'));
  }

  function bucle() {
    const ahora = Date.now();
    const segundos = (ahora - ultimo) / 1000;
    ultimo = ahora;
    if (segundos > 5) {
      cobrarAusencia(ahora);
      pintarTodo();
    } else {
      const cambios = avanzarTiempo(c, partida(), { desde: ahora - segundos * 1000, ahora });
      const { visitantes } = cambios;
      const revelada = D.acogidaRevelada(c, partida(), ahora);
      // Al abrir o cerrar el museo cambian la escena, la cabecera y el horario a la vista.
      const abierto = H.abierto(c, partida(), ahora);
      const trabajos = cambios.trabajos.length > 0 || cambios.reabierto;
      if (cambios.terminado || cambios.propuesta || cambios.caducada || trabajos || revelada !== acogidaVista || abierto !== abiertoVisto) {
        acogidaVista = revelada;
        abiertoVisto = abierto;
        guardar();
        pintarTodo();
        avisarProgramacion(cambios);
      }
      const leyendo = ui.hoja?.tipo === 'opiniones' || (pantallaAncha.matches && panelOpiniones.matches(':hover'));
      if (recibirOpiniones(c, partida(), visitantes, { maximo: 1, ahora: new Date(ahora) }) && leyendo) {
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
      setInterval(pintarPaneles, 1000);
    },
    ponerVersion(version) {
      ui.version = version;
      if (ui.pestana === 'ajustes') pintarVista();
    },
    avisar,
  };
}
