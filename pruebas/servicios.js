"use strict";
/* Lo que necesitan las pruebas del panel: un dominio de mentira con las rutas de
   GitHub Pages (/, /panel/, /rutina/, /diamante-plus/), y GitHub, Firebase y Google simulados
   con datos inventados. Nada sale a internet. */
const fs = require("fs"), path = require("path"), http = require("http"), { RAIZ, RUTINA, semilla } = require("./apoyo.js");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };

/* caidas: rutas que responden 404 o 500 para simular una pagina caida. Los archivos se pueden
   reusar 10 minutos, como en GitHub Pages. Se puede cambiar en marcha: .caidas, .version (sirve el
   panel como si se hubiera publicado esa version) y .cuelga (rutas que aceptan y nunca contestan). */
function dominio(caidas = {}) {
  const yo = { caidas }, srv = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, "http://x").pathname), fin = (c, t, x) => { r.writeHead(c, { "Content-Type": t || "text/html", "Cache-Control": c === 200 ? "max-age=600" : "no-store" }); r.end(q.method === "HEAD" ? undefined : x); };
    if (yo.cuelga && yo.cuelga.test(p)) return;
    if (caidas[p]) return fin(caidas[p]);
    if (p === "/") return fin(200, "text/html", "<!DOCTYPE html><title>Chuta</title><h1>Chuta, Mi PC!</h1>");
    if (p === "/diamante-plus/") return fin(200, "text/html", "<!DOCTYPE html><title>Diamante+</title><h1>Diamante+</h1>");
    const [pre, raiz] = [["/panel/", RAIZ], ["/rutina/", RUTINA]].find(x => p.startsWith(x[0])) || []; if (!pre) return fin(404);
    const f = path.join(raiz, p.slice(pre.length).replace(/(^|\/)$/, "$1index.html"));
    if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return fin(404);
    let x = fs.readFileSync(f); if (yo.version && /(panel|^)\/?(index\.html|sw\.js)$/.test(path.relative(RAIZ, f))) x = x.toString().replace(/(\?v=|VERSION = ")[\d.]+/g, "$1" + yo.version);
    fin(200, TIPOS[path.extname(f)] || "application/octet-stream", x);
  });
  return new Promise(ok => srv.listen(0, "127.0.0.1", () => ok(Object.assign(yo, { url: `http://127.0.0.1:${srv.address().port}`, cerrar: () => srv.close() }))));
}

/* ---------- Firestore por REST, con reglas de verdad: cada base solo lee su dueño ---------- */
const aRest = v => v === null ? { nullValue: null } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: v.length ? { values: v.map(aRest) } : {} } : typeof v === "object" ? { mapValue: { fields: campos(v) } }
  : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v } : { stringValue: v };
const campos = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, aRest(v)]));
/* Una foto de celular: vertical, para que se note si algo la estira. */
const FOTO = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="810" height="1080"><rect width="810" height="1080" fill="#888"/></svg>');

function basesDePrueba(ahora) {
  const d = semilla("2026-12-21"), rutina = {}, mapa = (l, k, v) => Object.fromEntries(l.map(x => [x[k], x[v]]));
  for (const r of d.registros) rutina[`usuarios/u1/registros/${r.fecha}_${r.sesion}`] = r;
  rutina["usuarios/u1/datos/principal"] = { pesos: mapa(d.pesos, "fecha", "kg"), cinturas: mapa(d.cinturas, "fecha", "cm"), medidas: Object.fromEntries(d.medidas.map(({ fecha, ...x }) => [fecha, x])), diario: d.diario, semanal: {}, metas: { peso: { kg: 75 } } };
  for (const t of ["frente", "lado"]) rutina[`usuarios/u1/fotos/2026-11-28_${t}`] = { fecha: "2026-11-28", tipo: t, img: FOTO };
  const partida = (i, gano) => ({ id: `0000000${i}-aaaa-bbbb-cccc-dddddddddddd`, inicio: new Date(ahora - (i * 26 + 5) * 3600e3).toISOString(), dia: "2026-12-2" + (3 - (i % 3)), mapa: ["Lotus", "Haven", "Bind"][i % 3], agente: ["Clove", "Reyna", "KAY/O"][i % 3], gano, marcador: gano ? [13, 8] : [7, 13], k: 17 - i, m: 12, a: 3, dano: 127.5 + i, nota: null, rr: gano ? 19 : -14, frase: "Jugaste bien y se perdió: segundo de los diez jugadores de la sala." });
  const lista = [0, 1, 1, 0, 0, 1, 1, 0, 1, 1].map((g, i) => partida(i, g)), json = x => ({ json: JSON.stringify(x), actualizado: new Date(ahora - 2 * 3600e3) });
  const diamante = {
    "diamante/meta": json({ version: "2.0.0", documentos: 2, partidas_total: 10, desde: "2026-10-20", rango: { rango: "Diamond 2", rr: 91, elo: 1691, faltan: 9 }, ultima: { id: lista[0].id, inicio: lista[0].inicio, mapa: "Lotus", agente: "Clove", gano: 0, marcador: [7, 13] }, huellas: { partidas: "h1" } }),
    "diamante/partidas": json({ lista }), "diamante/latido": { revisado: new Date(ahora - 4 * 60000), estado: "ok" }, "diamante/plan": json({ inicio: "2026-12-07", maximo_dia: 3, reglas: ["Para tras 2 derrotas"], semanas: [] }), "diamante/clips": json({ clips: [], errores: [] })
  };
  const largo = JSON.stringify({ comparacion: [{ clave: "hs", yo: 24, otros: 21 }], agentes: [], rr: lista.map((p, i) => [p.inicio, 1600 + i * 9, p.rr, p.id]) }), corte = 90;
  diamante["diamante/stats"] = { partes: 2, actualizado: new Date(ahora) }; diamante["diamante/stats__1"] = { json: largo.slice(0, corte) }; diamante["diamante/stats__2"] = { json: largo.slice(corte) };
  for (const p of lista) diamante[`diamante/partida_${p.id}`] = json({ ...p, rondas_detalle: [{ n: 1, lado: 0, gano: 1, k: 2 }, { n: 2, lado: 0, gano: 0, k: 0 }] });
  return { "rutina-9572d": rutina, "diamante-plus": diamante };
}
/* Devuelve [estado, cuerpo]. o.abierta = proyecto sin reglas; o.niega = proyecto que rechaza la cuenta;
   o.falla = codigo de error para todo lo que se lee con sesion; o.tropiezo = cuantas lecturas fallan antes
   de volver a la normalidad. */
function firestore(bases, o, metodo, url, cabeceras, cuerpo) {
  const m = /projects\/([^/]+)\/databases\/\(default\)\/documents\/?([^?]*)/.exec(decodeURIComponent(url.pathname)), [, proy, resto] = m, docs = bases[proy], niega = [403, { error: { code: 403, message: "Missing or insufficient permissions.", status: "PERMISSION_DENIED" } }];
  o.pedidos.push(`${metodo} ${proy} ${resto}${url.search}`);
  if (!cabeceras.authorization) return o.abierta === proy ? [200, { documents: [] }] : niega;
  if (o.tropiezo > 0) { o.tropiezo--; return [503, { error: { message: "tropiezo simulado" } }]; }
  if (o.falla) return [o.falla, { error: { message: "falla simulada" } }];
  if (cabeceras.authorization !== `Bearer token-${proy}` || o.niega === proy) return niega;
  const armar = (k, masc) => { const v = docs[k], x = masc.length ? Object.fromEntries(Object.entries(v).filter(([c]) => masc.includes(c))) : v; return { name: `projects/${proy}/databases/(default)/documents/${k}`, fields: campos(x), createTime: "2026-11-23T12:00:00Z", updateTime: "2026-12-21T23:00:00Z" }; };
  const masc = url.searchParams.getAll("mask.fieldPaths"), hijos = p => Object.keys(docs).filter(k => k.startsWith(p + "/") && !k.slice(p.length + 1).includes("/"));
  if (/:run/.test(resto)) {
    const padre = resto.replace(/:run.*/, ""), q = cuerpo.structuredQuery || cuerpo.structuredAggregationQuery.structuredQuery, ks = hijos(`${padre}/${q.from[0].collectionId}`);
    if (/Aggregation/.test(resto)) return [200, [{ result: { aggregateFields: { n: { integerValue: String(ks.length) } } } }]];
    const f = q.where.fieldFilter; return [200, ks.filter(k => docs[k][f.field.fieldPath] >= f.value.stringValue).map(k => ({ document: armar(k, []) }))];
  }
  if (docs[resto]) return [200, armar(resto, masc)];
  const ks = hijos(resto); if (!ks.length) return [404, { error: { code: 404 } }];
  if (/desc/.test(url.searchParams.get("orderBy") || "")) ks.sort().reverse();
  const n = +url.searchParams.get("pageSize") || 100, ini = +url.searchParams.get("pageToken") || 0;
  return [200, { documents: ks.slice(ini, ini + n).map(k => armar(k, masc)), nextPageToken: ini + n < ks.length ? String(ini + n) : undefined }];
}

/* El SDK de sesion de mentira: guarda quien entro en localStorage. */
const SDK = {
  app: "export const initializeApp = (c, n) => ({ c, n: n || '[DEFAULT]' });",
  auth: `const N = globalThis.SDKP = { apps: [] }; const quien = p => JSON.parse(localStorage.getItem("dentro") || "[]").includes(p);
    export const indexedDBLocalPersistence = 1, browserLocalPersistence = 2, browserPopupRedirectResolver = 3;
    export const initializeAuth = (app, o) => { const a = { p: app.c.projectId, n: app.n, con: !!o.popupRedirectResolver, oyen: [] }; N.apps.push(a); return a; };
    const usuario = a => quien(a.p) ? { uid: "u1", email: "prueba@ejemplo.com", getIdToken: async () => "token-" + a.p } : null;
    export const onAuthStateChanged = (a, f) => { a.oyen.push(f); setTimeout(() => f(usuario(a)), 10); };
    export class GoogleAuthProvider { setCustomParameters(x) { N.pista = x; } }
    const poner = (p, si) => { const l = JSON.parse(localStorage.getItem("dentro") || "[]").filter(x => x !== p); if (si) l.push(p); localStorage.setItem("dentro", JSON.stringify(l)); };
    export const signInWithPopup = async a => { if (globalThis.sinVentanas) throw Object.assign(new Error("no"), { code: "auth/popup-blocked" }); poner(a.p, true); a.oyen.forEach(f => f(usuario(a))); };
    export const signOut = async a => { poner(a.p, false); a.oyen.forEach(f => f(null)); };`
};
/* Respuestas de la API publica de GitHub. o.githubCaido, o.sinDetalle (o el nombre de un solo repo),
   o.publicacion ("failure"), o.avisoGithub. Lo pedido queda en o.github. La lista viene por la ultima
   subida a cualquier rama, que no es el orden de los cambios. */
const DIAS = { panel: .3, rutina: 3, "diamante-plus": 5, "chutamipc.github.io": 32 };
function github(o, ruta) {
  o.github.push(ruta);
  if (o.githubCaido) return [403, { message: "API rate limit exceeded" }];
  if (/^\/users\//.test(ruta)) return [200, ["chutamipc.github.io", "rutina", "diamante-plus", "nuevo-proyecto", "panel"].map((n, i) => ({ name: n, html_url: `https://github.com/chutamipc/${n}`, description: null, pushed_at: `2026-12-2${4 - i}T19:18:12Z`, has_pages: i !== 3, default_branch: "main", fork: false, archived: false }))];
  const n = ruta.split("/")[3];
  if (o.sinDetalle === true || o.sinDetalle === n) return [403, { message: "API rate limit exceeded" }];
  if (/commits/.test(ruta)) return [200, [{ sha: "a7900af623435a6f", html_url: "https://github.com/x", commit: { message: n === "rutina" ? "Tablero nuevo, dieta de 3 comidas y arreglos de datos (#3)\n\nDetalle" : "<img src=x onerror=alert(1)> Página 2.0.1", committer: { date: new Date(Date.now() - DIAS[n] * 864e5).toISOString() } } }]];
  return [200, { workflow_runs: [{ name: "pages build and deployment", path: "dynamic/pages/pages-build-deployment", status: "completed", conclusion: o.publicacion && n === "rutina" ? o.publicacion : "success", updated_at: "2026-12-22T19:19:01Z", html_url: "https://github.com/x/actions/runs/1" }] }];
}
/* Conecta todo lo simulado a un contexto de Playwright. */
async function simular(cx, o = {}) {
  o.pedidos = []; o.github = []; const bases = basesDePrueba(o.ahora || Date.now()); o.fuera = [];
  await cx.route(u => u.hostname !== "127.0.0.1", async r => {
    const q = r.request(), u = new URL(q.url()), json = ([c, x]) => r.fulfill({ status: c, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" }, body: JSON.stringify(x) });
    if (o.sinRed) return r.abort();
    if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    if (u.hostname === "firestore.googleapis.com") return json(firestore(bases, o, q.method(), u, q.headers(), q.postDataJSON()));
    if (u.hostname === "api.github.com") return json(github(o, u.pathname));
    if (u.hostname === "www.githubstatus.com") return json([200, { components: [{ name: "Pages", status: o.avisoGithub ? "major_outage" : "operational" }, { name: "Copilot", status: "major_outage" }] }]);
    if (u.hostname === "status.cloud.google.com") return json([200, [{ end: "2026-10-20T12:08:00+00:00", affected_products: [{ title: "Cloud Firestore" }] }, { affected_products: [{ title: "Vertex AI" }] }]]);
    const m = /firebase-(app|auth)\.js/.exec(u.pathname);
    if (m && !o.sinSdk) return r.fulfill({ contentType: "text/javascript", headers: { "Access-Control-Allow-Origin": "*" }, body: SDK[m[1]] });
    o.fuera.push(q.url()); return r.abort();
  });
  return o;
}
module.exports = { dominio, simular, semilla };
