"use strict";
/* Pruebas del panel "Mis nubes", con datos inventados y sin internet.
   Uso: node pruebas/panel.js  (necesita Playwright). Un grupo: node pruebas/panel.js visor */
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), vm = require("vm");
const { RAIZ, RUTINA, prueba, cierre } = require("./apoyo.js"), { dominio, simular, semilla } = require("./servicios.js");
const P = RAIZ, leer = f => fs.readFileSync(path.join(P, f), "utf8"), AHORA = Date.parse("2026-12-22T17:00:00Z");

/* Los archivos sin pantalla, para probar las cuentas. */
function motor() {
  const c = { console, URL, URLSearchParams, Intl, TextEncoder, AbortSignal, navigator: { onLine: true }, location: { search: "" }, document: {}, Node: class {}, localStorage: { getItem: () => null, setItem() {} } };
  vm.createContext(c); vm.runInContext(["util", "accesos", "momentos", "github", "nube", "estado", "visor", "ventanas"].map(f => leer(`js/${f}.js`)).join("\n"), c); return x => vm.runInContext(x, c);
}

async function calculos() {
  const m = motor(), val = x => JSON.stringify(m(x));
  /* Publicacion: versiones iguales en todos lados y nada privado ni que escriba en la base. */
  const html = leer("index.html"), sw = leer("sw.js"), v = /VERSION = "([\d.]+)"/.exec(sw)[1], js = fs.readdirSync(path.join(P, "js"));
  prueba("La version es la misma en index.html y sw.js", [...html.matchAll(/\?v=([\d.]+)/g)].every(x => x[1] === v), v);
  prueba("sw.js guarda todos los archivos de codigo", js.every(f => sw.includes(`"js/${f}"`)), js);
  prueba("Todos los iconos que se usan existen", js.flatMap(f => [...leer(`js/${f}`).matchAll(/"([im]-[a-z]+)"/g)].map(x => x[1])).every(i => html.includes(`id="${i}"`)));
  const codigo = js.map(f => leer(`js/${f}`)).join("\n");
  prueba("El codigo no puede escribir en las bases", !/PATCH|PUT|DELETE|:commit|:write|:batchWrite|setDoc|updateDoc|deleteDoc/.test(codigo) && !/firebase-firestore/.test(codigo));
  prueba("No usa innerHTML ni codigo en texto", !/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/.test(codigo));
  prueba("Sin estilos ni codigo dentro del HTML (la CSP los bloquea)", !/ style=| on[a-z]+=|<style|<script>/.test(html));
  prueba("Solo los correos y numeros que ya son publicos", [...(codigo + html).matchAll(/[\w.]+@[\w.]+\.\w+/g)].every(x => x[0] === "chutamipc.ec@gmail.com"), [...(codigo + html).matchAll(/[\w.]+@[\w.]+\.\w+/g)].map(x => x[0]));
  prueba("La configuracion de Rutina es la misma que usa la app", fs.readFileSync(path.join(RUTINA, "js/nube.js"), "utf8").includes(m("ACCESOS.bases[0].config.apiKey")));

  prueba("Un enlace peligroso no pasa", m(`["javascript:alert(1)", " JaVaScript:1", "data:text/html,x", "vbscript:x", "blob:https://a/b"].every(u => !enlaceSeguro(u))`) && m(`["https://a.b", "/rutina/", "mailto:a@b.c", "#x"].every(enlaceSeguro)`));
  prueba("Las direcciones propias se completan y se limpian", val(`["sophos.com", "192.168.1.5:8443/x", "http://nas.local", "javascript:alert(1)", "https://u:clave@x.com", "ftp://x", "", "hola mundo"].map(limpiarUrl)`) === JSON.stringify(["https://sophos.com/", "https://192.168.1.5:8443/x", "http://nas.local/", null, null, null, null, null]), val(`["sophos.com","192.168.1.5:8443/x","http://nas.local","javascript:alert(1)","https://u:clave@x.com","ftp://x","","hola mundo"].map(limpiarUrl)`));
  prueba("Hace cuanto", val(`[30e3, 4*6e4, 7.2e6, 9e7, 3*864e5, 32*864e5, 400*864e5].map(t => haceCuanto(1e12, 1e12 + t))`) === JSON.stringify(["hace un momento", "hace 4 min", "hace 2 h", "hace 1 día", "hace 3 días", "hace un mes", "hace un año"]));
  prueba("Hora de Ecuador", m(`horaEcuador(Date.parse("2026-12-22T23:30:00Z"))`) === 18.5);
  prueba("Tipos de Firestore", val(`camposDe({ a: { integerValue: "7" }, b: { doubleValue: 1.5 }, c: { nullValue: null }, d: { arrayValue: {} }, e: { mapValue: { fields: { x: { booleanValue: false } } } }, f: { timestampValue: "2026-12-22T00:00:00Z" }, g: { stringValue: "" }, h: { mapValue: {} } })`) === JSON.stringify({ a: 7, b: 1.5, c: null, d: [], e: { x: false }, f: "2026-12-22T00:00:00.000Z", g: "", h: {} }));

  /* El parte del tiempo: siempre manda lo mas grave. */
  const parte = cambios => m(`parteDelTiempo(Object.assign({ enLinea: true, paginas: { rutina: { ok: true }, diamante: { ok: true }, chuta: { ok: true } }, candados: { rutina: "cerrada", diamante: "cerrada" }, raspberry: { revisado: new Date(${AHORA} - 4 * 6e4), estado: "ok" }, github: { repos: [] }, servicios: {} }, ${cambios}), ${AHORA})`);
  let p = parte("{}");
  prueba("Todo bien: despejado", p.clima === "bien" && p.titulo === "Cielo despejado" && p.revisa.length === 3 && !p.remedios.length && /revisó hace 4 min/.test(p.revisa[2].largo), p);
  p = parte(`{ paginas: { rutina: { ok: true }, diamante: { ok: false, codigo: 500, desde: ${AHORA - 12 * 6e4} }, chuta: { ok: true } } }`);
  prueba("Una pagina caida: tormenta sobre ella", p.clima === "caido" && p.pieza === "diamante" && p.detalle === "Responde con error 500 desde hace 12 min. Tus otras dos páginas siguen bien." && p.revisa[0].mal, p);
  p = parte(`{ candados: { rutina: "abierta", diamante: "cerrada" }, paginas: { rutina: { ok: true }, diamante: { ok: false }, chuta: { ok: true } } }`);
  prueba("Una base abierta es lo mas grave", p.clima === "caido" && /abierta/.test(p.titulo) && /rutina-9572d\/firestore\/rules$/.test(p.remedios[0].url), p);
  p = parte(`{ raspberry: { revisado: new Date(${AHORA} - 200 * 6e4), estado: "ok" } }`);
  prueba("Raspberry callada: nublado", p.clima === "aviso" && p.pieza === "diamante" && /desde hace 3 h/.test(p.detalle) && /encendida/.test(p.detalle), p);
  prueba("Pestaña dormida: no culpa a la Raspberry por una lectura vieja", (x => x.clima === "bien" && x.revisa.length === 2)(parte(`{ raspberry: { revisado: new Date(${AHORA} - 69 * 6e4), leido: ${AHORA} - 65 * 6e4, estado: "ok" } }`)));
  prueba("Raspberry sin partidas: nublado", parte(`{ raspberry: { revisado: new Date(${AHORA}), estado: "sin_datos" } }`).clima === "aviso");
  prueba("Publicacion fallida: nublado", /de rutina falló/.test(parte(`{ github: { repos: [{ nombre: "rutina", publicacion: { estado: "fallo", url: "https://github.com/x" } }] } }`).detalle));
  prueba("GitHub con problemas: nublado y no es culpa tuya", /No depende de ti/.test(parte(`{ servicios: { github: { ok: false, que: "Pages", leido: ${AHORA} } } }`).detalle));
  prueba("Sin internet: neblina, aunque algo figure caido", parte(`{ enLinea: false, paginas: { rutina: { ok: false }, diamante: { ok: false }, chuta: { ok: false } } }`).clima === "neblina");
  prueba("Si no contesta nada, el problema es la red de aqui", parte(`{ paginas: { rutina: { ok: false, codigo: 0 }, diamante: { ok: false, codigo: 0 }, chuta: { ok: false, codigo: 0 } }, candados: { rutina: "sin-respuesta", diamante: "sin-respuesta" } }`).clima === "neblina");
  prueba("Si solo fallan las paginas, es GitHub", parte(`{ paginas: { rutina: { ok: false, codigo: 0 }, diamante: { ok: false, codigo: 0 }, chuta: { ok: false, codigo: 0 } } }`).titulo === "Tormenta sobre tus páginas");
  prueba("Sin revisar aun no promete nada", parte(`{ paginas: {}, candados: {}, raspberry: null }`).titulo === "Mirando el cielo…");
  prueba("Un aviso de hace rato ya no nubla el cielo", parte(`{ servicios: { github: { ok: false, que: "Pages", leido: ${AHORA - 20 * 6e4} } } }`).clima === "bien");
  prueba("Lo que falla aqui va antes que un aviso oficial", /de rutina falló/.test(parte(`{ servicios: { github: { ok: false, que: "Pages", leido: ${AHORA} } }, github: { repos: [{ nombre: "rutina", publicacion: { estado: "fallo", url: "https://github.com/x" } }] } }`).detalle));
  const firestore = f => `{ affected_products: [{ title: "Cloud Firestore" }], currently_affected_locations: [{ title: "London" }]${f || ""} }`;
  prueba("De Google solo cuenta lo abierto y de Firestore", m(`leerEstadoGoogle([${firestore(', end: "x"')}]).ok && !leerEstadoGoogle([${firestore()}]).ok && leerEstadoGoogle([{ affected_products: [{ title: "Vertex AI" }] }]).ok`));
  const conAviso = x => parte(`{ servicios: { google: Object.assign(leerEstadoGoogle([${firestore()}]), { leido: ${AHORA} }) }, ${x} }`);
  prueba("El aviso de Google explica una falla, pero no la inventa", conAviso("").clima === "bien" && /Google avisa de problemas en Cloud Firestore, London: puede no depender de ti/.test(conAviso(`candados: { rutina: "sin-respuesta", diamante: "cerrada" }`).detalle));
  p = parte(`{ bases: { rutina: { error: "cuota" } } }`);
  prueba("Si no entregan tus datos no esta despejado", p.clima === "aviso" && /datos de Mi rutina\. Se acabó la cuota/.test(p.detalle) && p.remedios.some(x => /firestore\/usage$/.test(x.url || "")) && p.revisa[0].mal, p);
  p = parte(`{ bases: { rutina: { error: "cuota" }, diamante: { error: "permiso" } } }`);
  prueba("Si cada base falla por algo distinto, dice los dos motivos", /Mi rutina: Se acabó la cuota.*Diamante\+: Esta cuenta no tiene permiso/.test(p.detalle) && p.remedios.length === 3, p);
  const fallida = min => parte(`{ github: { copia: true, cuando: ${AHORA - 6e4} - ${min} * 6e4, repos: [{ nombre: "rutina", publicacion: { estado: "fallo", url: "https://github.com/x" } }] } }`).clima;
  prueba("Sin cupo en GitHub, una publicacion fallida se sigue avisando con la copia de hace poco", fallida(20) === "aviso" && fallida(90) === "bien");
  prueba("Sin internet, solo ofrece probar si el equipo cree tener red", parte("{ enLinea: false }").remedios.length === 0 && parte(`{ paginas: { rutina: { ok: false, codigo: 0 }, diamante: { ok: false, codigo: 0 }, chuta: { ok: false, codigo: 0 } }, candados: { rutina: "sin-respuesta", diamante: "sin-respuesta" } }`).remedios.length === 1);
  m("reloj.desfase = 3600000"); p = parte(`{ raspberry: { revisado: new Date(${AHORA} + 56 * 6e4), leido: ${AHORA}, estado: "ok" } }`); m("reloj.desfase = 0");
  prueba("Con el reloj del equipo atrasado una hora, la Raspberry sigue bien", p.clima === "bien" && /revisó hace 4 min/.test(p.revisa[2].largo), p.revisa);
  prueba("El dia de Rutina cambia a las 3 am y ?fecha lo fija", val(`[enDia(diaRutina(new Date(2026, 11, 22, 2, 59))), enDia(diaRutina(new Date(2026, 11, 22, 3, 1))), lunesActual(new Date(2026, 11, 27, 12))]`) === `["2026-12-21","2026-12-22","2026-12-21"]` && (m(`location.search = "?fecha=2026-12-23"`), m("lunesActual()") === "2026-12-21") && (m(`location.search = ""`), true));
  const escribe = await m(`pedirBase(baseDe("rutina"), "/usuarios/u1/registros", { fields: {} }).then(() => "paso", e => e.message)`); prueba("Se niega a mandar algo que no sea una consulta", escribe === "El panel solo lee", escribe);
  prueba("Si la app cambia la forma de sus datos, el resumen aguanta", m(`["13-8", null, undefined, 5, {}].every(x => resumirDiamante({ ultima: { marcador: x } }, { lista: "x" }).ultima.marcador === "")`) && /forma de sus datos/.test(m("explicarError(undefined)")));

  /* Formas del visor. */
  prueba("Lista de fichas: tabla con lo largo al final", val(`formaDe([{ id: "0123456789012345678901234567", a: 1 }, { id: "0123456789012345678901234568", b: 2 }]).columnas`) === `["a","b","id"]`);
  prueba("Mapa por fecha: tabla, lo nuevo primero", val(`(f => [f.clave, f.filas.map(x => x.clave), f.columnas])(formaDe({ "2026-12-01": 80, "2026-12-03": 79 }))`) === `["fecha",["2026-12-03","2026-12-01"],["valor"]]`);
  prueba("Objeto comun: ficha; vacios y sueltos", val(`[formaDe({ a: 1, b: [1] }).tipo, formaDe([]).tipo, formaDe({}).tipo, formaDe(null).tipo, formaDe([[1, 2], [3, 4]]).columnas]`) === `["ficha","vacio","vacio","dato",["1","2"]]`);
  prueba("Ordena numeros como numeros y deja lo vacio al final", val(`[10, null, 9, 2].sort(comparar)`) === "[2,9,10,null]");
  prueba("Rango en espanol y el que sigue", val(`(d => [d.rango.nombre, d.rango.siguiente, d.ultima.imagen, d.racha.join("")])(resumirDiamante({ rango: { rango: "Diamond 3", rr: 1, faltan: 99 }, ultima: { id: 1, gano: null, marcador: [12, 12], mapa: "Bind", agente: "KAY/O" } }, { lista: [{ gano: 1 }, { gano: 0 }] }))`) === `["Diamante 3","Ascendente 1","kay-o","DV"]`);
  prueba("En Inmortal ya no hay barra de 100", m(`resumirDiamante({ rango: { rango: "Immortal 2", rr: 130, faltan: -30 } }, null).rango.siguiente`) === null);
  const igual = (v, subido = 5) => m(`(() => { const t = Date.now(), h = 36e5, r = { subido: new Date(t - ${subido} * h).toISOString() }; return sigueIgual(Object.assign({ subido: r.subido, leido: t - 2 * h, cambios: [], publicacion: { estado: "publicada" } }, ${v}), r); })()`);
  prueba("Lo guardado de un repo vale solo si nada pudo cambiar", igual("{}") && igual("{ publicacion: null }") && !m("sigueIgual(null, {})") && ["{ subido: 'otra' }", "{ leido: null }", "{ cambios: null }", "{ leido: t - 4.5 * h }", "{ publicacion: { estado: 'fallo' } }", "{ publicacion: { estado: 'publicando' } }"].every(v => !igual(v)) && !igual("{ leido: t - 25 * h }", 90) && igual("{ leido: t - 23 * h }", 90));
  prueba("Hay tinta y vidrio para cualquier hora", m(`Array.from({ length: 96 }, (_, i) => Momentos.en(i / 4)).every(x => x.tinta.c.every(isFinite) && typeof x.claro === "boolean" && x.g.length === 6)`));
}

async function pantalla(solo) {
  /* AISLADO: para lo que no puede simular respuestas. El proxy no existe, asi que solo llega a este equipo. */
  const nav = await chromium.launch(), errores = [], AISLADO = { proxy: { server: "http://127.0.0.1:9", bypass: "127.0.0.1" } };
  async function abrir(o = {}) {
    const srv = await dominio(o.caidas), ancho = o.ancho || 1440, cel = ancho < 700, cx = await nav.newContext({ viewport: { width: ancho, height: o.alto || (cel ? 844 : 900) }, isMobile: cel, hasTouch: cel, reducedMotion: "reduce", serviceWorkers: o.sw ? "allow" : "block", permissions: ["clipboard-read", "clipboard-write"] });
    /* Sin WebGL: el cielo real se revisa aparte, aqui importa que todo funcione. */
    await cx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === "webgl2" ? null : g.call(this, t, ...a); }; });
    const s = await simular(cx, o.simula || {}); await cx.addInitScript(x => { if (sessionStorage.getItem("ya")) return; sessionStorage.setItem("ya", "1"); for (const k in x) localStorage.setItem(k, JSON.stringify(x[k])); }, Object.assign(o.dentro ? { dentro: o.dentro } : {}, o.local));
    const p = await cx.newPage(); p.s = s; p.srv = srv; p.ancho = ancho; p.on("pageerror", e => errores.push(e.stack.slice(0, 300))); p.on("dialog", d => d.accept());
    p.on("console", m => { if (/error/.test(m.type()) && !/Failed to load resource|ERR_FAILED/.test(m.text())) errores.push(m.text().slice(0, 300)); });
    await p.goto(`${srv.url}/panel/?fecha=2026-12-22&hora=${o.hora || 12}${o.ancla || ""}`); await p.waitForFunction(o.espera || (() => /despejado|Tormenta|nublado|abierta|internet/.test(document.querySelector("#estado").textContent)), null, { timeout: 12000 }); return p;
  }
  /* Contra el ancho de la pantalla: en un celular innerWidth crece si algo se sale, y nunca avisaria. */
  const cabe = p => p.evaluate(w => document.documentElement.scrollWidth <= w, p.ancho);
  const txt = (p, s) => p.locator(s).first().innerText(), listo = (p, f, a) => p.waitForFunction(f, a, { timeout: 6000 }).then(() => true, () => false), AMBAS = ["rutina-9572d", "diamante-plus"],
    /* Lo mismo para una pregunta con espera: waitForFunction da por buena cualquier promesa. */
    hasta = async (p, f) => { for (let i = 0; i < 60; i++) { if (await p.evaluate(f)) return true; await p.waitForTimeout(100); } return false; }, DATOS = () => document.querySelectorAll(".cajones b").length >= 6;

  const grupos = {
    async inicio() {
      const p = await abrir({ dentro: AMBAS, espera: DATOS });
      prueba("Hoy toca lo mismo que dice Rutina", await listo(p, () => /Hoy toca Torso A/.test(document.querySelector("#vivo-rutina").textContent)) && /1 de 6 sesiones/.test(await txt(p, "#vivo-rutina")), await txt(p, "#vivo-rutina"));
      prueba("Rango y ultima partida de Diamante+", /Diamante 2/.test(await txt(p, "#vivo-diamante")) && /Derrota 7–13 en Lotus con Clove, −14 RR/.test(await txt(p, "#vivo-diamante")), await txt(p, "#vivo-diamante"));
      prueba("La Raspberry aparece con sesion", /Raspberry revisó hace 4 min/.test(await txt(p, "#revisiones")));
      prueba("Cuenta los datos de cada base", /21\s*sesiones/.test(await txt(p, "#puerta-rutina")) && /2\s*fotos/.test(await txt(p, "#puerta-rutina")) && /10\s*partidas/.test(await txt(p, "#puerta-diamante")), await txt(p, "#puertas, .puertas"));
      prueba("Un texto de GitHub con codigo se ve como texto", await p.locator("#cambios img").count() === 0 && /<img src=x/.test(await txt(p, "#lista-cambios")));
      prueba("Un repo nuevo aparece solo, y el del panel una sola vez", /nuevo-proyecto/.test(await txt(p, "#repos")) && (await txt(p, "#repos")).match(/^panel$/gm).length === 1, await txt(p, "#repos"));
      prueba("Solo lee: ni una escritura", p.s.pedidos.every(x => /^GET|:run(Query|AggregationQuery)/.test(x)), p.s.pedidos);
      prueba("No baja las fotos para contarlas", !p.s.pedidos.some(x => /^GET .*u1.fotos/.test(x)));
      prueba("Nada sale a otros sitios", p.s.fuera.length === 0, p.s.fuera);
      const e = await p.$$eval("a[href]", l => l.map(a => [a.getAttribute("href"), a.target, a.rel])); prueba("Los enlaces de afuera abren aparte y sin dar acceso a esta pagina", e.filter(x => /^https:/.test(x[0])).every(x => x[1] === "_blank" && /noopener/.test(x[2])) && e.length > 35, e.length);
      const orden = await p.$$eval("#lista-cambios b", l => l.map(x => x.textContent)); prueba("Los cambios van del mas nuevo al mas viejo", orden.join() === "panel,rutina,diamante-plus,chutamipc.github.io", orden);
      const salidos = []; for (const w of [320, 360, 390, 412, 600, 700, 768, 820, 1024, 1199, 1200, 1366, 1440, 1700, 1920]) { await p.setViewportSize({ width: w, height: 860 }); p.ancho = w; if (!await cabe(p)) salidos.push(w); } prueba("Nada se sale a lo ancho, de 320 a 1920", !salidos.length, salidos);
    },
    async sinSesion() {
      const p = await abrir({ ancho: 390 });
      prueba("Sin sesion ofrece entrar en cada app", await listo(p, () => document.querySelector("#vivo-rutina button") && document.querySelector("#vivo-diamante button")));
      prueba("Sin sesion no pide datos, solo prueba el candado", p.s.pedidos.length === 7 && p.s.pedidos.every(x => /^GET .*pageSize=1$/.test(x)) && /Cerradas con llave/.test(await txt(p, "#llave")), p.s.pedidos);
      await p.click("#vivo-rutina button"); prueba("Al entrar aparecen los datos", await listo(p, () => /21\s*sesiones/.test(document.querySelector("#puerta-rutina").innerText) && /Hoy toca/.test(document.querySelector("#vivo-rutina").textContent)));
      await p.click("#vivo-diamante button"); prueba("La segunda base sugiere el mismo correo", await listo(p, () => SDKP.pista && SDKP.pista.login_hint === "prueba@ejemplo.com"));
      prueba("Cabe en el celular", await cabe(p) && await p.evaluate(() => [...document.querySelectorAll("a, button")].filter(x => { const r = x.getBoundingClientRect(); return r.width && !x.closest("dialog, .saltar") && r.height < 43; }).length) === 0, await p.evaluate(() => [...document.querySelectorAll("a, button")].filter(x => { const r = x.getBoundingClientRect(); return r.width && !x.closest("dialog, .saltar") && r.height < 43; }).map(x => x.className + " " + x.getBoundingClientRect().height)));
      prueba("El titulo conserva el velo que lo hace legible", await p.evaluate(() => { const s = getComputedStyle(document.querySelector(".mirador"), "::before"); return /^radial-gradient/.test(s.backgroundImage) && parseFloat(s.width) === innerWidth; }));
      const q = await abrir({}); await q.evaluate(() => { globalThis.sinVentanas = true; }); await q.click("#vivo-rutina button"); prueba("Si bloquean la ventana de Google lo explica", await listo(q, () => /bloqueó la ventana/.test(document.querySelector("#aviso").textContent)));
    },
    async sesion() {
      /* La sesion de Rutina se guarda en IndexedDB: si esta, no se cargan las ventanas de Google (en el celular retrasan el arranque). */
      const p = await abrir({ espera: () => globalThis.SDKP && SDKP.apps.length === 2 });
      prueba("Usa los mismos nombres de app que las paginas", await p.evaluate(() => SDKP.apps.map(a => a.n).sort().join()) === "[DEFAULT],diamante");
      prueba("Mirar si hay sesion no crea nada en el navegador", await p.evaluate(async () => !(await indexedDB.databases()).some(d => d.name === "firebaseLocalStorageDb")) && await p.evaluate(() => SDKP.apps.every(a => a.con)));
      await p.evaluate(k => new Promise(ok => { const r = indexedDB.open("firebaseLocalStorageDb", 1); r.onupgradeneeded = () => r.result.createObjectStore("firebaseLocalStorage", { keyPath: "fbase_key" }); r.onsuccess = () => { const t = r.result.transaction("firebaseLocalStorage", "readwrite"); t.objectStore("firebaseLocalStorage").put({ fbase_key: k, value: {} }); t.oncomplete = () => { r.result.close(); ok(); }; }; }), "firebase:authUser:AIzaSyAkWGXnn5rVfgLlDEd1EL9IhSHar93OHfw:[DEFAULT]");
      await p.reload(); await listo(p, () => globalThis.SDKP && SDKP.apps.length === 2);
      prueba("Con sesion guardada arranca sin las ventanas de Google", JSON.stringify(await p.evaluate(() => Object.fromEntries(SDKP.apps.map(a => [a.n, a.con])))) === JSON.stringify({ "[DEFAULT]": false, diamante: true }) || JSON.stringify(await p.evaluate(() => Object.fromEntries(SDKP.apps.map(a => [a.n, a.con])))) === JSON.stringify({ diamante: true, "[DEFAULT]": false }), await p.evaluate(() => SDKP.apps.map(a => [a.n, a.con])));
    },
    async estados() {
      const p = await abrir({ caidas: { "/diamante-plus/": 500 }, dentro: AMBAS });
      prueba("Pagina caida: tormenta y lluvia sobre su pieza", /Tormenta sobre Diamante\+/.test(await txt(p, "#estado")) && await p.getAttribute("#app-diamante", "data-clima") === "caido" && await p.getAttribute("html", "data-clima") === "caido");
      const q = await abrir({ simula: { abierta: "rutina-9572d" } }); prueba("Base abierta: lo grita", await listo(q, () => /Base de datos abierta/.test(document.querySelector("#estado").textContent)) && /Hay una abierta/.test(await txt(q, "#llave")));
      const r = await abrir({ simula: { githubCaido: true } }); prueba("GitHub sin cupo: no rompe nada", await listo(r, () => /no contestó/.test(document.querySelector("#lista-cambios").textContent)) && /despejado/.test(await txt(r, "#estado")));
      const vieja = { cuando: Date.now() - 20 * 6e4, repos: [{ nombre: "rutina", cambios: [{ id: "a", texto: "Cambio guardado antes", cuando: "2026-12-20T00:00:00Z" }], publicacion: null }] };
      const x = await abrir({ simula: { sinDetalle: true }, local: { "panel-github": vieja } }); prueba("Si GitHub solo da la lista, conserva los cambios que ya tenia", await listo(x, () => /Cambio guardado antes/.test(document.querySelector("#lista-cambios").textContent)), await txt(x, "#lista-cambios"));
      const t = await abrir({ dentro: AMBAS, simula: { niega: "diamante-plus" } }); prueba("Cuenta sin permiso: lo dice", await listo(t, () => /no tiene permiso/.test(document.querySelector("#puerta-diamante").textContent)) && /21/.test(await txt(t, "#puerta-rutina")));
      const u = await abrir({ simula: { publicacion: "failure" } }); prueba("Publicacion fallida: nublado", await listo(u, () => /falló/.test(document.querySelector("#detalle").textContent)));
      const w = await abrir({ local: { "rutina-v1": semilla("2026-12-21") } }); prueba("Sin sesion usa lo guardado en el equipo", await listo(w, () => /Hoy toca Torso A/.test(document.querySelector("#vivo-rutina").textContent)));
      await w.context().setOffline(true); prueba("Al perder internet: neblina", await listo(w, () => /Sin internet/.test(document.querySelector("#estado").textContent)));
      await w.context().setOffline(false); prueba("Y al volver, despejado", await listo(w, () => /despejado/.test(document.querySelector("#estado").textContent)));
    },
    async visor() {
      const p = await abrir({ dentro: AMBAS, espera: DATOS }); await p.click('#puerta-rutina [data-que="sesiones"]'); await p.waitForSelector("#visor tbody tr");
      prueba("Abre las sesiones, la mas nueva primero", /21 filas/.test(await txt(p, ".barra-tabla")) && /2026-12-21_PA/.test(await txt(p, "#visor tbody tr")), await txt(p, "#visor tbody tr"));
      prueba("Dice donde esta sin mostrar tu codigo de cuenta", /usuarios \/ tu cuenta \/ registros/.test(await txt(p, "#visor-datos")) && !/u1/.test(await txt(p, "#visor-datos")));
      await p.click("#visor tbody tr"); await p.click('#visor .ficha .nido'); prueba("Se entra en lo anidado", await p.locator("#visor-camino li").count() === 3, await txt(p, "#visor-camino"));
      await p.keyboard.press("Escape"); prueba("Escape sube un nivel", await p.locator("#visor-camino li").count() === 2 && await p.locator("#visor").evaluate(x => x.open));
      await p.click("#visor-camino button"); await p.fill('.barra-tabla input', "pb"); prueba("El filtro no pierde el teclado", /4 filas de 21|\d filas de 21/.test(await txt(p, ".barra-tabla")) && await p.evaluate(() => document.activeElement.type) === "search", await txt(p, ".barra-tabla"));
      await p.click('#visor-cajones button:has-text("Peso")'); await p.waitForSelector('#visor th button[data-k="valor"]'); await p.click('#visor th button[data-k="valor"]');
      const col = await p.$$eval("#visor tbody td:nth-child(2)", l => l.map(x => +x.textContent)); prueba("Ordena por numero al tocar la columna", col.length > 5 && col.every((x, i) => !i || col[i - 1] >= x), col);
      await p.click('#visor-cajones button:has-text("Fotos")'); await p.waitForSelector("#visor tbody tr"); prueba("Las fotos se listan sin bajarlas", p.s.pedidos.filter(x => /u1.*fotos/.test(x) && /^GET/.test(x)).every(x => /mask/.test(x)) && await p.locator("#visor img.foto").count() === 0);
      await p.click("#visor tbody tr"); prueba("La foto se baja al tocarla", await p.waitForSelector("#visor img.foto", { timeout: 4000 }).then(() => true, () => false));
      await p.click('#visor-bases button:has-text("Diamante+")'); await p.waitForSelector("#visor tbody tr"); await p.click("#visor tbody tr"); prueba("Una partida abre su detalle", await listo(p, () => /rondas_detalle/.test(document.querySelector("#visor-cuerpo").textContent)));
      await p.click('#visor-cajones button:has-text("Estadísticas")'); prueba("Junta los documentos partidos", await listo(p, () => /comparacion/.test(document.querySelector("#visor-cuerpo").textContent)));
      await p.click('#visor-acciones button:has-text("JSON")'); prueba("Se ve como JSON", /"comparacion"/.test(await txt(p, "#visor pre"))); await p.click('#visor-acciones button:has-text("Copiar")'); prueba("Copiar copia el JSON", await listo(p, () => /Copiado/.test(document.querySelector("#aviso").textContent)) && /"rr"/.test(await p.evaluate(() => navigator.clipboard.readText())));
      await p.click('#visor-cajones button:has-text("Clips")'); prueba("Vacio: lo explica", await listo(p, () => document.querySelector("#visor .ficha, #visor .hueco")));
      await p.click(".cuenta .enlace"); prueba("Cerrar sesion borra lo que se veia, tambien en el tablero", await listo(p, () => /Entra con Google/.test(document.querySelector("#visor-cuerpo").textContent) && !/Diamante 2|10\s*partidas/.test(document.querySelector("#tablero").innerText) && !/Raspberry/.test(document.querySelector("#revisiones").textContent)));
      await p.click('#visor-cuerpo button'); await p.waitForSelector("#visor tbody tr, #visor .ficha"); await p.click('#visor-cajones button:has-text("Partidas")'); await p.waitForSelector("#visor tbody tr");
      prueba("El teclado no pierde el foco al cambiar de cajon", await p.evaluate(() => document.activeElement.textContent) === "Partidas"); await p.focus("#visor tbody .fila-abrir"); await p.keyboard.press("Enter");
      await listo(p, () => /rondas_detalle/.test(document.querySelector("#visor-cuerpo").textContent)); prueba("Ni al entrar en una fila", await listo(p, () => document.activeElement === document.querySelector("#visor-camino b")));
      await p.click("#visor [data-cerrar]"); prueba("Al cerrar vuelve la direccion limpia", await listo(p, () => !document.querySelector("dialog[open]") && !location.hash));
      await p.evaluate(() => salir("diamante")); prueba("Cerrar sesion limpia el visor aunque este cerrado", await listo(p, () => !document.querySelector("#visor-cuerpo tr, #visor-cuerpo dt") && !/@/.test(document.querySelector("#visor-cuenta").textContent) && ![...visor.memoria.keys()].some(k => /^diamante/.test(k))));
      const l = await abrir({ dentro: AMBAS, espera: DATOS }); await l.evaluate(() => { const f = fetch; globalThis.fetch = async (...a) => { const r = await f(...a); if (/principal/.test(a[0])) await new Promise(ok => { globalThis.soltar = ok; }); return r; }; }); await l.evaluate(() => abrirVisor("rutina", "peso")); await listo(l, () => globalThis.soltar);
      await l.evaluate(async () => { await salir("rutina"); soltar(); await new Promise(ok => setTimeout(ok, 200)); }); prueba("Una respuesta tardia no revive datos de la cuenta anterior", await l.evaluate(() => !visor.memoria.size && !document.querySelector("#visor-cuerpo tr") && !/21/.test(document.querySelector("#puerta-rutina").textContent)));
      const b = await abrir({ dentro: AMBAS, espera: DATOS, ancho: 740, alto: 360 }); await b.evaluate(() => abrirVisor("diamante", "partidas")); await b.waitForSelector("#visor tbody tr"); prueba("En pantallas bajas se llega a la tabla", await b.evaluate(() => { document.querySelector("#visor tbody tr").scrollIntoView(); const r = document.querySelector("#visor tbody tr").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
      const q = await abrir({ dentro: AMBAS, ancho: 390, ancla: "#datos/diamante/rango" }); prueba("Un enlace directo abre su cajon", await listo(q, () => /partidas_total/.test(document.querySelector("#visor-cuerpo").textContent)) && await cabe(q));
      await q.goBack(); prueba("El boton atras cierra la ventana", await listo(q, () => !document.querySelector("dialog[open]")));
    },
    async ventanas() {
      const p = await abrir({}); await p.keyboard.press("Control+k"); await p.keyboard.type("reglas"); const r = await p.locator("#buscar-lista li").allInnerTexts();
      prueba("Buscar reglas da las dos consolas primero", r.length >= 2 && /Firebase, Mi rutina/.test(r[0]) && /Firebase, Diamante\+/.test(r[1]), r);
      await p.fill("#buscar-texto", "zzz"); prueba("Sin resultados lo dice", await p.isVisible("#buscar-nada")); await p.fill("#buscar-texto", "peso"); await p.keyboard.press("Enter");
      prueba("Enter abre el visor", await listo(p, () => document.querySelector("#visor").open && /Entra con Google/.test(document.querySelector("#visor-cuerpo").textContent))); await p.keyboard.press("Escape"); await listo(p, () => !document.querySelector("dialog[open]"));
      await p.click('#app-chuta button:has-text("Cómo se ve")'); prueba("La vista previa carga la pagina real", await p.frameLocator("#vista-marco iframe").locator("h1").innerText() === "Chuta, Mi PC!");
      const ancho = () => p.evaluate(() => document.querySelector("#vista-marco iframe").clientWidth), a = await ancho(); await p.click('#vista-tamanos button:has-text("Celular")'); const b = await ancho(); prueba("Cambia entre PC y celular", a === 1440 && b === 390, [a, b]);
      await p.click("#vista [data-cerrar]"); prueba("Al cerrar deja de cargarla", await listo(p, () => !document.querySelector("#vista-marco iframe")));
      await p.click("#otros .agrega"); await p.fill("#agregar-nombre", "<b>Mi NAS</b>"); await p.fill("#agregar-url", "javascript:alert(1)"); await p.click('#agregar button[type="submit"]'); prueba("No acepta un enlace peligroso", await p.isVisible("#agregar-error"));
      await p.fill("#agregar-url", "nas.local:5001"); await p.click('#agregar button[type="submit"]'); prueba("Agrega un acceso propio, solo en el equipo", await p.getAttribute("#propios a", "href") === "https://nas.local:5001/" && /<b>Mi NAS<\/b>/.test(await txt(p, "#propios")));
      await listo(p, () => !location.hash); await p.reload(); prueba("Y sigue ahi al recargar", await p.waitForSelector("#propios a").then(() => true)); await p.click("#propios .quitar"); await p.fill("#agregar-nombre", "NAS"); await p.keyboard.press("Enter");
      prueba("Al editar, el foco vuelve a su boton", await listo(p, () => document.activeElement.className === "quitar" && /NAS/.test(document.activeElement.getAttribute("aria-label")))); await p.keyboard.press("Enter"); await p.click("#agregar-quitar"); prueba("Se puede quitar", await p.locator("#propios a").count() === 0);
      let abiertas = 0; for (let i = 0; i < 10; i++) { await p.keyboard.press("Control+k"); await p.keyboard.type("peso"); await p.keyboard.press("Enter"); await p.waitForTimeout(60); if (await p.evaluate(() => document.querySelector("#visor").open && document.querySelectorAll("dialog[open]").length === 1)) abiertas++; await p.keyboard.press("Escape"); await listo(p, () => !document.querySelector("dialog[open]") && !location.hash); }
      prueba("Lo que se abre desde el buscador no se cierra solo", abiertas === 10, abiertas);
      const baja = await abrir({ ancho: 740, alto: 360 }); await baja.evaluate(() => abrirAgregar()); await baja.fill("#agregar-nombre", "x"); await baja.fill("#agregar-url", "::"); await baja.click('#agregar button[type="submit"]');
      prueba("En pantallas bajas se llega a Guardar", await baja.evaluate(() => { const g = document.querySelector('#agregar button[type="submit"]'); g.scrollIntoView(); const r = g.getBoundingClientRect(), d = document.querySelector("#agregar").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && d.top >= 0; }));
    },
    async github() {
      /* GitHub deja 60 consultas por hora y por conexion. */
      const p = await abrir({}), cuatro = () => document.querySelectorAll("#lista-cambios li").length === 4; await listo(p, cuatro); prueba("La primera vez lee la lista y el detalle de 4 repos", p.s.github.length === 9, p.s.github);
      const vuelta = async f => { await p.evaluate(f => { const g = JSON.parse(localStorage.getItem("panel-github")), r = g.repos.find(x => x.nombre === "rutina"); g.cuando -= 20 * 6e4; Object.assign(r, f); ultimaGithub = null; localStorage.setItem("panel-github", JSON.stringify(g)); }, f || {}); const n = p.s.github.length; await p.evaluate(() => actualizar()); return p.s.github.slice(n); };
      let l = await vuelta(); prueba("Si nada cambio, la siguiente gasta una sola", l.length === 1 && await p.evaluate(cuatro), l);
      l = await vuelta({ subido: "2026-12-01T00:00:00Z" }); prueba("Con una subida nueva relee ese repo y nada mas", l.length === 3 && l.slice(1).every(x => /\/rutina\//.test(x)), l);
      l = await vuelta({ publicacion: { estado: "fallo" } }); prueba("Lo que fallo se vuelve a leer", l.length === 3 && await p.evaluate(() => estado.github.repos.find(x => x.nombre === "rutina").publicacion.estado === "publicada"), l);
      const k = p.s.github.length; await p.evaluate(() => actualizar(true)); prueba("Probar de nuevo no gasta de mas", p.s.github.length === k + 1, p.s.github.slice(k));
      const z = await abrir({ simula: { publicacion: "failure" } }); await listo(z, () => /falló/.test(document.querySelector("#detalle").textContent)); z.s.publicacion = null; await z.evaluate(() => { ultimaGithub.cuando -= 5 * 6e4; localStorage.removeItem("panel-github"); return actualizar(); }); prueba("Una publicacion arreglada se nota a los 5 minutos, aunque no se pueda guardar la copia", await listo(z, () => /despejado/.test(document.querySelector("#estado").textContent)), await txt(z, "#estado"));
      const q = await abrir({ simula: { sinDetalle: "diamante-plus" } }); await listo(q, () => document.querySelectorAll("#lista-cambios li").length === 3); q.s.sinDetalle = false;
      const n = q.s.github.length; await q.evaluate(() => { const g = JSON.parse(localStorage.getItem("panel-github")); g.cuando -= 5 * 6e4; ultimaGithub = null; localStorage.setItem("panel-github", JSON.stringify(g)); return actualizar(); }); prueba("Si falto un repo, lo pide a los 5 minutos y solo ese", await listo(q, cuatro) && q.s.github.length === n + 3, q.s.github.slice(n));
    },
    async actualizacion() {
      /* Se publica otra version y se vuelve a entrar dentro de los 10 minutos en que el navegador reusa la
         portada anterior. Va en un navegador aparte: simular respuestas apaga esa memoria. Sin salida a internet. */
      const b = await chromium.launch(AISLADO), cx = await b.newContext(), srv = await dominio(), p = await cx.newPage(), v = /VERSION = "([\d.]+)"/.exec(leer("sw.js"))[1]; p.on("pageerror", e => errores.push(e.stack.slice(0, 300)));
      await cx.addInitScript(() => { HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, { apply: (f, t, a) => a[0] === "webgl2" ? null : Reflect.apply(f, t, a) }); });
      await p.goto(srv.url + "/panel/"); await hasta(p, () => !!navigator.serviceWorker.controller); srv.version = "9.9"; await p.goto(srv.url + "/"); await p.goto(srv.url + "/panel/");
      const vista = await p.evaluate(() => new URL(document.querySelector("script[src]").src).search); prueba("Al volver enseguida el navegador aun muestra la portada anterior", vista === "?v=" + v, vista);
      prueba("La version nueva reemplaza a la anterior", await hasta(p, () => caches.keys().then(l => l.filter(x => x.startsWith("panel-")).join() === "panel-v9.9")), await p.evaluate(() => caches.keys()));
      const portada = await p.evaluate(async () => { const r = await (await caches.open("panel-v9.9")).match("./"); return r ? (await r.text()).match(/\?v=[\d.]+/g) : []; }); prueba("Y guarda su propia portada, no la que tenia el navegador", portada.length === 13 && portada.every(x => x === "?v=9.9"), portada.slice(0, 2));
      srv.cerrar(); await cx.setOffline(true); await p.reload().catch(() => 0); prueba("Y abre sin internet", await listo(p, () => /Sin internet/.test(document.querySelector("#estado").textContent) && /v=9.9/.test(document.querySelector("script[src]").src))); await b.close();
    },
    async piezas() {
      for (const [ancho, id, ruta] of [[1440, "rutina", "/rutina/"], [1440, "diamante", "/diamante-plus/"], [1440, "chuta", "/"], [390, "rutina", "/rutina/"]]) {
        const p = await abrir({ ancho }), t = p.locator(`#app-${id} h2`); await t.scrollIntoViewIfNeeded(); const c = await t.boundingBox(); await p.mouse.click(c.x + 30, c.y + c.height / 2, { delay: 60 }); prueba(`Tocar la pieza de ${id} la abre (${ancho} px)`, await p.waitForURL(u => u.pathname === ruta, { timeout: 4000 }).then(() => true, () => false), p.url());
      }
      const p = await abrir({ hora: 21 }), sueltos = []; for (const w of [700, 768, 820, 960, 1024, 1199, 1200, 1440]) { await p.setViewportSize({ width: w, height: 860 }); await p.waitForTimeout(60);
        sueltos.push(...await p.evaluate(w => { const r = x => x.getBoundingClientRect(), a = [...document.querySelectorAll(".app")].filter(x => r(x.querySelector(".acciones")).bottom > r(x).bottom - 8).map(x => w + " " + x.id); if (w < 1200 && Math.abs(r(document.querySelector("#app-diamante")).top - r(document.querySelector("#app-chuta")).top) > .5) a.push(w + " desniveladas"); return a; }, w)); }
      prueba("Sin sesion los botones quedan dentro del vidrio y las piezas parejas", !sueltos.length, sueltos);
      const contraste = await p.evaluate(() => { const x = getComputedStyle(document.querySelector(".saltar")), l = c => { const [r, g, b] = c.match(/[\d.]+/g).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }, a = l(x.color), b = l(x.backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }); prueba("De noche se lee \"Ir a tus accesos\"", contraste > 4.5, contraste);
      await p.keyboard.press("Control+k"); await p.keyboard.type("peso"); await p.keyboard.press("Enter"); await listo(p, () => document.querySelector("#visor").open); prueba("De noche el titulo de la ventana no lleva un recuadro negro", await p.evaluate(() => getComputedStyle(document.querySelector("#visor-nombre")).boxShadow) === "none");
      prueba("Los logos no se recortan", await p.evaluate(() => [...document.querySelectorAll(".atajos .ico")].every(x => getComputedStyle(x).overflow === "visible")));
    },
    async lugar() {
      const p = await abrir({ dentro: AMBAS, espera: DATOS }), tabla = () => p.evaluate(() => { const t = document.querySelector("#visor .tabla"); return [Math.round(t.scrollLeft), Math.round(t.scrollTop)]; }), nivel = () => p.locator("#visor-camino li").count();
      await p.evaluate(() => { abrirVisor("rutina", "sesiones"); }); await p.waitForSelector("#visor tbody tr");
      await p.click("#visor tbody .nido"); prueba("Lo anidado dice de que fila es", /2026-12-21_PA, ej/.test(await txt(p, "#visor-camino")), await txt(p, "#visor-camino")); await p.keyboard.press("Escape");
      /* 150 filas y 30 columnas, como la lista real de partidas. */
      await p.evaluate(() => entrarEnDato("Prueba", Array.from({ length: 150 }, (_, i) => Object.assign({ mapa: i % 3 ? "Bind" : "Lotus", dia: "d" + i, dentro: { a: { b: { c: [1, 2, 3, 4, 5] } } } }, Object.fromEntries(Array.from({ length: 30 }, (_, j) => ["col" + j, i * j]))))));
      await p.evaluate(() => { document.querySelector("#visor .tabla").scrollTo(700, 400); }); const antes = await tabla(); await p.evaluate(() => document.querySelector('#visor th [data-k="col14"]').click()); prueba("Al ordenar no se pierde la columna", antes[0] === 700 && (await tabla()).join() === "700,0", [antes, await tabla()]);
      await p.evaluate(() => { document.querySelector("#visor .tabla").scrollTo(0, 1e6); }); const fondo = await tabla(); await p.click("#visor .mas"); prueba("Ver mas filas sigue donde estabas, con el foco en la primera nueva", fondo[1] > 1000 && (await tabla())[1] === fondo[1] && await p.evaluate(() => [...document.querySelectorAll("#visor tbody tr")].indexOf(document.activeElement.closest("tr"))) === 60, [fondo, await tabla()]);
      await p.fill(".barra-tabla input", "lotus"); await p.evaluate(() => { document.querySelector("#visor .tabla").scrollTo(0, 700); }); await p.evaluate(() => document.querySelectorAll("#visor tbody .fila-abrir")[20].click()); const dentro = await nivel(); await p.click("#visor-camino li:nth-last-child(2) button");
      prueba("Al volver de una fila, el filtro y el lugar siguen", dentro === 3 && await p.inputValue(".barra-tabla input") === "lotus" && /50 filas de 150/.test(await txt(p, ".barra-tabla")) && Math.abs((await tabla())[1] - 700) < 3, [dentro, await tabla(), await txt(p, ".barra-tabla")]);
      await p.focus(".barra-tabla input"); await p.keyboard.press("Escape"); prueba("Escape en el filtro primero lo borra", await p.inputValue(".barra-tabla input") === "" && await nivel() === 2);
      const c = await p.locator("#visor tbody td").nth(1).boundingBox(); await p.mouse.move(c.x + 6, c.y + c.height / 2); await p.mouse.down(); await p.mouse.move(c.x + 30, c.y + c.height / 2, { steps: 6 }); await p.mouse.up(); prueba("Seleccionar el texto de una celda no abre la fila", await nivel() === 2 && (await p.evaluate(() => String(getSelection()))).length > 0, await p.evaluate(() => String(getSelection())));
      await p.mouse.click(5, 5); await p.evaluate(() => { if (!document.querySelector("#visor").open) abrirVisor("rutina", "sesiones"); }); await p.waitForSelector("#visor tbody tr"); await p.focus("#visor .fila-abrir"); await p.keyboard.press("Enter"); for (const k of ["a", "b", "c"]) await p.evaluate(k => entrarEnDato(k, { [k]: { x: 1 } }), k);
      const pasos = [await nivel()]; for (let i = 0; i < 5; i++) { await p.keyboard.press("Escape"); await p.waitForTimeout(60); pasos.push(await p.evaluate(() => document.querySelector("#visor").open ? document.querySelectorAll("#visor-camino li").length : 0)); } prueba("Escape sube de a un nivel y al final cierra", pasos.join() === "5,4,3,2,1,0", pasos);
      await p.evaluate(() => { abrirVisor("rutina", "fotos"); }); await p.waitForSelector("#visor tbody tr"); await p.click("#visor .fila-abrir"); await p.waitForSelector("#visor img.foto"); const f = await p.evaluate(async () => { const i = document.querySelector("img.foto"); await i.decode().catch(() => 0); return i.getBoundingClientRect().width / i.getBoundingClientRect().height; }); prueba("La foto conserva su proporcion", Math.abs(f - .75) < .01, f);
      const n = p.s.pedidos.length; await p.click('#visor-cajones button:has-text("Fotos")'); await p.waitForSelector("#visor tbody tr"); const a = p.s.pedidos.length; await p.evaluate(() => { for (const x of visor.memoria.values()) x.leido -= 61000; }); await p.click('#visor-cajones button:has-text("Fotos")'); prueba("Lo leido hace mas de un minuto se vuelve a leer", a === n && await hasta(p, () => /2 filas/.test(document.querySelector("#visor-cuerpo").textContent)) && p.s.pedidos.length === a + 1, [n, a, p.s.pedidos.length]);

      const m = await abrir({ dentro: AMBAS, espera: DATOS, ancho: 360, alto: 780 }); await m.click('#puerta-rutina [data-que="fotos"]'); await m.waitForSelector("#visor tbody tr"); prueba("El cajon elegido queda a la vista", await m.evaluate(() => { const r = document.querySelector("#visor-cajones [aria-current]").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
      await m.evaluate(() => entrarEnDato("Consejos", ["Busca 3 primeros duelos por partida en ataque y espera a tu equipo antes de entrar al sitio", "Otra frase larga que en un celular no cabe en una sola linea de la tabla"])); prueba("Una lista de frases se lee entera", await m.evaluate(() => [...document.querySelectorAll("#visor td")].every(x => x.scrollWidth <= x.clientWidth)) && await cabe(m));
      const b = await abrir({ dentro: AMBAS, espera: DATOS, ancho: 844, alto: 390 }); await b.evaluate(() => { abrirVisor("rutina", "sesiones"); }); await b.waitForSelector("#visor tbody tr"); const v = async (s, d) => { const r = await b.locator("#visor .tabla").boundingBox(); await b.mouse.move(400, Math.min(370, Math.max(20, r.y + 60))); for (let i = 0; i < 12; i++) { await b.mouse.wheel(0, d); await b.waitForTimeout(40); } return b.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1; }, s); };
      prueba("Con el celular acostado se llega a la ultima fila y se vuelve a la X", await v("#visor tbody tr:last-child", 300) && await v("#visor [data-cerrar]", -300));
    },
    async historial() {
      const p = await abrir({}); await p.click('#app-chuta button:has-text("Cómo se ve")'); await p.frameLocator("#vista-marco iframe").locator("h1").waitFor(); for (const x of ["a", "b", "c"]) await p.evaluate(x => { document.querySelector("#vista-marco iframe").contentWindow.location.hash = x; }, x); await p.waitForTimeout(150);
      await p.click("#vista [data-cerrar]"); prueba("Tras navegar en la vista previa, cerrar deja la direccion limpia", await listo(p, () => !location.hash && !(history.state && history.state.ventana)), await p.evaluate(() => [location.hash, JSON.stringify(history.state)]));
      await p.keyboard.press("Control+k"); await p.goBack(); prueba("Y atras cierra la siguiente ventana a la primera", await listo(p, () => !document.querySelector("dialog[open]")));
      await p.click('#app-chuta button:has-text("Cómo se ve")'); await p.frameLocator("#vista-marco iframe").locator("h1").click(); await p.keyboard.press("Escape"); prueba("Escape la cierra aunque el foco este adentro", await listo(p, () => !document.querySelector("dialog[open]")));
      await p.click("#otros .agrega"); await p.fill("#agregar-nombre", "Mi NAS"); const c = await p.locator("#agregar-nombre").boundingBox(); await p.mouse.move(c.x + 60, c.y + 20); await p.mouse.down(); await p.mouse.move(c.x - 200, c.y + 20, { steps: 5 }); await p.mouse.up(); const sigue = await p.evaluate(() => document.querySelector("#agregar").open && document.querySelector("#agregar-nombre").value); await p.mouse.click(8, 8);
      prueba("Seleccionar texto y soltar afuera no cierra la ventana; un clic afuera si", sigue === "Mi NAS" && await listo(p, () => !document.querySelector("dialog[open]")), sigue);
      /* Dos pestañas: en una se quita el primero, en la otra se edita el segundo. */
      const propios = [{ nombre: "Router", url: "https://192.168.1.1/" }, { nombre: "NAS", url: "https://nas.local/" }], a = await abrir({ local: { "panel-accesos": propios } }), b = await a.context().newPage(); await b.goto(a.srv.url + "/panel/"); await b.waitForSelector("#propios li:nth-child(2)");
      await a.click("#propios .quitar"); await a.click("#agregar-quitar"); prueba("La otra pestaña se entera", await listo(b, () => document.querySelectorAll("#propios li").length === 1 && /NAS/.test(document.querySelector("#propios").textContent))); await b.click("#propios .quitar"); prueba("Y edita el que se toco", await b.inputValue("#agregar-nombre") === "NAS");
      /* Con la barra de desplazamiento a la vista, como en Windows. Playwright la esconde. */
      const nav2 = await chromium.launch({ ...AISLADO, ignoreDefaultArgs: ["--hide-scrollbars"] }), w = await nav2.newPage({ viewport: { width: 1440, height: 800 } }), srv = await dominio(); await w.addInitScript(() => { HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, { apply: (f, t, a) => a[0] === "webgl2" ? null : Reflect.apply(f, t, a) }); }); await w.goto(srv.url + "/panel/"); await w.waitForSelector(".pieza");
      const lugar = () => w.evaluate(() => ["h1", "#app-rutina", "#cielo"].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.width]; }).join()), barra = await w.evaluate(() => innerWidth - document.documentElement.clientWidth), quieto = await lugar(); await w.keyboard.press("Control+k"); await w.waitForTimeout(400); const abierta = await lugar(); prueba("Al abrir una ventana la pagina de atras no salta", barra > 5 && quieto === abierta, [barra, quieto, abierta]); await nav2.close(); srv.cerrar();
    },
    async fallas() {
      const copia = d => ({ "diamante2:meta": { h: "", d }, "diamante2:partidas": { h: "h1", d: { lista: [] } }, "diamante2:pasos:1": 1 }), meta = { documentos: 2, rango: { rango: "Gold 1", rr: 10, faltan: 90 } }, TARJETA = () => document.querySelector("#vivo-diamante").textContent;
      const p = await abrir({ local: copia({ documentos: 2, rango: null, ultima: { marcador: "13-8", agente: 5 } }) }); prueba("Si Diamante+ cambia sus datos, el panel arranca igual", await hasta(p, () => cielo.abierto && !!document.querySelector("#vivo-rutina button:not([disabled])")));
      const v = await abrir({ local: copia(Object.assign({}, meta, { documentos: 3 })), simula: { sinSdk: true } }); prueba("No usa una copia de otra version", !/Oro/.test(await v.evaluate(TARJETA)));
      const a = await abrir({ dentro: AMBAS, local: copia(meta), simula: { niega: "diamante-plus" } }); prueba("Con una cuenta sin permiso no se ve lo de la anterior", await listo(a, () => /no tiene permiso/.test(document.querySelector("#vivo-diamante").textContent)) && !/Oro/.test(await a.evaluate(TARJETA)), await a.evaluate(TARJETA));
      const s = await abrir({ dentro: AMBAS, espera: DATOS, local: Object.assign(copia(meta), { "rutina-sesion": "google" }) }); await s.evaluate(async () => { localStorage.setItem("rutina-sesion", "google"); await salir("diamante"); await salir("rutina"); }); prueba("Al cerrar sesion se borra lo mismo que borra cada app", await hasta(s, () => Object.keys(localStorage).filter(k => /^diamante2:|^rutina-sesion/.test(k)).join() === "diamante2:pasos:1"), await s.evaluate(() => Object.keys(localStorage)));
      const c = await abrir({ dentro: AMBAS, simula: { falla: 429 } }); prueba("Sin cuota: nublado, y dice por que", await listo(c, () => /nublado/.test(document.querySelector("#estado").textContent) && /cuota gratis/.test(document.querySelector("#detalle").textContent)));
      const d = await abrir({ dentro: AMBAS, espera: DATOS, local: { "rutina-v1": semilla("2026-12-21") } }); await listo(d, () => estado.rutina && !estado.rutina.local); d.s.falla = 503; await d.evaluate(() => { estado.rutina.fecha = "2026-12-21"; estado.rutina.hoy.nombre = "Lo de ayer"; pintarRutina(); return actualizar(); });
      prueba("Al dia siguiente y sin poder leer la base, calcula con lo del equipo y lo dice", await listo(d, () => /Hoy toca Torso A/.test(document.querySelector("#vivo-rutina").textContent) && /según este equipo/.test(document.querySelector("#vivo-rutina").textContent)), await txt(d, "#vivo-rutina"));
      const e = await abrir({ dentro: AMBAS, espera: DATOS, caidas: { "/rutina/js/datos.js": 404 } }); prueba("Si no se puede calcular, no dice \"Leyendo\" para siempre", await listo(e, () => /No se pudo calcular/.test(document.querySelector("#vivo-rutina").textContent)), await txt(e, "#vivo-rutina"));
      const f = await abrir({}); await listo(f, () => document.querySelectorAll("#lista-cambios li").length === 4); await f.context().setOffline(true); await listo(f, () => /Sin internet/.test(document.querySelector("#estado").textContent)); prueba("Sin red no afirma lo que nadie comprueba", /Sin comprobar/.test(await txt(f, "#llave")) && !(await f.textContent("#salud-firebase")) && /Leído hace/.test(await txt(f, "#lista-cambios")) && !(await f.isVisible("#remedios")), [await txt(f, "#llave"), await txt(f, "#lista-cambios")]);
      await f.context().setOffline(false); await listo(f, () => /despejado/.test(document.querySelector("#estado").textContent)); const n = f.s.github.length + f.s.pedidos.length; await f.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }))); await listo(f, () => ultimaVuelta > Date.now() - 1000); prueba("Al volver con atras se revisa de nuevo", await hasta(f, () => ultimaVuelta > Date.now() - 1500) && (await f.waitForTimeout(300), f.s.github.length + f.s.pedidos.length > n), [n, f.s.github.length + f.s.pedidos.length]);
      const antes = await f.evaluate(() => { ultimaVuelta = Date.now() + 5 * 36e5; document.dispatchEvent(new Event("visibilitychange")); return ultimaVuelta <= Date.now(); }); prueba("Si Windows corrige la hora hacia atras, sigue revisando", antes);
      const g = await abrir({ dentro: AMBAS, espera: DATOS }); prueba("Si el retrato falla, se podra volver a pedir", await listo(g, () => document.querySelector(".agente").hidden && !document.querySelector(".agente").hasAttribute("src")));
      const boton = await g.evaluateHandle(() => document.querySelector('#puerta-diamante [data-que="partidas"]')); await g.evaluate(() => { estado.bases.diamante.cambiado = "2020-01-01T00:00:00Z"; pintarBases(); }); prueba("Repintar no reemplaza un boton que no cambio", await boton.evaluate(x => x.isConnected) && /hace 6 años|hace 7 años/.test(await txt(g, "#puerta-diamante")), await txt(g, "#puerta-diamante"));
    },
    async servidor() {
      /* GitHub Pages sirve tambien el panel: si falla, tiene que abrir desde su copia para poder decirlo. */
      const p = await abrir({ sw: true, local: { "rutina-v1": semilla("2026-12-21") } }); await hasta(p, () => !!navigator.serviceWorker.controller); p.srv.caidas["/panel/"] = 503; p.srv.caidas["/rutina/js/plan.js"] = 500; p.srv.caidas["/rutina/"] = 503; await p.reload();
      prueba("Con el servidor en error 503 abre desde su copia y avisa", await listo(p, () => document.querySelectorAll(".pieza").length > 8 && /Tormenta/.test(document.querySelector("#estado").textContent)), await p.title()); prueba("Y calcula que toca hoy con la copia", await listo(p, () => /Hoy toca Torso A/.test(document.querySelector("#vivo-rutina").textContent)));
      p.srv.caidas["/rutina/js/plan.js"] = 0; p.srv.cuelga = /\/rutina\/js\//; const t = await p.evaluate(async () => { const t = performance.now(), r = await fetch("/rutina/js/plan.js"); return r.ok && performance.now() - t; }); prueba("Si la red no contesta, no espera de mas", t > 1000 && t < 2600, t);
    },
    async cortes() {
      /* Se abre sin red con sesion guardada y la red vuelve: todo se recupera solo. */
      const p = await abrir({ dentro: AMBAS, simula: { sinSdk: true }, espera: () => /Sin conexión con Google/.test(document.querySelector("#puerta-rutina").textContent) });
      p.s.sinSdk = false; await p.evaluate(() => actualizar()); prueba("Si Firebase no cargo, se reintenta solo", await listo(p, DATOS));
      const q = await abrir({ dentro: AMBAS, espera: DATOS }), titulos = q.evaluate(() => new Promise(ok => { const l = []; new MutationObserver(() => l.push(document.querySelector("#estado").textContent)).observe(document.querySelector("#estado"), { childList: true, characterData: true, subtree: true }); setTimeout(() => ok(l), 5200); }));
      await q.context().setOffline(true); await q.waitForTimeout(1500); await q.context().setOffline(false); const t = await titulos; prueba("Un corte corto no anuncia una caida falsa", t.some(x => /Sin internet/.test(x)) && !t.some(x => /Tormenta/.test(x)), t);
      const d = semilla("2026-12-21"); d.pendientes = [{ t: "reg", n: "a", reg: { fecha: "2026-12-22", sesion: "TA", ej: { "remo-barra-t": [{ kg: 50, reps: 7 }] }, nota: "" } }];
      const r = await abrir({ dentro: AMBAS, espera: DATOS, local: { "rutina-v1": d } }); prueba("Cuenta lo anotado que aun no sube", await listo(r, () => /Torso A, hecha hoy/.test(document.querySelector("#vivo-rutina").textContent)) && /2 de 6/.test(await txt(r, "#vivo-rutina")), await txt(r, "#vivo-rutina"));
      const v = await abrir({ dentro: AMBAS, espera: DATOS });
      await v.evaluate(() => { abrirVisor("rutina", "sesiones"); }); await v.waitForSelector("#visor tbody tr"); await v.evaluate(() => { visor.doc.siguiente = "5"; const f = fetch; globalThis.fetch = async (...a) => { const x = await f(...a); if (/pageToken/.test(a[0])) await new Promise(ok => { globalThis.soltar = ok; }); return x; }; cargarMas(); return elegirCajon("peso"); }); await listo(v, () => globalThis.soltar);
      await v.evaluate(async () => { soltar(); await new Promise(ok => setTimeout(ok, 250)); }); prueba("Cargar mas no se mete en otro cajon", /15 filas/.test(await txt(v, ".barra-tabla")), await txt(v, ".barra-tabla"));
    },
    async guardado() {
      const p = await abrir({ ancho: 390, local: { "panel-accesos": [{ nombre: " ", url: "https://a.b" }, { nombre: 5, url: "https://a.b" }, { nombre: "x", url: "foo bar" }, { nombre: "X", url: "javascript:alert(1)" }, null, { nombre: "F".repeat(60), url: "https://" + "largo".repeat(11) + ".southcentralus.cloudapp.azure.com/" }], "panel-github": { cuando: 9e15, repos: [null] } } });
      const g = await listo(p, () => /Tablero nuevo/.test(document.querySelector("#lista-cambios").textContent)); prueba("Datos guardados danados no rompen el panel", /despejado/.test(await txt(p, "#estado")) && await p.locator("#propios li").count() === 1 && g, [await txt(p, "#estado"), await p.locator("#propios li").count(), await txt(p, "#lista-cambios")]);
      prueba("Un nombre y una direccion larguisimos no ensanchan la pagina", await cabe(p) && await p.evaluate(w => document.querySelector(".quitar").getBoundingClientRect().right < w, p.ancho));
    },
    async sinInternet() {
      const p = await abrir({ sw: true }); await p.evaluate(async () => { await navigator.serviceWorker.ready; const c = await caches.open("diamante-201"); await c.put("/x", new Response("x")); const r = await caches.open("aaa-otra"); await r.put(location.pathname, new Response("COPIA VIEJA", { headers: { "Content-Type": "text/html" } })); }); await listo(p, () => navigator.serviceWorker.controller); { const o = await p.context().newPage(); await o.goto(p.srv.url + "/panel/img/icono-192.png"); await o.close(); } p.srv.cerrar(); p.s.sinRed = true; await p.context().setOffline(true);
      await p.evaluate(d => { localStorage.setItem("rutina-v1", JSON.stringify(d)); }, semilla("2026-12-21"));
      await p.reload().catch(() => 0); prueba("Abre sin internet", await listo(p, () => /Sin internet/.test(document.querySelector("#estado").textContent) && document.querySelectorAll(".pieza").length > 8));
      prueba("Sin internet muestra lo guardado en el equipo", await listo(p, () => /Hoy toca Torso A/.test(document.querySelector("#vivo-rutina").textContent)));
      prueba("Y no toca las copias de las otras apps", await p.evaluate(async () => (await caches.keys()).includes("diamante-201")));
    }
  };
  Object.assign(grupos, {
    async tropiezos() {
      const p = await abrir({ dentro: AMBAS, espera: DATOS }), vistos = q => q.evaluate(() => { globalThis.titulos = []; new MutationObserver(() => titulos.push(document.querySelector("#estado").textContent)).observe(document.querySelector("#estado"), { childList: true, characterData: true, subtree: true }); }), clima = q => q.evaluate(() => [document.querySelector("#estado").textContent, cielo.parte]);
      p.s.tropiezo = 1; await p.evaluate(() => actualizar()); prueba("Una lectura que falla una sola vez no nubla el cielo", (await clima(p)).join() === "Cielo despejado,bien", await clima(p));
      /* La red se corta a mitad de una vuelta y vuelve: esa vuelta termina despues que la nueva. */
      p.srv.caidas["/rutina/"] = 500; const lenta = p.evaluate(() => { const v = Promise.all([revisarPaginas(), revisarCandados()]); estado.cortes++; return v.then(() => [estado.paginas.rutina.ok, localStorage.getItem("panel-caidas")]); }); const [bien, anotado] = await lenta; p.srv.caidas["/rutina/"] = 0; prueba("Lo que se preguntaba durante un corte se descarta", bien && !/rutina/.test(anotado), [bien, anotado]);
      await vistos(p); await p.evaluate(() => { estado.bases.rutina.error = estado.bases.diamante.error = "sin-red"; estado.enLinea = false; return actualizar(); }); await p.waitForTimeout(100); prueba("Al volver la red no anuncia que no se pueden leer tus datos", !(await p.evaluate(() => titulos)).some(x => /nublado/.test(x)) && (await clima(p))[1] === "bien", await p.evaluate(() => titulos));
      /* Todo GitHub Pages sin contestar, pero Firebase si: no es la red de aqui, y se cuenta desde cuando. */
      let muertas = true; await p.route(u => u.hostname === "127.0.0.1", r => muertas && r.request().method() === "HEAD" ? r.abort() : r.continue()); await p.evaluate(() => actualizar()); await p.evaluate(() => { const c = JSON.parse(localStorage.getItem("panel-caidas")); for (const k in c) c[k] -= 30 * 6e4; localStorage.setItem("panel-caidas", JSON.stringify(c)); return actualizar(); });
      prueba("Si se cae GitHub Pages entero, dice desde cuando", /Tormenta sobre tus páginas/.test(await txt(p, "#estado")) && /No responde desde hace 30 min/.test(await txt(p, "#detalle")), await txt(p, "#detalle")); muertas = false; await p.evaluate(() => actualizar());
      /* WiFi sin internet: las paginas fallan antes que las bases. */
      await vistos(p); await p.evaluate(async () => { const f = fetch; globalThis.fetch = (u, o) => { u = String(u); if (/firestore/.test(u)) return new Promise((_, no) => setTimeout(() => no(new TypeError("x")), 700)); return Promise.reject(new TypeError("x")); }; setTimeout(() => pintarCielo(mostrarTodo()), 2100); await actualizar(); globalThis.fetch = f; });      /* a los 2,1 s termina otra lectura y se repinta */
      prueba("Con WiFi sin internet no anuncia una tormenta que no hay", !(await p.evaluate(() => titulos)).some(x => /Tormenta/.test(x)) && /Sin internet/.test(await txt(p, "#estado")), await p.evaluate(() => titulos)); await p.evaluate(() => actualizar());
      await p.evaluate(() => { abrirVisor("rutina", "peso"); }); await p.waitForSelector("#visor tbody tr"); const filas = await p.locator("#visor tbody tr").count(); p.s.sinRed = true; await p.evaluate(() => { for (const x of visor.memoria.values()) x.leido -= 5 * 6e4; elegirCajon("peso"); }); prueba("Sin red, el visor conserva lo ya leido y dice de cuando es", await listo(p, () => /Esto se leyó hace 5 min/.test(document.querySelector("#aviso").textContent)) && filas > 10 && await p.locator("#visor tbody tr").count() === filas, [filas, await p.locator("#visor tbody tr").count()]); p.s.sinRed = false;
      const a = await p.evaluate(async () => { estado.servicios.github.leido = Date.now() + 5 * 36e5; await revisarServicios(); return estado.servicios.github.leido <= Date.now(); }); prueba("Con la hora corregida hacia atras se vuelven a pedir los avisos", a);
      const e = await abrir({ dentro: AMBAS, simula: { niega: "diamante-plus" } }); await listo(e, () => document.documentElement.dataset.clima === "aviso"); await e.evaluate(() => actualizar()); await e.evaluate(() => salir("diamante")); prueba("Al cerrar la cuenta equivocada, el cielo y el texto coinciden", await listo(e, () => /despejado/.test(document.querySelector("#estado").textContent) && document.documentElement.dataset.clima === "bien"), await clima(e));
      const l = await abrir({ dentro: AMBAS, local: { "rutina-v1": semilla("2026-12-21") }, espera: () => { const t = document.querySelector("#vivo-rutina"); globalThis.textos = globalThis.textos || []; if (t) textos.push(t.textContent); return document.querySelectorAll(".cajones b").length >= 6 && estado.rutina && !estado.rutina.local; } }); prueba("Al abrir no parpadea \"segun este equipo\"", !(await l.evaluate(() => textos)).some(x => /según este equipo/.test(x)));
    },
    async bajas() {
      /* Una laptop con un aviso largo: la columna no cabe y tiene que poder verse entera. */
      const p = await abrir({ ancho: 1280, alto: 580, dentro: AMBAS, simula: { niega: "diamante-plus" } }); await listo(p, () => !document.querySelector("#remedios").hidden); await p.evaluate(() => scrollTo(0, 1e6)); await p.waitForTimeout(150);
      const fuera = () => p.evaluate(() => [...document.querySelectorAll(".remedios .boton, .buscador")].filter(x => { const r = x.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight; }).map(x => x.textContent)); prueba("En una laptop, con un aviso largo, se llega a todos sus botones", !(await fuera()).length, await fuera());
      const q = await abrir({ ancho: 1440, alto: 860 }), y = () => q.evaluate(() => Math.round(document.querySelector("h1").getBoundingClientRect().top)), arriba = await y(); await q.evaluate(() => scrollTo(0, 1e6)); await q.waitForTimeout(150); prueba("Y si cabe, el titulo no se mueve al llegar al final", arriba === await y(), [arriba, await y()]);
      const m = await abrir({ ancho: 360, alto: 640, dentro: AMBAS, espera: DATOS }); await m.evaluate(() => { abrirVisor("diamante", "rango"); }); await m.waitForSelector("#visor .ficha"); prueba("En un celular corto se ve cuando cambio el dato", await m.isVisible("#visor-datos"));
      await m.evaluate(() => { entrarEnDato("Largo", Object.fromEntries(Array.from({ length: 40 }, (_, i) => ["campo" + i, { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8, i: 9, j: 10, k: 11, l: 12, m: 13, n: 14 }]))); document.querySelector("#visor .dentro").scrollTop = 1e6; [...document.querySelectorAll("#visor .nido, #visor .fila-abrir")].pop().click(); }); await m.waitForTimeout(120);
      const t = await m.evaluate(() => document.querySelector("#visor-camino b").getBoundingClientRect().top); prueba("Y al entrar en un dato se ve su titulo", t > 0 && t < 600, t);
    },
    async recargas() {
      const p = await abrir({ dentro: AMBAS, espera: DATOS }); await p.evaluate(() => { abrirVisor("rutina", "peso"); }); const n = await p.evaluate(() => history.length); for (let i = 0; i < 3; i++) { await p.reload(); await listo(p, () => document.querySelector("#visor") && document.querySelector("#visor").open); }
      const m = await p.evaluate(() => history.length); await p.keyboard.press("Escape"); prueba("Recargar con una ventana abierta no suma entradas al historial, y al cerrar queda limpio", n === m && await listo(p, () => !document.querySelector("dialog[open]") && !location.hash && !(history.state && history.state.ventana)), [n, m, p.url()]);
      /* La pagina de adentro usa Escape para lo suyo. */
      await p.click('#app-chuta button:has-text("Cómo se ve")'); const f = p.frameLocator("#vista-marco iframe"); await f.locator("h1").waitFor(); await p.waitForTimeout(100); await p.evaluate(() => { const d = document.querySelector("#vista-marco iframe").contentDocument, x = d.createElement("nav"); x.textContent = "menu"; d.body.append(x); d.addEventListener("keydown", ev => { if (ev.key === "Escape" && !x.hidden) x.hidden = true; }); });
      await f.locator("h1").click(); await p.keyboard.press("Escape"); await p.waitForTimeout(150); const sigue = await p.evaluate(() => document.querySelector("#vista").open && document.querySelector("#vista-marco iframe").contentDocument.querySelector("nav").hidden); await p.keyboard.press("Escape"); prueba("Escape cierra primero lo de la pagina de adentro y despues la vista previa", sigue && await listo(p, () => !document.querySelector("dialog[open]")), sigue);
    }
  });
  /* Los grupos no dependen entre si: van a la vez, de tres en tres. */
  const cola = Object.keys(grupos).filter(n => !solo || n === solo), uno = async () => { for (let n; n = cola.shift();) await grupos[n]().catch(e => prueba(`${n}: no termino`, false, e.message.slice(0, 400))); };
  await Promise.all([uno(), uno(), uno()]); prueba("Sin errores en la consola", !errores.length, errores.slice(0, 6)); await nav.close();
}

(async () => { const solo = process.argv[2]; if (!solo || solo === "calculos") await calculos(); if (solo !== "calculos") await pantalla(solo); cierre("Panel"); process.exit(); })();
