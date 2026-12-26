"use strict";
/* Las bases de datos (Firebase). SOLO LECTURA: en este archivo no hay ninguna
   funcion que escriba ni borre datos, y pedirBase() se niega a mandar cualquier
   cosa que no sea una consulta.
   - Sesion: se usa la que ya tienes abierta en Rutina y en Diamante+. Las tres
     paginas estan en el mismo dominio y Firebase la guarda en el navegador con
     la clave y el nombre de la app, que aqui son los mismos.
   - Datos: con la API REST de Firestore y tu sesion, que respeta las reglas de
     cada base. No se carga el SDK de Firestore para no tocar la copia sin
     internet que guardan las apps. */
const SDK_FIREBASE = "https://www.gstatic.com/firebasejs/12.9.0/";
const nube = { sdk: null, cargando: null, intentos: 0, sesiones: {}, avisar: () => {} };
const sesionDe = id => nube.sesiones[id] || { estado: "cargando", usuario: null };
const baseDe = id => ACCESOS.bases.find(b => b.id === id);

/* ---------- Sesion ---------- */

/* Mira si ya hay sesion guardada, sin crear nada en el navegador. Con sesion no
   hace falta cargar las ventanas de Google, que en el celular retrasan el
   arranque uno o dos segundos por cada base. */
function haySesionGuardada(base) {
  const clave = "firebase:authUser:" + base.config.apiKey + ":" + (base.app || "[DEFAULT]");
  try { if (localStorage.getItem(clave)) return Promise.resolve(true); } catch (e) { /* sin permiso: se mira en IndexedDB */ }
  return new Promise(listo => {
    let pedido;
    try { pedido = indexedDB.open("firebaseLocalStorageDb"); } catch (e) { listo(false); return; }
    pedido.onupgradeneeded = () => pedido.transaction.abort();      /* no existia: no la crea */
    pedido.onerror = ev => { ev.preventDefault(); listo(false); };
    pedido.onsuccess = () => {
      const bd = pedido.result;
      try {
        const buscar = bd.transaction("firebaseLocalStorage").objectStore("firebaseLocalStorage").getKey(clave);
        buscar.onsuccess = () => { listo(buscar.result !== undefined); bd.close(); };
        buscar.onerror = () => { listo(false); bd.close(); };
      } catch (e) { bd.close(); listo(false); }
    };
  });
}

function cargarNube() {
  if (nube.cargando) return nube.cargando;
  nube.cargando = (async () => {
    /* Tras un intento fallido el navegador recuerda el error de esa direccion: la siguiente vez se pide con otra. */
    const otra = nube.intentos++ ? "?i=" + nube.intentos : "";
    const [app, auth] = await Promise.all([import(SDK_FIREBASE + "firebase-app.js"), import(SDK_FIREBASE + "firebase-auth.js" + otra)]);
    nube.sdk = auth;
    await Promise.all(ACCESOS.bases.map(async b => {
      const con = await haySesionGuardada(b), opciones = { persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence] };
      if (!con) opciones.popupRedirectResolver = auth.browserPopupRedirectResolver;
      const x = nube.sesiones[b.id] = { estado: "cargando", usuario: null, auth: auth.initializeAuth(app.initializeApp(b.config, b.app || undefined), opciones) };
      x.lista = new Promise(ok => auth.onAuthStateChanged(x.auth, u => { x.usuario = u || null; x.estado = u ? "dentro" : "fuera"; ok(); nube.avisar(b.id); }));
    }));
  })().catch(e => {
    nube.cargando = null;
    ACCESOS.bases.forEach(b => { nube.sesiones[b.id] = { estado: "sin-red", usuario: null }; nube.avisar(b.id); });
    throw e;
  });
  return nube.cargando;
}

/* Devuelve null si se entro (o se cerro la ventana), o un mensaje para mostrar. */
async function entrar(id) {
  try { await cargarNube(); } catch (e) { return "No hay conexión con Google. Revisa tu internet y toca otra vez."; }
  /* Recien conectado puede que la sesion ya exista: entonces no hace falta la ventana de Google. */
  if (sesionDe(id).estado === "cargando") { await sesionDe(id).lista; if (sesionDe(id).usuario) return null; }
  const proveedor = new nube.sdk.GoogleAuthProvider(), otra = Object.values(nube.sesiones).find(x => x.usuario && x.usuario.email);
  if (otra) proveedor.setCustomParameters({ login_hint: otra.usuario.email });
  try {
    await nube.sdk.signInWithPopup(sesionDe(id).auth, proveedor, nube.sdk.browserPopupRedirectResolver);
    return null;
  } catch (e) {
    const codigo = e && e.code || "";
    if (codigo === "auth/popup-closed-by-user" || codigo === "auth/cancelled-popup-request") return null;
    if (codigo === "auth/popup-blocked") return "El navegador bloqueó la ventana de Google. Permite las ventanas emergentes y toca otra vez.";
    if (codigo === "auth/network-request-failed") return "No hay conexión con Google. Revisa tu internet y toca otra vez.";
    if (codigo === "auth/unauthorized-domain") return "Este dominio no está autorizado en Firebase. Agrégalo en Authentication, Configuración, Dominios autorizados.";
    return "No se pudo entrar (" + (codigo || "error desconocido") + "). Toca otra vez.";
  }
}
const salir = id => nube.sdk.signOut(sesionDe(id).auth);
/* Sin sesion se borra de este equipo lo mismo que borra cada app cuando no la hay, para que cerrar desde aqui
   no deje nada a la vista. Diamante+: sus copias, menos los pasos marcados y la ayuda ya vista. Rutina: solo la
   marca de que habia sesion (sus datos se quedan, porque tambien se usa sin cuenta). */
function limpiarEquipo(id) {
  try {
    if (id === "diamante") Object.keys(localStorage).filter(k => k.startsWith("diamante2:") && !k.startsWith("diamante2:pasos:") && k !== "diamante2:visto").forEach(k => localStorage.removeItem(k));
    if (id === "rutina" && localStorage.getItem("rutina-sesion") !== "local") localStorage.removeItem("rutina-sesion");
  } catch (e) { /* navegador sin almacenamiento */ }
}

/* ---------- Lectura por REST ---------- */

const raizRest = base => "https://firestore.googleapis.com/v1/projects/" + base.proyecto + "/databases/(default)/documents";
const rutaRest = ruta => ruta.split("/").map(encodeURIComponent).join("/");

/* Los errores llevan un codigo corto para poder explicar que paso. */
function errorDeBase(estado, cuerpo) {
  const codigo = estado === 401 ? "sesion" : estado === 403 ? "permiso" : estado === 429 ? "cuota" : estado >= 500 ? "servidor" : "peticion";
  return Object.assign(new Error(cuerpo && cuerpo.error && cuerpo.error.message || "HTTP " + estado), { codigo, estado });
}
async function pedirBase(base, ruta, cuerpo) {
  /* En esta API, mandar un cuerpo a una coleccion crea un documento. Solo pasan las dos consultas que lo necesitan. */
  if (cuerpo && !/:run(Aggregation)?Query$/.test(ruta)) throw Object.assign(new Error("El panel solo lee"), { codigo: "peticion" });
  const u = sesionDe(base.id).usuario;
  if (!u) throw Object.assign(new Error("Sin sesión"), { codigo: "sesion" });
  for (let renovar = false, tropiezo = false; ;) {
    let r = null, corte = null;
    try {
      const token = await u.getIdToken(renovar);
      r = await fetch(raizRest(base) + ruta, {
        method: cuerpo ? "POST" : "GET", body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(25000),
        cache: "no-store",      /* tus datos no quedan en el disco del navegador al cerrar sesion */
        headers: Object.assign({ Authorization: "Bearer " + token }, cuerpo ? { "Content-Type": "application/json" } : {})
      });
    } catch (e) { corte = e; }
    /* Un fallo suelto no cuenta: se pide otra vez. Si ya se esperaron 25 segundos, no. */
    if (!tropiezo && (corte ? corte.name !== "TimeoutError" : r.status >= 500)) { tropiezo = true; await espera(1500); continue; }
    if (corte) throw Object.assign(new Error("Sin conexión con la base"), { codigo: "sin-red" });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    if (r.status === 401 && !renovar) { renovar = true; continue; }      /* sesion vencida: se renueva una vez */
    throw errorDeBase(r.status, await r.json().catch(() => null));
  }
}

/* Un documento: { id, ruta, datos, cambiado, creado, bytes } o null si no existe. */
async function leerDocumento(base, ruta, campos) {
  const mascara = (campos || []).map(c => "mask.fieldPaths=" + encodeURIComponent(c)).join("&");
  const d = await pedirBase(base, "/" + rutaRest(ruta) + (mascara ? "?" + mascara : ""));
  return d && deFirestore(d);
}
/* Una pagina de una coleccion, de mas nuevo a mas viejo si se da un campo de orden. { docs, siguiente } */
async function leerColeccion(base, ruta, o) {
  const q = new URLSearchParams(); o = o || {};
  q.set("pageSize", o.cuantos || 100);
  if (o.pagina) q.set("pageToken", o.pagina);
  if (o.orden) q.set("orderBy", o.orden);
  (o.campos || []).forEach(c => q.append("mask.fieldPaths", c));
  const r = await pedirBase(base, "/" + rutaRest(ruta) + "?" + q);
  return { docs: (r && r.documents || []).map(deFirestore), siguiente: r && r.nextPageToken || null };
}
/* Documentos con campo >= valor (por ejemplo, las sesiones de esta semana). */
async function leerDesde(base, ruta, campo, valor) {
  const partes = ruta.split("/"), coleccion = partes.pop();
  const r = await pedirBase(base, "/" + rutaRest(partes.join("/")) + ":runQuery", { structuredQuery: {
    from: [{ collectionId: coleccion }], where: { fieldFilter: { field: { fieldPath: campo }, op: "GREATER_THAN_OR_EQUAL", value: { stringValue: valor } } },
    orderBy: [{ field: { fieldPath: campo } }], limit: 50 } });
  return (r || []).filter(x => x.document).map(x => deFirestore(x.document));
}
async function contar(base, ruta) {
  const partes = ruta.split("/"), coleccion = partes.pop();
  const r = await pedirBase(base, "/" + rutaRest(partes.join("/")) + ":runAggregationQuery", { structuredAggregationQuery: {
    structuredQuery: { from: [{ collectionId: coleccion }] }, aggregations: [{ alias: "n", count: {} }] } });
  const n = r && r[0] && r[0].result && r[0].result.aggregateFields.n;
  return n ? Number(n.integerValue) : 0;
}

/* Pregunta sin sesion, a proposito: si la base esta cerrada responde 403. Un 200, o
   "ese documento no existe", significa que las reglas dejaron pasar a un desconocido. */
async function probarRuta(base, ruta) {
  /* Como con las paginas, un fallo suelto no cuenta: se pregunta dos veces. */
  for (let intento = 0; intento < 2; intento++) {
    if (intento) await espera(1500);
    try {
      const r = await fetch(raizRest(base) + "/" + rutaRest(ruta) + "?pageSize=1", { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(12000) });
      if (r.status === 403 || r.status === 401) return "cerrada";
      if (r.ok || r.status === 404 && /Document "/.test(await r.text())) return "abierta";
    } catch (e) { /* no contesto */ }
  }
  return "sin-respuesta";
}
async function probarCandado(base) {
  const r = await Promise.all(base.candado.map(ruta => probarRuta(base, ruta)));
  return ["abierta", "sin-respuesta"].find(x => r.includes(x)) || "cerrada";
}

/* ---------- De Firestore a datos normales ---------- */

function deFirestore(d) {
  const corte = d.name.indexOf("/documents/") + 11;
  return { ruta: d.name.slice(corte), id: d.name.slice(d.name.lastIndexOf("/") + 1), datos: camposDe(d.fields), creado: d.createTime || null, cambiado: d.updateTime || null, bytes: bytesDe(d.fields) };
}
const camposDe = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, valorDe(v)]));
function valorDe(v) {
  const tipo = Object.keys(v)[0], x = v[tipo];
  if (tipo === "integerValue" || tipo === "doubleValue") return Number(x);
  if (tipo === "timestampValue") return new Date(x);
  if (tipo === "mapValue") return camposDe(x.fields);
  if (tipo === "arrayValue") return (x.values || []).map(valorDe);
  if (tipo === "nullValue" || tipo === undefined) return null;
  if (tipo === "geoPointValue") return { latitud: x.latitude || 0, longitud: x.longitude || 0 };
  return x;                                               /* texto, si o no, bytes y referencias */
}
/* Tamano aproximado, con las reglas de Firestore: nombre + 1 y el valor. */
const letras = new TextEncoder();
const bytesDe = f => Object.entries(f || {}).reduce((n, [k, v]) => n + letras.encode(k).length + 1 + bytesValor(v), 0);
function bytesValor(v) {
  const tipo = Object.keys(v)[0], x = v[tipo];
  if (tipo === "mapValue") return bytesDe(x.fields);
  if (tipo === "arrayValue") return (x.values || []).reduce((n, y) => n + bytesValor(y), 0);
  if (tipo === "stringValue" || tipo === "referenceValue") return letras.encode(x).length + 1;
  if (tipo === "bytesValue") return Math.floor(x.length * 3 / 4);
  return tipo === "booleanValue" || tipo === "nullValue" ? 1 : tipo === "geoPointValue" ? 16 : 8;
}
