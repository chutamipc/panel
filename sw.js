/* Abrir el panel sin internet y mas rapido.
   - Solo atiende los archivos de esta carpeta: las preguntas de "responde o no",
     GitHub y Firebase van siempre directo a la red.
   - index.html: primero la red; si tarda mas de 3.5 s o no hay, la copia.
   - Archivos con ?v=, fuentes e imagenes: la copia, porque cada version tiene su direccion.
   - plan.js y datos.js de Rutina (con ellos se calcula que toca hoy): primero la red y, sin
     internet, la copia.
   - Al instalar una version se pide todo de nuevo: GitHub Pages deja que el navegador reuse
     cada archivo 10 minutos y se podria guardar la portada anterior.
   - Las caches son de todo el dominio: solo se lee la propia y solo se borran las que
     empiezan por "panel-". */
var VERSION = "1.1", CACHE = "panel-v" + VERSION;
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
self.addEventListener("fetch", function (e) {
  var req = e.request, url = new URL(req.url), aqui = new URL("./", self.location.href);
  if (req.method !== "GET" || url.origin !== aqui.origin) return;
  if (RUTINA.indexOf(url.pathname) >= 0) {
    e.respondWith(caches.open(CACHE).then(function (c) { return fetch(req).then(function (res) { if (res.ok) c.put(url.pathname, res.clone()); return res; }).catch(function () { return c.match(url.pathname).then(function (r) { return r || Response.error(); }); }); }));
    return;
  }
  if (url.pathname.indexOf(aqui.pathname) !== 0) return;
  var portada = url.pathname === aqui.pathname || url.pathname === aqui.pathname + "index.html";
  function copiaDe(que) { return caches.open(CACHE).then(function (c) { return c.match(que); }); }
  function guardar(res) { if (res.ok) { var copia = res.clone(); e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(portada ? "./" : req, copia); })); } return res; }
  if (!portada) {
    e.respondWith(copiaDe(req).then(function (r) {
      return r || fetch(req).then(guardar).catch(function () { return copiaDe(url.pathname + "?v=" + VERSION).then(function (x) { return x || Response.error(); }); });
    }));
    return;
  }
  var red = fetch(req).then(guardar), espera = new Promise(function (listo) { setTimeout(listo, 3500); });
  e.respondWith(Promise.race([red, espera.then(function () { return copiaDe("./"); })]).then(function (r) { return r || red; }).catch(function () { return copiaDe("./").then(function (r) { return r || Response.error(); }); }));
});
