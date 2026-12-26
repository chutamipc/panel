"use strict";
/* Ventanas: vista previa, buscador, agregar acceso y avisos. Son <dialog>
   nativos: el foco queda adentro, Escape las cierra y vuelve a donde estabas.
   Cada una entra en el historial para que el boton atras del celular la cierre. */

/* La entrada del historial a la que se vuelve al cerrar. Hay que recordarla: cada enlace que se toca dentro de "Como
   se ve" suma otra entrada, y retroceder una sola dejaria puesta la direccion de la ventana. */
let entradaAnterior = null;
function abrirVentana(id, ancla) {
  const v = $("#" + id), raiz = document.documentElement;
  if (v.open) return;
  for (const otra of $$("dialog[open]")) otra.close();
  /* Con una ventana abierta desaparece la barra de desplazamiento: se deja su hueco para que la pagina no salte de lado. */
  if (!raiz.classList.contains("con-ventana")) raiz.style.setProperty("--barra", innerWidth - raiz.clientWidth + "px");
  v.showModal(); raiz.classList.add("con-ventana");
  const habia = !!(history.state && history.state.ventana), nav = self.navigation && navigation.currentEntry ? navigation : null;
  if (!habia) entradaAnterior = nav && nav.currentEntry.key;
  else if (!entradaAnterior && nav) { const a = nav.entries()[nav.currentEntry.index - 1]; entradaAnterior = a ? a.key : null; }      /* se recargo con la ventana abierta: es la de justo antes */
  history[habia ? "replaceState" : "pushState"]({ ventana: id }, "", ancla || "#" + id);
  Cielo.pedir();
}
function salirDelHistorial(id) {
  if (!(history.state && history.state.ventana === id)) return;
  if (self.navigation && entradaAnterior && navigation.entries().some(x => x.key === entradaAnterior)) {
    const viaje = navigation.traverseTo(entradaAnterior), nada = () => { /* otra navegacion se adelanto */ };
    viaje.committed.catch(nada); viaje.finished.catch(nada); return;
  }
  history.back();
  /* En un navegador sin esa funcion puede que solo haya retrocedido la pagina de adentro: al menos, la direccion queda limpia. */
  setTimeout(() => { if (history.state && history.state.ventana && !$("dialog[open]")) history.replaceState(null, "", location.pathname + location.search); }, 300);
}
function prepararVentanas() {
  for (const v of $$("dialog")) {
    /* Tocar afuera la cierra, pero solo si el gesto empezo afuera: al seleccionar texto el raton puede terminar en cualquier parte. */
    let desde = null; v.addEventListener("pointerdown", ev => { desde = ev.target; });
    v.addEventListener("click", ev => { if (ev.target === v && desde === v || ev.target.closest("[data-cerrar]")) v.close(); });
    v.addEventListener("close", () => {
      if (v.id === "vista") $("#vista-marco").replaceChildren();          /* deja de gastar memoria y red */
      if ($$("dialog[open]").length) return;
      document.documentElement.classList.remove("con-ventana");
      salirDelHistorial(v.id);
    });
  }
  /* Escape dentro del visor va de a poco: primero borra el filtro, luego sube un nivel y al final cierra. */
  $("#visor").addEventListener("keydown", ev => {
    if (ev.key !== "Escape" || ev.defaultPrevented) return;
    const campo = ev.target.closest("input");
    if (campo && campo.value) { ev.preventDefault(); campo.value = ""; campo.dispatchEvent(new Event("input")); }
    else if (visor.camino.length > 1) { ev.preventDefault(); subirA(visor.camino.length - 2); }
  });
  /* El gesto atras del celular tambien sube un nivel antes de cerrar. */
  $("#visor").addEventListener("cancel", ev => { if (visor.camino.length > 1) { ev.preventDefault(); subirA(visor.camino.length - 2); } });
  addEventListener("popstate", () => { if (!(history.state && history.state.ventana)) for (const v of $$("dialog[open]")) v.close(); });
  $("#agregar form").addEventListener("submit", guardarPropio);
  $("#agregar-quitar").addEventListener("click", quitarPropio);
  prepararBuscador();
}

/* ---------- Avisos cortos ---------- */

let relojAviso = 0;
function avisar(texto) {
  const a = $("#aviso"); a.textContent = texto; a.hidden = false;
  /* Un dialog abierto tapa todo lo demas: el aviso se muda adentro para que se vea y se lea. */
  ($("dialog[open]") || document.body).append(a);
  clearTimeout(relojAviso); relojAviso = setTimeout(() => { a.hidden = true; }, 7000);
}
async function copiarTexto(texto) {
  try { await navigator.clipboard.writeText(texto); avisar("Copiado."); }
  catch (e) { avisar("El navegador no dejó copiar. Toca JSON y selecciónalo a mano."); }
}

/* ---------- Como se ve: la pagina real a tamaño de celular o de PC ---------- */

/* borde: marco del equipo dibujado, a los lados y arriba. */
const TAMANOS = { celular: { ancho: 390, alto: 800, borde: [10, 26], nombre: "Celular" }, pc: { ancho: 1440, alto: 900, borde: [18, 18], nombre: "PC" } };
const vista = { app: null, tamano: "celular" };
function abrirVista(id, tamano) {
  vista.app = ACCESOS.apps.find(a => a.id === id); vista.tamano = tamano || (matchMedia("(min-width: 900px)").matches ? "pc" : "celular");
  abrirVentana("vista", "#ver/" + id);
  $("#vista-titulo").textContent = vista.app.nombre; $("#vista-abrir").href = vista.app.url;
  const f = h("iframe", { src: vista.app.url, title: "Vista previa de " + vista.app.nombre });
  /* Con el foco adentro, Escape le llega a esa pagina y no a esta. Si ella reacciona (cierra una ventana o un menu suyo)
     era para ella; si no cambia nada, cierra la vista previa. */
  f.addEventListener("load", () => {
    try {
      const doc = f.contentDocument;
      f.contentWindow.addEventListener("keydown", ev => {
        if (ev.key !== "Escape") return;
        let suya = !!doc.querySelector("dialog[open]"); const vigia = new MutationObserver(() => { suya = true; }); vigia.observe(doc, { subtree: true, childList: true, attributes: true });
        setTimeout(() => { suya = suya || ev.defaultPrevented || vigia.takeRecords().length > 0; vigia.disconnect(); if (!suya) $("#vista").close(); }, 0);
      }, true);
    } catch (e) { /* se fue a otro sitio */ }
  });
  $("#vista-marco").replaceChildren(f);
  ajustarVista();
}
function ajustarVista() {
  const t = TAMANOS[vista.tamano], marco = $("#vista-marco"), zona = marco.parentElement, f = $("iframe", marco);
  poner($("#vista-tamanos"), Object.entries(TAMANOS).map(([k, x]) => h("button", { type: "button", "aria-pressed": String(k === vista.tamano), onclick: () => { vista.tamano = k; ajustarVista(); $("#vista-tamanos [aria-pressed=true]").focus(); } }, icono(k === "pc" ? "i-pc" : "i-cel"), x.nombre)));
  if (!f) return;
  const [bx, by] = t.borde, escala = Math.min(1, zona.clientWidth / (t.ancho + 2 * bx), zona.clientHeight / (t.alto + 2 * by));
  marco.className = "marco " + vista.tamano; marco.style.width = (t.ancho + 2 * bx) * escala + "px"; marco.style.height = (t.alto + 2 * by) * escala + "px"; marco.style.setProperty("--e", escala);
  f.style.width = t.ancho + "px"; f.style.height = t.alto + "px"; f.style.transform = "scale(" + escala + ")"; f.style.left = bx * escala + "px"; f.style.top = by * escala + "px";
}

/* ---------- Buscador ---------- */

function indice() {
  const l = [], mas = (nombre, que, ico, abrir, extra) => l.push({ nombre, que, icono: ico, abrir, texto: llano(nombre + " " + que + " " + (extra || "")), solo: llano(nombre) });
  /* replace: la pagina ocupa en el historial el lugar del buscador, y "atras" vuelve al panel. */
  const ir = url => () => { if (/^https?:/.test(url)) window.open(url, "_blank", "noopener"); else location.replace(url); return !/^https?:/.test(url); };
  for (const a of ACCESOS.apps) {
    mas(a.nombre, a.que, "i-pagina", ir(a.url), "abrir app pagina " + a.busca);
    mas("Cómo se ve " + a.nombre, "Vista previa en celular y PC", "i-ojo", () => abrirVista(a.id), "vista previa");
    for (const x of a.atajos || []) mas(x.nombre, a.nombre, x.icono, ir(x.url), x.busca);
  }
  for (const b of ACCESOS.bases) {
    for (const c of b.cajones) mas(c.nombre, "Datos de " + b.nombre, "i-tabla", () => abrirVisor(b.id, c.id), "base de datos bd ver tabla");
    for (const x of ACCESOS.firebase) mas(x.nombre, "Firebase, " + b.nombre, x.icono, ir(FIREBASE + b.proyecto + x.ruta), "consola " + x.busca);
  }
  for (const r of reposFijos()) for (const x of ACCESOS.github) mas(x.nombre, "GitHub, " + r, x.icono, ir(GH + r + x.ruta), ((ACCESOS.apps.find(a => a.repo === r) || {}).nombre || "Mis nubes") + " " + x.busca);
  for (const x of ACCESOS.otros) mas(x.nombre, x.que, x.icono, ir(x.url), x.busca);
  for (const x of leerPropios()) mas(x.nombre, new URL(x.url).host, "i-fuera", ir(x.url), "mis accesos");
  return l;
}
/* Todas las palabras tienen que estar; gana lo que empieza igual que el nombre. */
function buscar(lista, texto) {
  const q = llano(texto).trim(), palabras = q.split(/\s+/).filter(Boolean);
  if (!palabras.length) return lista.filter(x => x.icono === "i-pagina").concat(lista.filter(x => x.icono === "i-tabla").slice(0, 3));
  const nota = x => (x.solo === q ? 8 : 0) + (x.solo.startsWith(q) ? 4 : 0) + palabras.filter(p => x.solo.split(/\s+/).some(y => y.startsWith(p))).length * 2 + (x.icono === "i-pagina" ? 1 : 0);
  return lista.filter(x => palabras.every(p => x.texto.includes(p))).map((x, i) => [nota(x), -i, x]).sort((a, b) => b[0] - a[0] || b[1] - a[1]).map(x => x[2]).slice(0, 9);
}
function prepararBuscador() {
  const campo = $("#buscar-texto"), lista = $("#buscar-lista"); let todos = [], hallados = [], elegido = 0;
  const marcar = i => { elegido = i; $$("[role=option]", lista).forEach((el, j) => { el.setAttribute("aria-selected", String(j === i)); if (j === i) el.scrollIntoView({ block: "nearest" }); }); if (hallados.length) campo.setAttribute("aria-activedescendant", "op-" + i); else campo.removeAttribute("aria-activedescendant"); };
  /* Si abre otra ventana del panel, ella misma cierra el buscador; si se va a otra pagina, no hace falta. */
  const usar = x => { const seVa = x.abrir(); if (!seVa && $$("dialog[open]").length === 1) $("#buscar").close(); };
  const pintar = () => {
    hallados = buscar(todos, campo.value);
    poner(lista, hallados.map((x, i) => h("li", { role: "option", id: "op-" + i, "aria-selected": "false", onclick: () => usar(x), onpointermove: () => { if (i !== elegido) marcar(i); } }, icono(x.icono), h("span", {}, h("b", {}, x.nombre), h("small", {}, x.que)))));
    $("#buscar-nada").hidden = hallados.length > 0; marcar(0);
  };
  campo.addEventListener("input", pintar);
  campo.addEventListener("keydown", ev => {
    const n = hallados.length; if (!n) return;
    if (ev.key === "ArrowDown") { ev.preventDefault(); marcar((elegido + 1) % n); } else if (ev.key === "ArrowUp") { ev.preventDefault(); marcar((elegido + n - 1) % n); }
    else if (ev.key === "Enter") { ev.preventDefault(); usar(hallados[elegido]); }
  });
  const abrir = () => { todos = indice(); campo.value = ""; pintar(); abrirVentana("buscar"); campo.focus(); };
  $$("[data-buscar]").forEach(b => b.addEventListener("click", abrir));
  document.addEventListener("keydown", ev => {
    const escribe = ev.target.closest && ev.target.closest("input, textarea, select");
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k" || ev.key === "/" && !escribe && !$("dialog[open]")) { ev.preventDefault(); if (!$("#buscar").open) abrir(); }
  });
}

/* ---------- Agregar un acceso propio ---------- */

/* El acceso que se edita, o null si es nuevo. Se busca por lo que es y no por su lugar en la lista: otra pestaña pudo cambiarla. */
let editando = null;
const lugarDe = (lista, x) => x ? lista.findIndex(y => y.nombre === x.nombre && y.url === x.url) : -1;
function abrirAgregar(x) {
  editando = x || null; x = x || { nombre: "", url: "" };
  $("#agregar-titulo").textContent = editando ? "Editar acceso" : "Agregar acceso";
  $("#agregar-nombre").value = x.nombre; $("#agregar-url").value = x.url; $("#agregar-error").hidden = true; $("#agregar-quitar").hidden = !editando;
  abrirVentana("agregar"); $("#agregar-nombre").focus();
}
/* "sophos.com" se completa con https://. Solo se aceptan direcciones web. */
function limpiarUrl(texto) {
  let t = String(texto || "").trim(); if (!t) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t) || /^[\w.-]+:\d+(\/|$)/.test(t)) t = "https://" + t;
  try { const u = new URL(t); return ["http:", "https:"].includes(u.protocol) && u.hostname && !/[\s%]/.test(u.hostname) && !u.username && !u.password ? u.href : null; } catch (e) { return null; }
}
function guardarPropio(ev) {
  ev.preventDefault(); const nombre = $("#agregar-nombre").value.trim().slice(0, 60), url = limpiarUrl($("#agregar-url").value), error = $("#agregar-error");
  if (!nombre || !url) { error.textContent = !nombre ? "Ponle un nombre." : "Esa dirección no sirve. Escribe algo como https://portal.ejemplo.com, sin usuario ni clave."; error.hidden = false; $(nombre ? "#agregar-url" : "#agregar-nombre").focus(); return; }
  const l = leerPropios(), i = lugarDe(l, editando); if (i < 0) l.push({ nombre, url }); else l[i] = { nombre, url };
  if (!guardarCopia(CLAVE_PROPIOS, l)) { error.textContent = "El navegador no dejó guardar."; error.hidden = false; return; }
  terminarPropio(editando ? "Acceso guardado." : "Acceso agregado en este equipo.", i);
}
/* La lista se vuelve a crear, asi que el foco se lleva a mano al que se toco (o al boton de agregar). */
function terminarPropio(texto, i) {
  $("#agregar").close(); pintarPropios(); avisar(texto);
  if (i >= 0) ($$("#propios .quitar")[i] || $("#otros .agrega")).focus({ preventScroll: true });
}
function quitarPropio() { const l = leerPropios(), i = lugarDe(l, editando); if (i >= 0) { l.splice(i, 1); guardarCopia(CLAVE_PROPIOS, l); } terminarPropio("Acceso quitado.", i); }
