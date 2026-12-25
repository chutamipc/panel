"use strict";
/* Lo que el panel sabe en este momento y como lo averigua. Nada de aqui dibuja.
   - paginas: si cada una responde (pregunta real, sin copia).
   - candados: si cada base sigue cerrada para quien no tiene sesion.
   - rutina y diamante: resumen con los datos de cada app (de la nube si hay
     sesion; si no, de lo que la app guardo en este equipo).
   - bases: cuantos datos hay en cada una y cuando cambiaron.
   - raspberry: ultima vez que reviso si habia partidas.
   - servicios: avisos oficiales de GitHub y de Firebase. */
const estado = { enLinea: navigator.onLine !== false, paginas: {}, candados: {}, rutina: null, diamante: null, bases: {}, raspberry: null, github: null, servicios: {} };
const RASPBERRY = { aviso: 40, grave: 180 };      /* minutos sin revisar, los mismos que usa Diamante+ */

/* ---------- Paginas y candados ---------- */

async function preguntarPagina(url) {
  const inicio = performance.now();
  try {
    const r = await fetch(url, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(10000) });
    return { ok: r.ok, codigo: r.status, ms: Math.round(performance.now() - inicio) };
  } catch (e) { return { ok: false, codigo: 0, ms: null }; }
}
/* Un fallo suelto no es una caida: se pregunta dos veces antes de decirlo. Se
   recuerda desde cuando falla para poder decirlo la proxima vez. */
async function revisarPaginas() {
  const caidas = leerCopia("panel-caidas") || {};
  await Promise.all(ACCESOS.apps.map(async a => {
    let r = await preguntarPagina(a.url);
    if (!r.ok) { await new Promise(listo => setTimeout(listo, 1500)); r = await preguntarPagina(a.url); }
    if (navigator.onLine === false) return;                /* se corto la red en medio: no dice nada de la pagina */
    if (r.ok) delete caidas[a.id]; else caidas[a.id] = caidas[a.id] || Date.now();
    estado.paginas[a.id] = Object.assign(r, { desde: caidas[a.id] || null });
  }));
  guardarCopia("panel-caidas", caidas);
}
const revisarCandados = () => Promise.all(ACCESOS.bases.map(async b => { estado.candados[b.id] = await probarCandado(b); }));

/* ---------- Servicios de los que depende todo ---------- */

/* Solo interesan las partes que usan estas paginas. */
function leerEstadoGithub(d) {
  const mios = ["Pages", "API Requests", "Actions", "Git Operations"], malos = (d.components || []).filter(c => mios.includes(c.name) && c.status !== "operational");
  return { ok: !malos.length, que: malos.map(c => c.name).join(", ") };
}
function leerEstadoFirebase(lista) {
  const mios = /firestore|auth|hosting|console/i, abiertos = (lista || []).filter(i => !i.end && (i.affected_products || [{ title: i.service_name }]).some(p => mios.test(p.title || "")));
  return { ok: !abiertos.length, que: abiertos.map(i => i.service_name || "").filter(Boolean).join(", ") };
}
async function revisarServicios() {
  const leer = async (id, url, traducir) => {
    try { const r = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000) }); if (r.ok) estado.servicios[id] = traducir(await r.json()); }
    catch (e) { /* sin dato: no se dice nada */ }
  };
  await Promise.all([leer("github", "https://www.githubstatus.com/api/v2/summary.json", leerEstadoGithub), leer("firebase", "https://status.firebase.google.com/incidents.json", leerEstadoFirebase)]);
}

/* ---------- Resumen de Rutina ---------- */

/* Lunes de la semana actual, con el mismo corte de dia que Rutina (3 am). */
function lunesActual(ahora) {
  const d = new Date(ahora || Date.now()); d.setHours(d.getHours() - 3);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function calcularRutina(registros, desde) {
  return new Promise(listo => {
    let hilo; const fin = r => { clearTimeout(reloj); if (hilo) hilo.terminate(); listo(r && r.ok ? r : null); }, reloj = setTimeout(() => fin(null), 12000);
    try {
      const f = new URLSearchParams(location.search).get("fecha");
      hilo = new Worker("js/trabajador-rutina.js?v=" + VERSION_PANEL + (f ? "&fecha=" + encodeURIComponent(f) : ""));
      hilo.onmessage = ev => fin(ev.data); hilo.onerror = () => fin(null);
      hilo.postMessage({ local: localStorage.getItem("rutina-v1"), borradores: localStorage.getItem("rutina-borradores"), registros, desde });
    } catch (e) { fin(null); }
  });
}

/* ---------- Resumen de Diamante+ ---------- */

const ESCALERA = ["Iron", "Bronze", "Silver", "Gold", "Platinum", "Diamond", "Ascendant", "Immortal"].flatMap(n => [1, 2, 3].map(d => n + " " + d)).concat("Radiant");
const RANGOS = { Iron: "Hierro", Bronze: "Bronce", Silver: "Plata", Gold: "Oro", Platinum: "Platino", Diamond: "Diamante", Ascendant: "Ascendente", Immortal: "Inmortal", Radiant: "Radiante" };
const nombreRango = n => { const [a, b] = String(n || "").split(" "); return (RANGOS[a] || a) + (b ? " " + b : ""); };
const archivoDe = n => String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
function resumirDiamante(meta, partidas) {
  if (!meta || !meta.rango && !meta.ultima) return null;
  const r = meta.rango, i = r ? ESCALERA.indexOf(r.rango) : -1, lista = partidas && partidas.lista || [], u = lista[0], m = meta.ultima;
  const res = g => g === 1 ? "Victoria" : g === 0 ? "Derrota" : "Empate";
  return {
    rango: r ? { nombre: nombreRango(r.rango), imagen: archivoDe(r.rango), rr: r.rr, faltan: r.faltan,
      /* Desde Inmortal los puntos ya no van de 0 a 100. */
      siguiente: i >= 0 && i < ESCALERA.indexOf("Immortal 1") ? nombreRango(ESCALERA[i + 1]) : null } : null,
    ultima: m ? { resultado: res(m.gano), marcador: m.marcador.join("–"), mapa: m.mapa, agente: m.agente, imagen: archivoDe(m.agente), cuando: m.inicio, rr: u && u.id === m.id && hayValor(u.rr) ? u.rr : null } : null,
    racha: lista.slice(0, 5).reverse().map(p => res(p.gano)[0]), partidas: meta.partidas_total
  };
}
/* Lo que Diamante+ dejo guardado en este navegador: { h: huella, d: documento }. */
const copiaDiamante = clave => { const x = leerCopia("diamante2:" + clave); return x && x.d || null; };

/* Diamante+ guarda cada documento como texto JSON, partido en trozos si es muy grande. */
async function leerDiamante(base, clave) {
  const d = await leerDocumento(base, "diamante/" + clave);
  if (!d) return null;
  if (!d.datos.partes) return Object.assign(d, { datos: d.datos.json ? JSON.parse(d.datos.json) : d.datos });
  const trozos = await Promise.all(Array.from({ length: d.datos.partes }, (_, i) => leerDocumento(base, "diamante/" + clave + "__" + (i + 1))));
  return Object.assign(d, { datos: JSON.parse(trozos.map(t => t ? t.datos.json : "").join("")), bytes: trozos.reduce((n, t) => n + (t ? t.bytes : 0), 0) });
}

/* ---------- Lo que hay en cada base (con sesion) ---------- */

const LECTORES = {
  /* sigue(): la misma cuenta sigue dentro. Si se cerro la sesion mientras se leia, se descarta. */
  async rutina(base, uid, sigue) {
    const raiz = "usuarios/" + uid, desde = lunesActual();
    const [principal, sesiones, fotos, semana, ultima] = await Promise.all([leerDocumento(base, raiz + "/datos/principal"), contar(base, raiz + "/registros"), contar(base, raiz + "/fotos"),
      leerDesde(base, raiz + "/registros", "fecha", desde), leerColeccion(base, raiz + "/registros", { cuantos: 1, orden: "fecha desc" })]);
    if (!sigue()) return;
    const p = principal ? principal.datos : {}, n = x => Object.keys(x || {}).length, u = ultima.docs[0];
    estado.bases.rutina = {
      cajones: [["sesiones", sesiones, "sesión", "sesiones"], ["peso", n(p.pesos), "peso", "pesos"], ["dias", n(p.diario), "día", "días"], ["fotos", fotos, "foto", "fotos"]],
      cambiado: [principal && principal.cambiado, u && u.cambiado].filter(Boolean).sort().pop() || null
    };
    const r = await calcularRutina(semana.map(d => d.datos), desde); if (r && sigue()) estado.rutina = r;
  },
  async diamante(base, uid, sigue) {
    const [meta, latido] = await Promise.all([leerDiamante(base, "meta"), leerDocumento(base, "diamante/latido")]);
    if (!sigue()) return;
    if (latido) estado.raspberry = { revisado: latido.datos.revisado, estado: latido.datos.estado, leido: Date.now() };
    if (!meta) { estado.bases.diamante = { cajones: [], cambiado: null }; return; }
    const m = meta.datos, copia = leerCopia("diamante2:partidas"), igual = copia && m.huellas && copia.h === m.huellas.partidas;
    const partidas = igual ? copia.d : (await leerDiamante(base, "partidas") || {}).datos;
    if (!sigue()) return;
    estado.diamante = resumirDiamante(m, partidas) || estado.diamante;
    estado.bases.diamante = { cajones: [["partidas", m.partidas_total || 0, "partida", "partidas"]].concat(m.rango ? [["rango", m.rango.rr, "RR", "RR"]] : []), cambiado: meta.cambiado };
  }
};
async function leerBase(id) {
  const x = sesionDe(id);
  if (!x.usuario) return;
  const quien = x.usuario;
  try { await LECTORES[id](baseDe(id), quien.uid, () => sesionDe(id).usuario === quien); }
  catch (e) { estado.bases[id] = Object.assign({}, estado.bases[id], { error: e.codigo || "peticion" }); }
}
const ERRORES = {
  permiso: "Esta cuenta no tiene permiso para leer esta base.", sesion: "La sesión venció. Entra otra vez.", cuota: "Se acabó la cuota gratis de lecturas de hoy. Se renueva en la madrugada.",
  "sin-red": "No hay conexión con la base.", servidor: "Firebase no respondió bien. Prueba en unos minutos.", peticion: "La base rechazó la consulta."
};
const explicarError = codigo => ERRORES[codigo] || ERRORES.peticion;

/* ---------- El parte del tiempo ----------
   Convierte el estado en un clima. Manda siempre lo mas grave:
   neblina  sin internet            caido  algo no responde o una base esta abierta
   aviso    algo pide atencion      bien   todo en orden */
function parteDelTiempo(e, ahora) {
  ahora = ahora || Date.now();
  const apps = ACCESOS.apps, bases = ACCESOS.bases, caidas = apps.filter(a => e.paginas[a.id] && !e.paginas[a.id].ok), listas = apps.filter(a => e.paginas[a.id]).length === apps.length;
  const abiertas = bases.filter(b => e.candados[b.id] === "abierta"), mudas = bases.filter(b => e.candados[b.id] === "sin-respuesta"), probadas = bases.filter(b => e.candados[b.id]).length === bases.length;
  /* La edad se mide contra el momento en que se leyo: si la pestaña estuvo dormida, lo viejo es
     la lectura y no la Raspberry. Una lectura de hace mas de 10 minutos no se usa. */
  const leido = e.raspberry && e.raspberry.leido || ahora, fresca = ahora - leido < 600000;
  const min = fresca && e.raspberry && e.raspberry.revisado ? Math.max(0, (leido - new Date(e.raspberry.revisado)) / 60000) : null, callada = min !== null && min > RASPBERRY.aviso, sinDatos = fresca && !callada && e.raspberry && e.raspberry.estado && e.raspberry.estado !== "ok";
  const falla = (e.github && !e.github.copia && e.github.repos || []).find(r => r.publicacion && r.publicacion.estado === "fallo"), servicio = ["github", "firebase"].find(s => e.servicios[s] && !e.servicios[s].ok);
  const cuantas = (n, una, varias) => n === 1 ? una : varias;
  /* Si no contesta nada de nada, ni GitHub ni Firebase, lo que falla es la red de aqui. */
  const sinRed = !e.enLinea || caidas.length === apps.length && caidas.every(a => !e.paginas[a.id].codigo) && mudas.length === bases.length;

  const revisa = [];
  if (sinRed) revisa.push({ icono: "i-alto", largo: "Sin conexión en este equipo", corto: "sin red", mal: true });
  else {
    if (listas) revisa.push(caidas.length ? { icono: "i-alto", largo: caidas.map(a => a.nombre).join(" y ") + cuantas(caidas.length, " no responde", " no responden"), corto: plural(caidas.length, "caída", "caídas"), mal: true }
      : { icono: "i-pagina", largo: "Las " + apps.length + " páginas responden", corto: apps.length + " bien" });
    if (probadas) revisa.push(abiertas.length ? { icono: "i-alto", largo: abiertas.map(b => "La base de " + b.nombre).join(" y ") + " está abierta", corto: "¡abierta!", mal: true }
      : mudas.length ? { icono: "i-alto", largo: "No responde la base de " + mudas.map(b => b.nombre).join(" ni la de "), corto: "base sin responder", mal: true }
      : { icono: "i-candado", largo: "Las " + bases.length + " bases están cerradas con llave", corto: bases.length + " con llave" });
    if (min !== null) revisa.push(callada ? { icono: "i-antena", largo: "La Raspberry no revisa desde " + haceCuanto(e.raspberry.revisado, ahora), corto: haceCuanto(e.raspberry.revisado, ahora), mal: true }
      : { icono: "i-antena", largo: "La Raspberry revisó " + haceCuanto(e.raspberry.revisado, ahora), corto: haceCuanto(e.raspberry.revisado, ahora) });
    revisa.sort((a, b) => (b.mal ? 1 : 0) - (a.mal ? 1 : 0));
  }
  const probar = { icono: "i-repetir", texto: "Probar de nuevo", accion: "revisar" }, dia = (clima, titulo, detalle, remedios, pieza) => ({ clima, titulo, detalle, remedios: remedios || [], pieza: pieza || null, revisa });

  if (sinRed) return dia("neblina", "Sin internet", "Ves lo último que se guardó en este equipo. Los accesos vuelven a funcionar cuando haya conexión.");
  if (abiertas.length) return dia("caido", "Base de datos abierta", "Cualquiera en internet puede leer la de " + abiertas.map(b => b.nombre).join(" y la de ") + ". Cierra las reglas ahora.",
    [{ icono: "i-reglas", texto: "Ver las reglas", url: FIREBASE + abiertas[0].proyecto + "/firestore/rules" }, probar], abiertas[0].id);
  if (caidas.length) {
    const c = caidas[0], x = e.paginas[c.id], siguen = apps.length - caidas.length;
    return dia("caido", caidas.length === apps.length ? "Tormenta sobre tus páginas" : "Tormenta sobre " + caidas.map(a => a.nombre).join(" y "),
      (x.codigo === 404 ? "GitHub dice que la página no existe" : x.codigo ? "Responde con error " + x.codigo : "No responde") + (x.desde && ahora - x.desde > 60000 ? " desde " + haceCuanto(x.desde, ahora) : "") + "." + (siguen ? cuantas(siguen, " La otra página sigue bien.", " Tus otras " + (siguen === 2 ? "dos" : siguen) + " páginas siguen bien.") : ""),
      [probar, { icono: "i-publicar", texto: "Ver la publicación", url: GH + c.repo + "/deployments" }], c.id);
  }
  if (servicio) return dia("aviso", "Cielo nublado", (servicio === "github" ? "GitHub avisa de problemas" : "Firebase avisa de problemas") + (e.servicios[servicio].que ? " en " + e.servicios[servicio].que : "") + ". No depende de ti: espera a que lo arreglen.",
    [{ icono: "i-fuera", texto: "Ver el aviso oficial", url: servicio === "github" ? "https://www.githubstatus.com/" : "https://status.firebase.google.com/" }]);
  if (falla) return dia("aviso", "Cielo nublado", "La última publicación de " + falla.nombre + " falló. Sigue en línea la versión anterior.", [{ icono: "i-publicar", texto: "Ver el error", url: falla.publicacion.url }], (apps.find(a => a.repo === falla.nombre) || {}).id);
  if (mudas.length) return dia("aviso", "Cielo nublado", "La base de " + mudas.map(b => b.nombre).join(" y la de ") + " no contestó. Puede ser tu red o Firebase.", [probar]);
  if (callada) return dia("aviso", "Cielo nublado", "La Raspberry no revisa desde " + haceCuanto(e.raspberry.revisado, ahora) + ". " + (min > RASPBERRY.grave ? "Mira que esté encendida y con internet." : "Lo último de Diamante+ puede estar viejo."), [probar], "diamante");
  if (sinDatos) return dia("aviso", "Cielo nublado", "La Raspberry está viva, pero el servicio que entrega las partidas no respondió. Se reintenta solo.", [probar], "diamante");
  return dia("bien", listas && probadas ? "Cielo despejado" : "Mirando el cielo…", null);
}
