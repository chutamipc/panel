/* Abrir el panel sin internet y mas rapido.
   - Solo atiende los archivos de esta carpeta: las preguntas de "responde o no",
     GitHub y Firebase van siempre directo a la red.
   - index.html: primero la red; si tarda mas de 3.5 s, no hay o responde con error, la copia. El panel
     vive en el mismo servidor que vigila: tiene que abrir tambien cuando ese servidor falla.
   - Archivos con ?v=, fuentes e imagenes: la copia, porque cada version tiene su direccion.
   - plan.js y datos.js de Rutina (con ellos se calcula que toca hoy): igual, con 1.5 s de espera.
   - Al instalar una version se pide todo de nuevo: GitHub Pages deja que el navegador reuse
     cada archivo 10 minutos y se podria guardar la portada anterior.
   - Las caches son de todo el dominio: solo se lee la propia y solo se borran las que
     empiezan por "panel-". */
var VERSION = "1.3", CACHE = "panel-v" + VERSION;
var CODIGO = ["css/panel.css", "js/util.js", "js/accesos.js", "js/momentos.js", "js/ciudad.js", "js/cielo.js", "js/github.js", "js/nube.js", "js/estado.js", "js/tablero.js", "js/visor.js", "js/ventanas.js", "js/inicio.js", "js/trabajador-rutina.js"];
var RUTINA = ["/rutina/js/plan.js", "/rutina/js/datos.js"];
var BASE = ["./", "manifest.webmanifest", "fonts/anek-latin.woff2", "img/icono.svg", "img/chuta.webp"].concat(CODIGO.map(function (f) { return f + "?v=" + VERSION; }));
function deNuevo(l) { return l.map(function (u) { return new Request(u, { cache: "reload" }); }); }
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all([c.addAll(deNuevo(BASE)), c.addAll(deNuevo(RUTINA)).catch(function () { /* se guardan al usarlos */ })]); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf("panel-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function copiaDe(que) { return caches.open(CACHE).then(function (c) { return c.match(que); }); }
/* Primero la red. Si tarda mas de ms, no hay o responde con error, la copia; y si no hay copia, lo que diga la red. */
function redOCopia(e, clave, ms) {
  var guardado = null, red = fetch(e.request).then(function (r) {
    if (r.status >= 400) return copiaDe(clave).then(function (c) { return c || r; });
    if (r.ok) { var otra = r.clone(); guardado = caches.open(CACHE).then(function (c) { return c.put(clave, otra); }); }
    return r;
  });
  /* Aunque ya se haya contestado con la copia, se espera a la red para dejarla al dia. */
  e.waitUntil(red.then(function () { return guardado; }).catch(function () { /* sin red */ }));
  var tarde = new Promise(function (listo) { setTimeout(listo, ms); }).then(function () { return copiaDe(clave); });
  return Promise.race([red, tarde]).then(function (r) { return r || red; }).catch(function () { return copiaDe(clave).then(function (c) { return c || Response.error(); }); });
}
self.addEventListener("fetch", function (e) {
  var req = e.request, url = new URL(req.url), aqui = new URL("./", self.location.href);
  if (req.method !== "GET" || url.origin !== aqui.origin) return;
  if (RUTINA.indexOf(url.pathname) >= 0) { e.respondWith(redOCopia(e, url.pathname, 1500)); return; }
  if (url.pathname.indexOf(aqui.pathname) !== 0) return;
  if (url.pathname === aqui.pathname || url.pathname === aqui.pathname + "index.html") { e.respondWith(redOCopia(e, "./", 3500)); return; }
  e.respondWith(copiaDe(req).then(function (r) {
    return r || fetch(req).then(function (res) { if (res.ok) { var copia = res.clone(); e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(req, copia); })); } return res; })
      .catch(function () { return copiaDe(url.pathname + "?v=" + VERSION).then(function (x) { return x || Response.error(); }); });
  }));
});
