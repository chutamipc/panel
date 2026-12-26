"use strict";
/* Lo que el panel sabe en este momento y como lo averigua. Nada de aqui dibuja.
   - paginas: si cada una responde (pregunta real, sin copia).
   - candados: si cada base sigue cerrada para quien no tiene sesion.
   - rutina y diamante: resumen con los datos de cada app (de la nube si hay
     sesion; si no, de lo que la app guardo en este equipo).
   - bases: cuantos datos hay en cada una y cuando cambiaron.
   - raspberry: ultima vez que reviso si habia partidas.
   - servicios: avisos oficiales de GitHub y de Google (Firestore).
   - sinCalculo: hay datos de Rutina, pero no se pudo calcular que toca.
   - cortes: cuantas veces se fue la red. Lo que se estaba preguntando durante un corte se descarta:
     puede terminar despues de la vuelta siguiente y pisar lo bueno con sus fallos. */
const estado = { enLinea: navigator.onLine !== false, paginas: {}, candados: {}, rutina: null, diamante: null, bases: {}, raspberry: null, github: null, servicios: {}, sinCalculo: false, cortes: 0 };
const RASPBERRY = { aviso: 40, grave: 180 };      /* minutos sin revisar, los mismos que usa Diamante+ */

/* ---------- Paginas y candados ---------- */

async function preguntarPagina(url) {
  const inicio = performance.now();
  try {
    const r = await fetch(url, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(10000) }), hora = Date.parse(r.headers.get("date"));
    /* El reloj de este equipo puede estar mal; el del servidor, no. Dos minutos de diferencia no importan. */
    if (isFinite(hora)) reloj.desfase = Math.abs(hora - Date.now()) > 120000 ? hora - Date.now() : 0;
    return { ok: r.ok, codigo: r.status, ms: Math.round(performance.now() - inicio) };
  } catch (e) { return { ok: false, codigo: 0, ms: null }; }
}
/* Un fallo suelto no es una caida: se pregunta dos veces antes de decirlo. Se
   recuerda desde cuando falla para poder decirlo la proxima vez. */
async function revisarPaginas(candados) {
  const cortes = estado.cortes, r = await Promise.all(ACCESOS.apps.map(async a => { const x = await preguntarPagina(a.url); if (x.ok) return x; await espera(1500); return preguntarPagina(a.url); }));
  /* Con algun fallo se espera tambien a las bases: si ellas contestan hay internet, y el problema es de las paginas. */
  if (r.some(x => !x.ok)) await candados;
  if (navigator.onLine === false || cortes !== estado.cortes) return;
  /* Si no contesto nadie, lo mas probable es que falle la red de aqui: no se anota una caida nueva. */
  const antes = leerCopia("panel-caidas") || {}, caidas = {}, hayRed = r.some(x => x.codigo) || ACCESOS.bases.some(b => ["cerrada", "abierta"].includes(estado.candados[b.id]));
  ACCESOS.apps.forEach((a, i) => {
    if (!r[i].ok && (hayRed || antes[a.id])) caidas[a.id] = antes[a.id] || Date.now();
    estado.paginas[a.id] = Object.assign(r[i], { desde: caidas[a.id] || null });
  });
  guardarCopia("panel-caidas", caidas);
}
function revisarCandados() {
  const cortes = estado.cortes;
  return Promise.all(ACCESOS.bases.map(async b => { const x = await probarCandado(b); if (cortes === estado.cortes) estado.candados[b.id] = x; }));
}

/* ---------- Servicios de los que depende todo ---------- */

/* Solo interesan las partes que usan estas paginas. */
function leerEstadoGithub(d) {
  const mios = ["Pages", "API Requests", "Actions", "Git Operations"], malos = (d.components || []).filter(c => mios.includes(c.name) && c.status !== "operational");
  return { ok: !malos.length, que: malos.map(c => c.name).join(", ") };
}
/* Las caidas de Firestore no salen en la pagina de estado de Firebase, sino en la de Google Cloud. */
function leerEstadoGoogle(lista) {
  const mios = /firestore|firebase|identity platform/i, abiertos = (lista || []).filter(i => !i.end && (i.affected_products || []).some(p => mios.test(p.title || "")));
  const unicos = l => [...new Set(l.filter(Boolean))], que = unicos(abiertos.flatMap(i => i.affected_products.map(p => p.title).filter(t => mios.test(t || "")))), donde = unicos(abiertos.flatMap(i => (i.currently_affected_locations || []).map(l => l.title)));
  return { ok: !abiertos.length, que: que.join(" y "), donde: donde.length > 2 ? "en varias regiones" : donde.join(" y ") };
}
/* cada: minutos entre preguntas. La lista de Google pesa 50 KB: solo se pide seguido si una base esta fallando. */
async function revisarServicios(forzar) {
  const fallan = ACCESOS.bases.some(b => estado.candados[b.id] === "sin-respuesta" || (estado.bases[b.id] || {}).error);
  const leer = async (id, url, cada, traducir) => {
    if (!forzar && estado.servicios[id] && Math.abs(Date.now() - estado.servicios[id].leido) < cada * 60000) return;
    try { const r = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000) }); if (r.ok) estado.servicios[id] = Object.assign(traducir(await r.json()), { leido: Date.now() }); }
    catch (e) { /* sin dato: lo anterior vale hasta que caduque */ }
  };
  await Promise.all([leer("github", "https://www.githubstatus.com/api/v2/summary.json", 4, leerEstadoGithub), leer("google", "https://status.cloud.google.com/incidents.json", fallan ? 4 : 30, leerEstadoGoogle)]);
}
/* Un aviso leido hace rato no dice como esta todo ahora: pasado ese tiempo no se usa. */
const CADUCA = { github: 15, google: 45 };
const avisoDe = (e, id, ahora) => { const x = e.servicios[id]; return x && Math.abs((ahora || Date.now()) - x.leido) < CADUCA[id] * 60000 ? x : null; };

/* ---------- Resumen de Rutina ---------- */

/* El dia de Rutina, con su mismo corte: cambia a las 3 am. ?fecha=2026-12-22 lo fija, para probar. */
function diaRutina(ahora) {
  const f = ahora ? null : new URLSearchParams(location.search).get("fecha");
  if (/^\d{4}-\d{2}-\d{2}$/.test(f || "")) return new Date(f + "T12:00:00");
  const d = new Date(ahora || Date.now()); d.setHours(d.getHours() - 3); return d;
}
const enDia = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
/* Lunes de la semana actual. */
function lunesActual(ahora) { const d = diaRutina(ahora); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return enDia(d); }
/* "Hoy toca" solo vale el dia en que se calculo: la pagina puede quedar abierta varios dias. */
const rutinaDeHoy = () => !!estado.rutina && estado.rutina.fecha === enDia(diaRutina());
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
/* No se da por hecha la forma de los datos: la app puede cambiarla y el panel tiene que seguir en pie. */
function resumirDiamante(meta, partidas) {
  if (!meta || !meta.rango && !meta.ultima) return null;
  const r = meta.rango, i = r ? ESCALERA.indexOf(r.rango) : -1, lista = (partidas && Array.isArray(partidas.lista) ? partidas.lista : []).filter(Boolean), u = lista[0], m = meta.ultima;
  const res = g => g === 1 ? "Victoria" : g === 0 ? "Derrota" : "Empate";
  return {
    rango: r ? { nombre: nombreRango(r.rango), imagen: archivoDe(r.rango), rr: r.rr, faltan: r.faltan,
      /* Desde Inmortal los puntos ya no van de 0 a 100. */
      siguiente: i >= 0 && i < ESCALERA.indexOf("Immortal 1") ? nombreRango(ESCALERA[i + 1]) : null } : null,
    ultima: m ? { resultado: res(m.gano), marcador: Array.isArray(m.marcador) ? m.marcador.join("–") : "", mapa: m.mapa, agente: m.agente, imagen: archivoDe(m.agente), cuando: m.inicio, rr: u && u.id === m.id && hayValor(u.rr) ? u.rr : null } : null,
    racha: lista.slice(0, 5).reverse().map(p => res(p.gano)[0]), partidas: meta.partidas_total
  };
}
/* Lo que Diamante+ dejo guardado en este navegador: { h: huella, d: documento }. La app no usa una copia de
   otra version de sus documentos, y el panel tampoco. */
const DOCUMENTOS_DIAMANTE = 2;
function resumenDeCopia() {
  const de = clave => { const x = leerCopia("diamante2:" + clave); return x && x.d || null; }, meta = de("meta");
  try { return meta && meta.documentos === DOCUMENTOS_DIAMANTE ? resumirDiamante(meta, de("partidas")) : null; } catch (e) { return null; }
}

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
    const r = await calcularRutina(semana.map(d => d.datos), desde); if (!sigue()) return;
    estado.sinCalculo = !r; if (r) estado.rutina = r; else if (!rutinaDeHoy()) estado.rutina = null;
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
  const quien = x.usuario, cortes = estado.cortes;
  try { await LECTORES[id](baseDe(id), quien.uid, () => sesionDe(id).usuario === quien); }
  catch (e) {
    if (sesionDe(id).usuario !== quien || e.codigo === "sin-red" && cortes !== estado.cortes) return;
    /* Los errores de la base traen codigo. Sin codigo, contesto bien pero no se entendio lo que mando. */
    if (!e.codigo) console.warn("No se entienden los datos de " + id, e);
    estado.bases[id] = Object.assign({}, estado.bases[id], { error: e.codigo || "formato" });
    /* Con una cuenta sin permiso, lo guardado en este equipo es de otra persona. */
    if (e.codigo === "permiso" && id === "diamante") { estado.diamante = null; estado.raspberry = null; }
  }
}
const ERRORES = {
  permiso: "Esta cuenta no tiene permiso para leer esta base.", sesion: "La sesión venció. Entra otra vez.", cuota: "Se acabó la cuota gratis de lecturas de hoy. Se renueva en la madrugada.",
  "sin-red": "No hay conexión con la base.", servidor: "Firebase no respondió bien. Prueba en unos minutos.", peticion: "La base rechazó la consulta.",
  formato: "La app cambió la forma de sus datos y el panel todavía no la entiende."
};
const explicarError = codigo => ERRORES[codigo] || ERRORES.formato;

/* ---------- El parte del tiempo ----------
   Convierte el estado en un clima. Manda siempre lo mas grave:
   neblina  sin internet            caido  algo no responde o una base esta abierta
   aviso    algo pide atencion      bien   todo en orden */
function parteDelTiempo(e, ahora) {
  ahora = ahora || Date.now();
  const apps = ACCESOS.apps, bases = ACCESOS.bases, caidas = apps.filter(a => e.paginas[a.id] && !e.paginas[a.id].ok), listas = apps.filter(a => e.paginas[a.id]).length === apps.length;
  const abiertas = bases.filter(b => e.candados[b.id] === "abierta"), mudas = bases.filter(b => e.candados[b.id] === "sin-respuesta"), probadas = bases.filter(b => e.candados[b.id]).length === bases.length;
  /* Con sesion, ademas de estar cerrada, la base tiene que entregarte tus datos. */
  const errorDe = b => (e.bases && e.bases[b.id] || {}).error, rotas = bases.filter(b => errorDe(b) && !mudas.includes(b) && !abiertas.includes(b));
  /* La edad se mide contra el momento en que se leyo y con la hora real: si la pestaña estuvo dormida, lo viejo es
     la lectura y no la Raspberry. Una lectura de hace mas de 10 minutos no se usa. */
  const leido = e.raspberry && e.raspberry.leido || ahora, fresca = Math.abs(ahora - leido) < 600000, real = ahora + reloj.desfase;
  const min = fresca && e.raspberry && e.raspberry.revisado ? Math.max(0, (leido + reloj.desfase - new Date(e.raspberry.revisado)) / 60000) : null, callada = min !== null && min > RASPBERRY.aviso, sinDatos = fresca && !callada && e.raspberry && e.raspberry.estado && e.raspberry.estado !== "ok";
  /* Una copia reciente todavia sirve: con una publicacion fallida se pregunta seguido y GitHub puede quedarse sin cupo. */
  const falla = (e.github && (!e.github.copia || ahora - e.github.cuando < 3600000) && e.github.repos || []).find(r => r.publicacion && r.publicacion.estado === "fallo"), github = avisoDe(e, "github", ahora), google = avisoDe(e, "google", ahora);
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
    if (rotas.length) revisa.push({ icono: "i-alto", largo: "No se pueden leer los datos de " + rotas.map(b => b.nombre).join(" ni de "), corto: "sin leer", mal: true });
    if (min !== null) revisa.push(callada ? { icono: "i-antena", largo: "La Raspberry no revisa desde " + haceCuanto(e.raspberry.revisado, real), corto: haceCuanto(e.raspberry.revisado, real), mal: true }
      : { icono: "i-antena", largo: "La Raspberry revisó " + haceCuanto(e.raspberry.revisado, real), corto: haceCuanto(e.raspberry.revisado, real) });
    revisa.sort((a, b) => (b.mal ? 1 : 0) - (a.mal ? 1 : 0));
  }
  const probar = { icono: "i-repetir", texto: "Probar de nuevo", accion: "revisar" }, dia = (clima, titulo, detalle, remedios, pieza) => ({ clima, titulo, detalle, remedios: remedios || [], pieza: pieza || null, revisa });

  if (sinRed) return dia("neblina", "Sin internet", "Ves lo último que se guardó en este equipo. Los accesos vuelven a funcionar cuando haya conexión.", e.enLinea ? [probar] : []);     /* si el equipo cree que hay red, no avisara cuando vuelva */
  if (abiertas.length) return dia("caido", "Base de datos abierta", "Cualquiera en internet puede leer la de " + abiertas.map(b => b.nombre).join(" y la de ") + ". Cierra las reglas ahora.",
    [{ icono: "i-reglas", texto: "Ver las reglas", url: FIREBASE + abiertas[0].proyecto + "/firestore/rules" }, probar], abiertas[0].id);
  if (caidas.length) {
    const c = caidas[0], x = e.paginas[c.id], siguen = apps.length - caidas.length;
    return dia("caido", caidas.length === apps.length ? "Tormenta sobre tus páginas" : "Tormenta sobre " + caidas.map(a => a.nombre).join(" y "),
      (x.codigo === 404 ? "GitHub dice que la página no existe" : x.codigo ? "Responde con error " + x.codigo : "No responde") + (x.desde && ahora - x.desde > 60000 ? " desde " + haceCuanto(x.desde, ahora) : "") + "." + (siguen ? cuantas(siguen, " La otra página sigue bien.", " Tus otras " + (siguen === 2 ? "dos" : siguen) + " páginas siguen bien.") : ""),
      [probar, { icono: "i-publicar", texto: "Ver la publicación", url: GH + c.repo + "/deployments" }], c.id);
  }
  /* Primero lo que falla aqui y se puede arreglar. Un aviso oficial solo nubla el cielo si no hay nada mas que decir. */
  const oficial = google && !google.ok ? { texto: " Google avisa de problemas en " + google.que + (google.donde ? ", " + google.donde : "") + ": puede no depender de ti.", boton: { icono: "i-fuera", texto: "Ver el aviso oficial", url: "https://status.cloud.google.com/" } } : null;
  if (mudas.length) return dia("aviso", "Cielo nublado", "La base de " + mudas.map(b => b.nombre).join(" y la de ") + " no contestó." + (oficial ? oficial.texto : " Puede ser tu red o Firebase."), [probar].concat(oficial ? oficial.boton : []), mudas[0].id);
  if (rotas.length) {
    /* Cada base puede fallar por algo distinto: se dice el motivo de cada una. */
    const motivos = [...new Set(rotas.map(errorDe))], CONSOLA = { cuota: ["i-uso", "Ver el uso", "/firestore/usage"], permiso: ["i-reglas", "Ver las reglas", "/firestore/rules"] };
    const texto = motivos.length > 1 ? rotas.map(b => b.nombre + ": " + explicarError(errorDe(b))).join(" ") : rotas.map(b => b.nombre).join(" ni de ") + ". " + explicarError(motivos[0]);
    const botones = motivos.filter(x => CONSOLA[x]).map(x => ({ icono: CONSOLA[x][0], texto: CONSOLA[x][1], url: FIREBASE + rotas.find(b => errorDe(b) === x).proyecto + CONSOLA[x][2] })), suya = oficial && motivos.some(x => x === "servidor" || x === "sin-red") ? oficial : null;
    return dia("aviso", "Cielo nublado", (motivos.length > 1 ? "No se pueden leer tus datos. " : "No se pueden leer los datos de ") + texto + (suya ? suya.texto : ""), [probar].concat(botones, suya ? suya.boton : []), rotas[0].id);
  }
  if (falla) return dia("aviso", "Cielo nublado", "La última publicación de " + falla.nombre + " falló" + (falla.publicacion.cuando ? " " + haceCuanto(falla.publicacion.cuando, real) : "") + ". Sigue en línea la versión anterior.", [{ icono: "i-publicar", texto: "Ver el error", url: falla.publicacion.url }, probar], (apps.find(a => a.repo === falla.nombre) || {}).id);
  if (callada) return dia("aviso", "Cielo nublado", "La Raspberry no revisa desde " + haceCuanto(e.raspberry.revisado, real) + ". " + (min > RASPBERRY.grave ? "Mira que esté encendida y con internet." : "Lo último de Diamante+ puede estar viejo."), [probar], "diamante");
  if (sinDatos) return dia("aviso", "Cielo nublado", "La Raspberry está viva, pero el servicio que entrega las partidas no respondió. Se reintenta solo.", [probar], "diamante");
  if (github && !github.ok) return dia("aviso", "Cielo nublado", "GitHub avisa de problemas" + (github.que ? " en " + github.que : "") + ". No depende de ti: espera a que lo arreglen.", [{ icono: "i-fuera", texto: "Ver el aviso oficial", url: "https://www.githubstatus.com/" }]);
  return dia("bien", listas && probadas ? "Cielo despejado" : "Mirando el cielo…", null);
}
