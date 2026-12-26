"use strict";
/* Arranque: arma el tablero, mira como esta todo y pinta el cielo.
   Para probar: ?hora=18.2 (hora de Cuenca) y ?estado=bien|aviso|caido|neblina
   cambian solo el cielo; ?fecha=2026-12-22 cambia el dia de Rutina. */
const PRUEBA = new URLSearchParams(location.search);
const horaDelCielo = () => PRUEBA.has("hora") && isFinite(+PRUEBA.get("hora")) ? +PRUEBA.get("hora") : horaEcuador();
const climaDe = p => ["bien", "aviso", "caido", "neblina"].includes(PRUEBA.get("estado")) ? PRUEBA.get("estado") : p.clima;

/* abierto: el primer cielo ya se pidio. Antes de eso nadie mas lo pinta. */
const cielo = { clima: null, hora: null, abierto: false, parte: null };
/* Repinta el cielo solo si cambio el clima o paso un cuarto de hora. */
function pintarCielo(p) {
  const clima = climaDe(p), hora = horaDelCielo();
  if (!cielo.abierto || clima === cielo.clima && Math.abs(hora - cielo.hora) < .25) return Promise.resolve();
  cielo.clima = clima; cielo.hora = hora;
  return Cielo.poner({ hora, clima }).then(() => { if (estado.rutina && estado.rutina.hay) pintarRutina(); });
}
let ultimaVuelta = 0;
function mostrarTodo() { const p = parteDelTiempo(estado); cielo.parte = p.clima; pintarParte(p); return p; }
/* Que una pieza falle no puede detener a las demas. */
const cuidar = promesa => Promise.resolve(promesa).catch(e => { console.warn("Una parte del panel fallo", e); });

/* Una vuelta completa: paginas, candados, servicios, GitHub y bases con sesion. */
async function actualizar(forzar) {
  const volvio = !estado.enLinea; ultimaVuelta = Date.now(); estado.enLinea = navigator.onLine !== false;
  if (!estado.enLinea) {
    /* Sin red nadie esta comprobando nada: no se deja en pantalla lo que se sabia antes como si fuera de ahora. */
    estado.cortes++; estado.paginas = {}; estado.candados = {}; estado.servicios = {}; const g = copiaGithub(); if (g) estado.github = Object.assign({}, g, { copia: true });
    pintarBases(); pintarServicios(); pintarGithub(); pintarCielo(mostrarTodo()); await cuidar(resumenLocal()); return;
  }
  /* Tras un corte no se saca ninguna conclusion con lo que se sabia antes. */
  if (volvio) { estado.paginas = {}; estado.candados = {}; }
  if (volvio || cielo.parte === "neblina") for (const b of Object.values(estado.bases)) if (b.error === "sin-red") delete b.error;
  if (cielo.abierto && !nube.cargando) cargarNube().catch(() => { /* sigue sin red: se intenta en la proxima vuelta */ });
  const listo = () => { pintarCielo(mostrarTodo()); }, candados = revisarCandados().then(pintarBases);
  await Promise.all([
    Promise.all([revisarPaginas(candados), candados]).then(listo),
    revisarServicios(forzar === true).then(() => { pintarServicios(); listo(); }),
    leerGithub(ACCESOS.usuario, reposFijos(), forzar === true).catch(() => ({ error: true, repos: [] })).then(g => { estado.github = g; pintarGithub(); listo(); }),
    Promise.all(ACCESOS.bases.map(b => sesionDe(b.id).usuario ? alLeerBase(b.id) : null)), sesionDe("rutina").usuario ? null : resumenLocal()
  ].map(cuidar));
}
async function alLeerBase(id) {
  await leerBase(id); pintarBases();
  if (id === "rutina" && (estado.bases.rutina || {}).error) await resumenLocal();
  if (id === "rutina") pintarRutina(); else pintarDiamante();
  pintarCielo(mostrarTodo());
}
/* Lo que las apps guardaron en este equipo: se ve al abrir, sin esperar a la nube, y cuando
   la nube no contesta. Rutina se puede usar sin cuenta, asi que lo suyo vale siempre.
   Diamante+ borra lo suyo al cerrar sesion: si ya se sabe que no hay, no se muestra. */
async function resumenLocal() {
  if (!estado.diamante && sesionDe("diamante").estado !== "fuera" && (estado.bases.diamante || {}).error !== "permiso") { estado.diamante = resumenDeCopia(); if (estado.diamante) pintarDiamante(); }
  let hay = null; try { hay = localStorage.getItem("rutina-v1"); } catch (e) { /* navegador sin almacenamiento */ }
  const r = hay ? await calcularRutina(null, null) : null, conSesion = !!sesionDe("rutina").usuario;
  if (conSesion && rutinaDeHoy()) return;                  /* ya se sabe lo de hoy, y por la nube */
  estado.sinCalculo = !!hay && !r;
  estado.rutina = r && (r.hay || !conSesion) ? Object.assign(r, { local: true }) : null;
  pintarRutina();
}

/* Direcciones que abren una ventana: #datos/rutina, #datos/rutina/peso, #ver/diamante. */
function abrirDesdeAncla(ancla) {
  const [que, id, cajon] = ancla.split("/");
  if (que === "datos" && baseDe(id)) abrirVisor(id, cajon); else if (que === "ver" && ACCESOS.apps.some(a => a.id === id)) abrirVista(id);
}

async function arrancar() {
  Cielo.iniciar(); Cielo.vestir({ hora: horaDelCielo(), clima: climaDe(parteDelTiempo(estado)) });
  armarTablero(); prepararVentanas(); $$("[data-vidrio]").forEach(Cielo.registrar); pintarParte(parteDelTiempo(estado));
  const cuentas = {};
  nube.avisar = id => {
    const x = sesionDe(id), uid = x.usuario ? x.usuario.uid : null;
    /* Se cerro la sesion o entro otra cuenta: primero se borra todo lo de la anterior. */
    if (cuentas[id] && cuentas[id] !== uid) { vaciarVisor(id); delete estado.bases[id]; if (id === "diamante") { estado.raspberry = null; estado.diamante = null; } else { estado.rutina = null; estado.sinCalculo = false; } }
    cuentas[id] = uid; pintarBases(); if (id === "rutina") pintarRutina(); else pintarDiamante();
    if (x.usuario) { alLeerBase(id); if ($("#visor").open && visor.base === id) { pintarLado(); elegirCajon(visor.cajon); } return; }
    if (x.estado !== "fuera") return;
    /* Sin sesion no queda a la vista nada que venga de la nube, ni aqui ni en la app. */
    limpiarEquipo(id);
    vaciarVisor(id); delete estado.bases[id]; if ($("#visor").open && visor.base === id) { pintarLado(); elegirCajon(visor.cajon); }
    if (id === "diamante") { estado.raspberry = null; estado.diamante = null; pintarDiamante(); } else resumenLocal();
    pintarBases(); pintarCielo(mostrarTodo());
  };
  const primera = cuidar(actualizar());
  /* El primer cielo espera un momento a saber como esta todo, para no pintarlo dos veces. */
  await Promise.race([Promise.all([primera, document.fonts.ready]), new Promise(listo => setTimeout(listo, 900))]);
  cielo.abierto = true; pintarCielo(parteDelTiempo(estado));
  cargarNube().catch(() => { /* sin red: las tarjetas ya lo dicen */ });
  /* Si se recargo con una ventana abierta, se usa la misma entrada del historial; si se llego con un enlace, una nueva. */
  const ancla = location.hash.slice(1), limpia = () => history.replaceState(null, "", location.pathname + location.search);
  if (ancla) { if (!(history.state && history.state.ventana)) limpia(); abrirDesdeAncla(ancla); if (!$("dialog[open]")) limpia(); }

  addEventListener("online", () => actualizar()); addEventListener("offline", () => actualizar());
  /* Al volver a la pagina, o cada 5 minutos si esta a la vista, se revisa de nuevo. Si algo esta caido, cada minuto:
     el equipo no siempre avisa cuando vuelve el internet. */
  const toca = min => !document.hidden && Math.abs(Date.now() - ultimaVuelta) >= min * 60000;      /* abs: Windows puede corregir la hora hacia atras */
  document.addEventListener("visibilitychange", () => { if (toca(1)) actualizar(); });
  /* Al volver con "atras", el navegador muestra la pagina tal como estaba. */
  addEventListener("pageshow", ev => { if (ev.persisted) actualizar(); });
  /* Otra pestaña cambio tus accesos. */
  addEventListener("storage", ev => { if (ev.key === CLAVE_PROPIOS || ev.key === null) pintarPropios(); });
  setInterval(() => { if (toca(["neblina", "caido"].includes(cielo.parte) ? .9 : 5)) actualizar(); else if (!document.hidden) { pintarBases(); pintarCielo(mostrarTodo()); } }, 60000);
  addEventListener("resize", () => { if ($("#vista").open) ajustarVista(); });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { /* sin modo sin internet: lo demas funciona igual */ });
}
arrancar();
