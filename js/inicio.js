"use strict";
/* Arranque: arma el tablero, mira como esta todo y pinta el cielo.
   Para probar: ?hora=18.2 (hora de Cuenca) y ?estado=bien|aviso|caido|neblina
   cambian solo el cielo; ?fecha=2026-12-22 cambia el dia de Rutina. */
const PRUEBA = new URLSearchParams(location.search);
const horaDelCielo = () => PRUEBA.has("hora") && isFinite(+PRUEBA.get("hora")) ? +PRUEBA.get("hora") : horaEcuador();
const climaDe = p => ["bien", "aviso", "caido", "neblina"].includes(PRUEBA.get("estado")) ? PRUEBA.get("estado") : p.clima;

/* abierto: el primer cielo ya se pidio. Antes de eso nadie mas lo pinta. */
const cielo = { clima: null, hora: null, abierto: false };
/* Repinta el cielo solo si cambio el clima o paso un cuarto de hora. */
function pintarCielo(p) {
  const clima = climaDe(p), hora = horaDelCielo();
  if (!cielo.abierto || clima === cielo.clima && Math.abs(hora - cielo.hora) < .25) return Promise.resolve();
  cielo.clima = clima; cielo.hora = hora;
  return Cielo.poner({ hora, clima }).then(() => { if (estado.rutina && estado.rutina.hay) pintarRutina(); });
}
let ultimaVuelta = 0;
function mostrarTodo() { const p = parteDelTiempo(estado); pintarParte(p); return p; }

/* Una vuelta completa: paginas, candados, servicios, GitHub y bases con sesion. */
async function actualizar(forzar) {
  const volvio = !estado.enLinea; ultimaVuelta = Date.now(); estado.enLinea = navigator.onLine !== false;
  if (!estado.enLinea) { pintarCielo(mostrarTodo()); resumenLocal(); return; }
  /* Tras un corte no se saca ninguna conclusion con lo que se sabia antes. */
  if (volvio) { estado.paginas = {}; estado.candados = {}; }
  if (cielo.abierto && !nube.cargando) cargarNube().catch(() => { /* sigue sin red: se intenta en la proxima vuelta */ });
  const listo = () => { pintarCielo(mostrarTodo()); };
  await Promise.all([
    Promise.all([revisarPaginas(), revisarCandados().then(pintarBases)]).then(listo),
    revisarServicios().then(() => { pintarServicios(); listo(); }),
    leerGithub(ACCESOS.usuario, reposFijos(), forzar === true).catch(() => ({ error: true, repos: [] })).then(g => { estado.github = g; pintarGithub(); listo(); }),
    Promise.all(ACCESOS.bases.map(b => sesionDe(b.id).usuario ? alLeerBase(b.id) : null)), sesionDe("rutina").usuario ? null : resumenLocal()
  ]);
}
async function alLeerBase(id) {
  await leerBase(id); pintarBases();
  if (id === "rutina") pintarRutina(); else pintarDiamante();
  pintarCielo(mostrarTodo());
}
/* Al abrir se ve lo que las apps guardaron en este equipo, sin esperar a la nube.
   Rutina se puede usar sin cuenta, asi que lo suyo vale siempre. Diamante+ borra lo
   suyo al cerrar sesion: si ya se sabe que no hay sesion, no se muestra. */
async function resumenLocal() {
  if (sesionDe("diamante").estado !== "fuera" && !estado.diamante) { estado.diamante = resumirDiamante(copiaDiamante("meta"), copiaDiamante("partidas")); if (estado.diamante) pintarDiamante(); }
  let hay = null; try { hay = localStorage.getItem("rutina-v1"); } catch (e) { /* navegador sin almacenamiento */ }
  const r = hay ? await calcularRutina(null, null) : null;
  if (!sesionDe("rutina").usuario) { estado.rutina = r; pintarRutina(); }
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
    if (cuentas[id] && cuentas[id] !== uid) { vaciarVisor(id); delete estado.bases[id]; if (id === "diamante") { estado.raspberry = null; estado.diamante = null; } else estado.rutina = null; }
    cuentas[id] = uid; pintarBases(); if (id === "rutina") pintarRutina(); else pintarDiamante();
    if (x.usuario) { alLeerBase(id); if ($("#visor").open && visor.base === id) { pintarLado(); elegirCajon(visor.cajon); } return; }
    if (x.estado !== "fuera") return;
    /* Sin sesion no queda a la vista nada que venga de la nube. */
    vaciarVisor(id); delete estado.bases[id]; if ($("#visor").open && visor.base === id) { pintarLado(); elegirCajon(visor.cajon); }
    if (id === "diamante") { estado.raspberry = null; estado.diamante = null; pintarDiamante(); } else resumenLocal();
    pintarBases(); mostrarTodo();
  };
  const primera = actualizar();
  /* El primer cielo espera un momento a saber como esta todo, para no pintarlo dos veces. */
  await Promise.race([Promise.all([primera, document.fonts.ready]), new Promise(listo => setTimeout(listo, 900))]);
  cielo.abierto = true; pintarCielo(parteDelTiempo(estado));
  cargarNube().catch(() => { /* sin red: las tarjetas ya lo dicen */ });
  const ancla = location.hash.slice(1);
  if (ancla) { history.replaceState(null, "", location.pathname + location.search); abrirDesdeAncla(ancla); }

  addEventListener("online", () => actualizar()); addEventListener("offline", () => actualizar());
  /* Al volver a la pagina, o cada 5 minutos si esta a la vista, se revisa de nuevo. */
  const toca = min => !document.hidden && Date.now() - ultimaVuelta > min * 60000;
  document.addEventListener("visibilitychange", () => { if (toca(1)) actualizar(); });
  setInterval(() => { if (toca(5)) actualizar(); else if (!document.hidden) { pintarBases(); pintarCielo(mostrarTodo()); } }, 60000);
  addEventListener("resize", () => { if ($("#vista").open) ajustarVista(); });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { /* sin modo sin internet: lo demas funciona igual */ });
}
arrancar();
