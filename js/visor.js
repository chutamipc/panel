"use strict";
/* El visor de las bases: ver los datos sin salir del panel. Solo lee.
   Sirve para cualquier dato: formaDe() decide si algo se ve mejor como tabla,
   como ficha (campo y valor) o como un dato suelto, y se puede entrar en lo que
   este anidado. Si agregas campos en las apps, aqui aparecen solos. */

/* ---------- Que forma tiene un dato (sin dibujar nada) ---------- */

const esGrupo = v => v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);
const esFecha = t => typeof t === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t);
const esSuelto = v => v === null || v === undefined || typeof v !== "object" || v instanceof Date;
/* Lista corta de datos sueltos, como un marcador [7, 13]: cabe en una celda. */
const esCorta = v => Array.isArray(v) && v.length > 0 && v.length <= 4 && v.every(x => esSuelto(x) && String(x).length < 14);

function columnasDe(filas) {
  const vistas = new Map();
  for (const f of filas) for (const k of Object.keys(f)) if (!vistas.has(k)) vistas.set(k, true);
  /* Lo largo (identificadores, frases) va al final para que lo util se vea primero. */
  const largo = k => { const t = filas.slice(0, 40).map(f => f[k]).filter(v => typeof v === "string"); return t.length > 0 && t.reduce((n, v) => n + v.length, 0) / t.length > 24; };
  const todas = [...vistas.keys()];
  return todas.filter(k => !largo(k)).concat(todas.filter(largo));
}
/* Devuelve { tipo: "tabla", clave, columnas, filas: [{ clave, valor, celdas }] }
   o { tipo: "ficha", pares } o { tipo: "dato", valor } o { tipo: "vacio" }. */
function formaDe(v) {
  if (esSuelto(v)) return { tipo: "dato", valor: v };
  if (Array.isArray(v)) {
    if (!v.length) return { tipo: "vacio" };
    if (v.every(esGrupo)) return { tipo: "tabla", clave: null, columnas: columnasDe(v), filas: v.map((x, i) => ({ clave: String(i + 1), valor: x, celdas: x })) };
    if (v.every(x => Array.isArray(x) && x.length <= 12)) {
      const n = Math.max(...v.map(x => x.length)), filas = v.map((x, i) => ({ clave: String(i + 1), valor: x, celdas: Object.fromEntries(x.map((y, j) => [String(j + 1), y])) }));
      return { tipo: "tabla", clave: null, columnas: Array.from({ length: n }, (_, j) => String(j + 1)), filas };
    }
    return { tipo: "tabla", clave: null, columnas: ["valor"], filas: v.map((x, i) => ({ clave: String(i + 1), valor: x, celdas: { valor: x } })) };
  }
  const claves = Object.keys(v);
  if (!claves.length) return { tipo: "vacio" };
  const fechas = claves.every(esFecha), grupos = claves.every(k => esGrupo(v[k]));
  if (fechas) claves.sort().reverse();
  if (fechas || grupos && claves.length > 1) {
    const filas = claves.map(k => ({ clave: k, valor: v[k], celdas: esGrupo(v[k]) ? v[k] : { valor: v[k] } }));
    return { tipo: "tabla", clave: fechas ? "fecha" : "nombre", columnas: columnasDe(filas.map(f => f.celdas)), filas };
  }
  return { tipo: "ficha", pares: claves.map(k => [k, v[k]]) };
}
const cuantosDe = v => Array.isArray(v) ? plural(v.length, "elemento", "elementos") : plural(Object.keys(v).length, "campo", "campos");
function textoDe(v) {
  if (v === null || v === undefined || v === "") return "–";
  if (v === true) return "sí"; if (v === false) return "no";
  if (v instanceof Date) return fechaHora(v);
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) && !isNaN(Date.parse(v))) return fechaHora(v);
  if (esCorta(v)) return v.map(textoDe).join(", ");
  return String(v);
}
function comparar(a, b) {
  const x = a instanceof Date ? a.getTime() : a, y = b instanceof Date ? b.getTime() : b;
  if (!hayValor(x) || !hayValor(y)) return hayValor(x) ? -1 : hayValor(y) ? 1 : 0;
  return typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "es", { numeric: true });
}

/* ---------- Ventana ---------- */

/* camino: por donde vas entrando. Cada paso { titulo, valor, cajon?, foto?, ver }. En ver queda como dejaste la
   tabla (filtro, orden, cuantas filas y hasta donde bajaste), para encontrarla igual al volver. */
const visor = { base: "rutina", cajon: null, camino: [], doc: null, crudo: false, pedido: 0, memoria: new Map(), pintado: null };
const verDe = paso => paso.ver || (paso.ver = { filtro: "", orden: null, cuantas: 60, x: 0, y: 0 });
/* Lo leido sirve un minuto: la ventana puede quedar abierta dias y no debe mostrar lo de ayer como si fuera de ahora. */
const RECIENTE = 60000;

function abrirVisor(base, cajon) {
  visor.base = base || visor.base; visor.cajon = cajon || null;
  if (!$("#visor").open) abrirVentana("visor", "#datos/" + visor.base);
  pintarLado(); elegirCajon(visor.cajon || baseDe(visor.base).cajones[0].id);
}
/* Repintar destruye el boton que se acaba de tocar: se recuerda cual era y se le devuelve el foco. */
function conFoco(caja, pintar) {
  const a = caja.contains(document.activeElement) ? document.activeElement : null, texto = a && a.textContent, i = a ? $$("button", caja).filter(b => b.textContent === texto).indexOf(a) : -1;
  pintar();
  if (a && !a.isConnected) { const b = $$("button", caja).filter(x => x.textContent === texto)[Math.max(0, i)]; if (b) b.focus({ preventScroll: true }); }
}
function pintarLado() { conFoco($(".lado"), dibujarLado); }
function dibujarLado() {
  const b = baseDe(visor.base), x = sesionDe(b.id);
  poner($("#visor-bases"), ACCESOS.bases.map(y => h("button", { type: "button", "aria-pressed": String(y.id === b.id), onclick: () => { visor.base = y.id; pintarLado(); elegirCajon(y.cajones[0].id); } }, y.nombre)));
  poner($("#visor-cajones"), b.cajones.map(c => h("li", {}, h("button", { type: "button", "aria-current": c.id === visor.cajon ? "true" : null, onclick: () => elegirCajon(c.id) }, c.nombre))));
  /* En el celular los cajones van en una fila que se corre: el elegido queda a la vista. */
  const fila = $("#visor-cajones"), e = $("[aria-current]", fila); if (e) fila.scrollLeft += e.getBoundingClientRect().left - fila.getBoundingClientRect().left - (fila.clientWidth - e.offsetWidth) / 2;
  poner($("#visor-cuenta"), x.usuario ? [h("p", { class: "nota" }, x.usuario.email || "Con sesión"), h("button", { class: "enlace", type: "button", onclick: () => cerrarSesion(b.id) }, "Cerrar sesión")] : null);
}
/* Al cerrar sesion o cambiar de cuenta no queda nada leido, ni en memoria ni en la pagina, este abierta la ventana o no. */
function vaciarVisor(id) {
  for (const k of [...visor.memoria.keys()]) if (k.startsWith(id + "/")) visor.memoria.delete(k);
  if (visor.base !== id) return;
  visor.pedido++; visor.doc = null; visor.camino = [];
  for (const x of ["cuerpo", "cuenta", "datos", "camino", "acciones"]) $("#visor-" + x).replaceChildren();
}
async function cerrarSesion(id) {
  if (!confirm("¿Cerrar tu sesión de " + baseDe(id).nombre + "? También se cierra en la app, en este equipo. Tus datos siguen en la nube.")) return;
  try { await salir(id); } catch (e) { avisar("No se pudo cerrar la sesión. Intenta otra vez."); }
}

async function elegirCajon(id, otraVez) {
  const b = baseDe(visor.base), c = b.cajones.find(x => x.id === id) || b.cajones[0], x = sesionDe(b.id), uid = x.usuario && x.usuario.uid, clave = b.id + "/" + uid + "/" + c.ruta;
  /* Al leer de nuevo el mismo cajon, la tabla queda como estaba. */
  const ver = otraVez && visor.camino.length && visor.cajon === c.id ? visor.camino[0].ver : undefined, guardado = visor.memoria.get(clave);
  visor.cajon = c.id; visor.crudo = false; pintarLado();
  const pedido = ++visor.pedido;
  if (!x.usuario) { visor.camino = [{ titulo: c.nombre, falta: x.estado !== "cargando", cargando: x.estado === "cargando" }]; visor.doc = null; pintarVisor(); return; }
  /* Lo viejo se lee de nuevo, pero no se tira hasta tener lo nuevo: puede no haber red. */
  const sirve = !!guardado && !otraVez && Math.abs(Date.now() - guardado.leido) < RECIENTE;
  const mostrar = ({ d }) => { visor.doc = d; visor.camino = [{ titulo: c.nombre, valor: d ? c.campo ? (d.datos || {})[c.campo] || {} : d.datos : {}, cajon: c, ver }]; };
  if (!sirve) { visor.camino = [{ titulo: c.nombre, cargando: true }]; visor.doc = null; pintarVisor(); }
  try {
    if (!sirve) {
      const leido = await leerCajon(b, c, uid);
      /* Si mientras tanto se cerro la sesion o entro otra cuenta, lo leido no se guarda ni se muestra. */
      if (!sesionDe(b.id).usuario || sesionDe(b.id).usuario.uid !== uid) return;
      visor.memoria.set(clave, { leido: Date.now(), d: leido });
    }
    if (pedido !== visor.pedido) return;
    mostrar(visor.memoria.get(clave));
  } catch (e) {
    if (pedido !== visor.pedido) return;
    const viejo = e.codigo === "sin-red" ? visor.memoria.get(clave) : null;
    if (viejo) { mostrar(viejo); avisar("Sin conexión. Esto se leyó " + haceCuanto(viejo.leido, Date.now()) + "."); }
    else { visor.doc = null; visor.camino = [{ titulo: c.nombre, error: explicarError(e.codigo) }]; }
  }
  pintarVisor();
}
async function leerCajon(b, c, uid) {
  const ruta = c.ruta.replace("{uid}", uid);
  if (c.coleccion) {
    const r = await leerColeccion(b, ruta, { cuantos: 200, orden: c.orden, campos: c.campos });
    return { ruta, coleccion: true, siguiente: r.siguiente, docs: r.docs, datos: r.docs.map(d => Object.assign({ documento: d.id }, d.datos)), bytes: c.campos ? null : r.docs.reduce((n, d) => n + d.bytes, 0), cambiado: r.docs.map(d => d.cambiado).filter(Boolean).sort().pop() || null };
  }
  return b.id === "diamante" ? leerDiamante(b, ruta.split("/")[1]) : leerDocumento(b, ruta);
}
async function cargarMas() {
  const pedido = visor.pedido, paso = visor.camino[0], b = baseDe(visor.base), c = b.cajones.find(x => x.id === visor.cajon), d = visor.doc, r = await leerColeccion(b, d.ruta, { cuantos: 200, orden: c.orden, campos: c.campos, pagina: d.siguiente });
  verDe(paso).cuantas = d.datos.length + 200;              /* lo recien traido queda a la vista */
  d.siguiente = r.siguiente; d.docs = d.docs.concat(r.docs); d.datos = d.datos.concat(r.docs.map(x => Object.assign({ documento: x.id }, x.datos)));
  if (pedido === visor.pedido) { paso.valor = d.datos; pintarVisor(); }     /* si ya se paso a otro cajon, no se toca */
}

function entrarEnDato(titulo, valor, extra) { visor.camino.push(Object.assign({ titulo, valor }, extra)); visor.crudo = false; pintarVisor(true); }
function subirA(i) { visor.camino.length = i + 1; visor.crudo = false; pintarVisor(true); }

/* Como se llama una fila: su documento, su mapa y dia, o su clave. */
const nombreDe = x => x.valor && (x.valor.documento || x.valor.mapa && x.valor.mapa + (x.valor.dia ? ", " + x.valor.dia : "")) || x.clave;

/* Al tocar una fila: si el cajon tiene un documento con el detalle, se lee; si es una foto, se baja recien ahi. */
async function abrirFila(fila) {
  const c = visor.camino.length === 1 ? visor.camino[0].cajon : null, b = baseDe(visor.base), nombre = nombreDe(fila);
  if (!c || !c.detalle && !c.foto) { entrarEnDato(nombre, fila.valor); return; }
  entrarEnDato(nombre, null, { cargando: true });
  const paso = visor.camino[visor.camino.length - 1];
  try {
    const d = c.foto ? await leerDocumento(b, visor.doc.ruta + "/" + fila.valor.documento) : await leerDiamante(b, c.detalle.replace("{id}", fila.valor.id).split("/")[1]);
    if (!d) paso.error = "Ese documento ya no existe.";
    else if (c.foto) { paso.foto = d.datos[c.foto]; paso.valor = Object.fromEntries(Object.entries(d.datos).filter(([k]) => k !== c.foto)); paso.bytes = d.bytes; }
    else paso.valor = d.datos;
  } catch (e) { paso.error = explicarError(e.codigo); }
  paso.cargando = false;
  if (visor.camino.includes(paso)) pintarVisor();
}

/* ---------- Dibujo ---------- */

/* nombre: como se llamara el dato al entrar en el. */
function celda(v, nombre) {
  if (esSuelto(v) || esCorta(v)) return textoDe(v);
  if (esGrupo(v) && !Object.keys(v).length || Array.isArray(v) && !v.length) return "vacío";
  return h("button", { class: "nido", type: "button", onclick: ev => { ev.stopPropagation(); entrarEnDato(nombre, v); } }, cuantosDe(v));
}
/* Al entrar en un dato o subir un nivel el foco va al titulo, para que se anuncie donde estas. */
function pintarVisor(alPrincipio) {
  const hoja = $(".hoja"), antes = document.activeElement, dentro = hoja.contains(antes);
  conFoco($("#visor-acciones"), () => dibujarVisor(alPrincipio));
  const perdido = dentro && !antes.isConnected && !hoja.contains(document.activeElement);
  if (perdido || alPrincipio && (dentro || document.activeElement === document.body)) { const t = $("#visor-camino b"); if (t) t.focus({ preventScroll: true }); }
}
function dibujarVisor(alPrincipio) {
  const paso = visor.camino[visor.camino.length - 1], b = baseDe(visor.base), d = visor.doc, cuerpo = $("#visor-cuerpo"), x = sesionDe(b.id);
  if (visor.pintado) anotarLugar(cuerpo, verDe(visor.pintado));
  visor.pintado = paso;
  poner($("#visor-camino"), visor.camino.map((p, i) => h("li", {}, i < visor.camino.length - 1 ? h("button", { type: "button", onclick: () => subirA(i) }, p.titulo) : h("b", { "aria-current": "page", tabindex: "-1" }, p.titulo))));
  const hayDato = !paso.cargando && !paso.error && !paso.falta && paso.valor !== undefined && paso.valor !== null;
  /* La ruta real, para saber donde esta esto en la consola. Tu codigo de cuenta no se muestra. */
  const ruta = d && d.ruta ? d.ruta.replace(x.usuario ? x.usuario.uid : "\u0000", "tu cuenta").split("/").join(" / ") : "";
  poner($("#visor-datos"), d && !paso.cargando ? [h("span", { class: "ruta" }, ruta), d.cambiado ? h("span", { title: fechaHora(d.cambiado) }, "cambió " + haceCuanto(d.cambiado)) : null, d.bytes ? h("span", {}, "unos " + pesoDe(d.bytes)) : null] : null);
  poner($("#visor-acciones"), hayDato ? [
    h("button", { class: "boton", type: "button", "aria-pressed": String(visor.crudo), onclick: () => { visor.crudo = !visor.crudo; pintarVisor(); } }, icono("i-codigo"), "JSON"),
    h("button", { class: "boton", type: "button", onclick: () => copiarTexto(JSON.stringify(paso.valor, null, 2)) }, icono("i-copiar"), "Copiar")] : null,
    x.usuario && !paso.cargando ? h("button", { class: "boton", type: "button", "aria-label": "Leer de nuevo", onclick: () => elegirCajon(visor.cajon, true) }, icono("i-repetir")) : null);

  let dentro;
  if (paso.falta) dentro = h("div", { class: "hueco" }, h("p", {}, "Entra con Google para ver los datos de " + b.nombre + ". Es la misma sesión de la app: solo tu cuenta puede leerlos."), h("button", { class: "boton lleno", type: "button", onclick: ev => entrarEn(b.id, ev.currentTarget) }, icono("i-llave"), "Entrar con Google"));
  else if (paso.cargando) dentro = h("div", { class: "hueco" }, h("p", { role: "status" }, "Leyendo la base…"));
  else if (paso.error) dentro = h("div", { class: "hueco" }, h("p", { role: "alert" }, paso.error), h("button", { class: "boton", type: "button", onclick: () => elegirCajon(visor.cajon, true) }, icono("i-repetir"), "Probar de nuevo"));
  else if (visor.crudo) { const t = JSON.stringify(paso.valor, null, 2); dentro = h("pre", { tabindex: 0 }, t.length > 200000 ? t.slice(0, 200000) + "\n… (sigue: usa Copiar para tenerlo completo)" : t); }
  else dentro = [paso.foto && /^data:image\//.test(paso.foto) ? h("img", { class: "foto", src: paso.foto, alt: "Foto de " + paso.titulo }) : null, dibujarForma(formaDe(paso.valor), paso)];
  poner(cuerpo, dentro);
  /* En pantallas bajas lo que se desplaza es la ventana entera. */
  if (alPrincipio) { cuerpo.scrollTop = 0; cuerpo.scrollLeft = 0; cuerpo.closest(".dentro").scrollTop = 0; }
  ubicarTabla(cuerpo, verDe(paso));
}
/* Donde quedo la tabla: se anota justo antes de volver a dibujarla... */
function anotarLugar(raiz, ver) { const t = $(".tabla", raiz); if (t) { ver.x = t.scrollLeft; ver.y = t.scrollTop; } }
/* ...y se devuelve ahi. Solo surte efecto cuando ya esta en la pagina. */
function ubicarTabla(raiz, ver) { const t = $(".tabla", raiz), { x, y } = ver; if (t) { t.scrollLeft = x; t.scrollTop = y; } }
function dibujarForma(f, paso) {
  if (f.tipo === "vacio") return h("div", { class: "hueco" }, h("p", {}, "Aquí todavía no hay datos."));
  if (f.tipo === "dato") return h("div", { class: "hueco" }, h("p", { class: "suelto" }, textoDe(f.valor)));
  if (f.tipo === "ficha") return h("dl", { class: "ficha" }, f.pares.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, celda(v, k)))));
  return dibujarTabla(f, paso);
}
/* Al filtrar, ordenar o ver mas solo se cambia la tabla: el campo de filtro no se
   vuelve a crear, para no perder el teclado del celular. */
function dibujarTabla(f, paso) {
  const ver = verDe(paso), claves = f.clave ? [f.clave].concat(f.columnas) : f.columnas, dato = (fila, k) => f.clave && k === f.clave && !(k in fila.celdas) ? fila.clave : fila.celdas[k];
  const numeros = new Set(claves.filter(k => f.filas.some(x => typeof dato(x, k) === "number") && f.filas.every(x => { const v = dato(x, k); return !hayValor(v) || typeof v === "number"; })));
  const c = visor.camino.length === 1 ? paso.cajon : null, entra = x => c && (c.detalle || c.foto) || !esSuelto(x.valor);
  const conteo = h("p", { class: "nota", role: "status" }), zona = h("div", { class: "zona" });
  /* Al ordenar o filtrar se vuelve arriba, pero sin perder la columna que se estaba mirando. */
  const ordenar = k => { ver.orden = ver.orden && ver.orden.k === k ? { k, giro: -ver.orden.giro } : { k, giro: numeros.has(k) ? -1 : 1 }; repintar(true); const b = $$("th button", zona).find(y => y.dataset.k === k); if (b) b.focus({ preventScroll: true }); };
  /* De una lista sin nombres, el numero de fila. */
  const de = x => f.clave || nombreDe(x) !== x.clave ? nombreDe(x) : "Fila " + x.clave;
  /* Si se acaba de seleccionar texto con el raton, el clic no es para entrar. */
  const fila = x => h("tr", { class: entra(x) ? "entra" : null, onclick: entra(x) ? () => { if (!String(getSelection())) abrirFila(x); } : null }, claves.map((k, i) => {
    const t = celda(dato(x, k), de(x) + ", " + k), suelto = !(t instanceof Node);
    return h("td", { class: numeros.has(k) ? "n" : null, title: suelto && t.length > 28 ? t : null }, i === 0 && entra(x) ? h("button", { class: "fila-abrir", type: "button", onclick: ev => { ev.stopPropagation(); abrirFila(x); } }, suelto ? t : x.clave) : t);
  }));
  function repintar(arriba) {
    anotarLugar(zona, ver); if (arriba) ver.y = 0;
    const q = llano(ver.filtro); let filas = q ? f.filas.filter(x => llano(x.clave + " " + JSON.stringify(x.valor)).includes(q)) : f.filas.slice();
    /* Los vacios van al final en los dos sentidos. */
    if (ver.orden) filas.sort((a, b) => { const x = dato(a, ver.orden.k), y = dato(b, ver.orden.k); return comparar(x, y) * (hayValor(x) && hayValor(y) ? ver.orden.giro : 1); });
    const total = filas.length; filas = filas.slice(0, ver.cuantas);
    conteo.textContent = plural(total, "fila", "filas") + (q ? " de " + num(f.filas.length) : "");
    poner(zona, h("div", { class: "tabla", tabindex: 0, role: "region", "aria-label": "Tabla de " + paso.titulo }, h("table", {},
      h("thead", {}, h("tr", {}, claves.map(k => h("th", { scope: "col", class: numeros.has(k) ? "n" : null, "aria-sort": ver.orden && ver.orden.k === k ? ver.orden.giro > 0 ? "ascending" : "descending" : null }, h("button", { type: "button", "data-k": k, onclick: () => ordenar(k) }, k))))),
      h("tbody", {}, filas.map(fila)))),
      total > ver.cuantas ? h("button", { class: "boton mas", type: "button", onclick: verMas }, "Ver más filas")
        : c && visor.doc && visor.doc.siguiente ? h("button", { class: "boton mas", type: "button", onclick: ev => { const boton = ev.currentTarget; boton.disabled = true; cargarMas().catch(e => { boton.disabled = false; avisar(explicarError(e.codigo)); }); } }, "Cargar más de la base") : null);
    ubicarTabla(zona, ver);
  }
  /* Se sigue donde se estaba, con el foco en la primera fila nueva. */
  function verMas() { const antes = ver.cuantas; ver.cuantas += 200; repintar(); const nueva = $$("tbody tr", zona)[antes]; (nueva && $("button", nueva) || $(".tabla", zona)).focus({ preventScroll: true }); }
  repintar();
  return [h("div", { class: "barra-tabla" }, conteo, f.filas.length > 8 ? h("input", { type: "search", value: ver.filtro, placeholder: "Filtrar", "aria-label": "Filtrar filas", autocomplete: "off", oninput: ev => { ver.filtro = ev.target.value; ver.cuantas = 60; repintar(true); } }) : null), zona];
}
