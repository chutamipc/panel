"use strict";
/* El tablero. Las piezas de vidrio se arman una sola vez; despues solo se cambia
   lo de adentro (pintar...), asi el vidrio no se vuelve a crear. */
const lector = texto => h("span", { class: "lector" }, texto);
const fuera = url => ({ href: url, target: "_blank", rel: "noopener" });
const cabecera = (titulo, marca, extra) => h("header", { class: "titulo" }, h("h2", {}, marca ? icono(marca, "marca") : null, titulo), extra);
const pieza = (tipo, id, clase, ...hijos) => h("article", { class: "pieza " + tipo + " " + clase, id, "data-vidrio": tipo }, hijos);

/* ---------- Armado ---------- */

function armarApp(a) {
  const accion = (ico, texto, de, attrs) => h(attrs.href ? "a" : "button", Object.assign({ class: "accion", type: attrs.href ? null : "button" }, attrs), icono(ico), h("span", {}, texto, lector(" " + de + " " + a.nombre)));
  const objeto = a.id === "rutina" ? h("canvas", { class: "objeto disco", "data-funde": ".3,.85", width: 560, height: 560, "aria-hidden": "true", hidden: true })
    : a.id === "diamante" ? h("img", { class: "objeto agente", "data-funde": ".22,.62", width: 339, height: 640, alt: "", hidden: true })
    : h("img", { class: "objeto mascota", "data-funde": ".45,.95", src: "img/chuta.webp", width: 890, height: 668, alt: "" });
  return pieza("bloque", "app-" + a.id, "app app-" + a.id, objeto, h("div", { class: "dentro" }, h("h2", {}, a.nombre), h("div", { class: "cuerpo", id: "vivo-" + a.id }),
    h("div", { class: "acciones" }, h("a", { class: "abrir", href: a.url }, "Abrir", lector(" " + a.nombre)),
      accion("i-ojo", "Cómo se ve", "", { onclick: () => abrirVista(a.id) }),
      a.base ? accion("i-base", "Datos", "de", { onclick: () => abrirVisor(a.base) }) : null,
      accion("i-codigo", "Código", "de", fuera(GH + a.repo)))));
}
const tecla = (x, url, de) => h("li", {}, h("a", Object.assign({ class: "tecla" }, fuera(url)), icono(x.icono), h("span", {}, x.nombre, lector(" de " + de))));
const filaTeclas = (titulo, lista, raiz) => h("section", { class: "fila" }, h("h3", {}, titulo), h("ul", { class: "teclas t" + lista.length }, lista.map(x => tecla(x, raiz + x.ruta, titulo))));

function armarTablero() {
  const cont = $("#tablero");
  cont.append(...ACCESOS.apps.map(armarApp),
    pieza("placa", "bases", "bases", h("div", { class: "dentro" }, cabecera("Bases de datos", null, h("p", { class: "llave", id: "llave" })),
      h("div", { class: "puertas" }, ACCESOS.bases.map(b => h("section", { class: "puerta", id: "puerta-" + b.id, "aria-label": b.nombre }))))),
    pieza("placa", "firebase", "consola", h("div", { class: "dentro" }, cabecera("Firebase", "m-firebase", h("p", { class: "llave", id: "salud-firebase" })), ACCESOS.bases.map(b => filaTeclas(b.nombre, ACCESOS.firebase, FIREBASE + b.proyecto)))),
    pieza("placa", "otros", "otros", h("div", { class: "dentro" }, cabecera("Google y otros"),
      h("ul", { class: "lista" }, ACCESOS.otros.map(x => h("li", {}, h("a", Object.assign({ class: "renglon" }, fuera(x.url)), icono(x.icono), h("span", {}, h("b", {}, x.nombre), h("small", {}, x.que)))))),
      h("ul", { class: "lista", id: "propios", "aria-label": "Tus accesos" }),
      h("button", { class: "boton agrega", type: "button", onclick: () => abrirAgregar() }, icono("i-mas"), "Agregar acceso"))),
    pieza("placa", "cambios", "cambios", h("div", { class: "dentro" }, cabecera("Últimos cambios"), h("div", { id: "lista-cambios" }))),
    pieza("placa", "github", "consola github", h("div", { class: "dentro" }, cabecera("GitHub", "m-github", h("p", { class: "llave", id: "salud-github" })), h("div", { id: "repos" }))));
  pintarRutina(); pintarDiamante(); pintarChuta(); pintarBases(); pintarGithub(); pintarPropios(); pintarServicios();
  /* En PC la columna del texto queda fija. Si con un aviso largo no cabe en la pantalla, el CSS usa su alto para dejar correr lo que falta. */
  const m = $(".mirador"); new ResizeObserver(() => m.style.setProperty("--alto", m.offsetHeight + "px")).observe(m);
}

/* ---------- Mi rutina ---------- */

/* Mientras no hay datos de la app: que es, y como verlos. */
function sinDatos(id, que, tuyo) {
  const x = sesionDe(id), d = estado.bases[id], falta = id === "rutina" && estado.sinCalculo;
  const texto = falta ? "No se pudo calcular qué toca hoy. Ábrela para verlo." : x.estado === "cargando" ? "Buscando tu sesión…" : x.estado !== "dentro" ? "Entra para ver aquí " + tuyo + "."
    : d && d.error ? explicarError(d.error) : d ? "Todavía no hay datos." : "Leyendo " + tuyo + "…";
  return [h("p", { class: "vivo" }, que), h("p", { class: "nota" }, texto),
    x.estado === "fuera" ? h("button", { class: "boton", type: "button", onclick: ev => entrarEn(id, ev.currentTarget) }, icono("i-llave"), "Entrar con Google", lector(" en " + baseDe(id).nombre)) : null];
}
const COLOR_DISCO = { pierna: "#e5484d", torso: "#3e7bfa", brazos: "#b88a12", neutro: "#76808d" };
function pintarRutina() {
  const r = estado.rutina, caja = $("#vivo-rutina"), disco = $(".disco");
  if (!r || !r.hay) {
    poner(caja, sinDatos("rutina", "Entrenamiento, dieta y progreso", "tu semana"));
    disco.hidden = true; return;
  }
  const t = r.hoy, titulo = t.estado === "hecha" ? t.nombre + ", hecha hoy" : t.estado === "descanso" ? "Hoy descansas" : t.estado === "completa" ? "Semana completa" : t.estado === "a-medias" ? t.nombre + ", a medias" : "Hoy toca " + t.nombre;
  /* Con sesion lo normal es que venga de la nube; si no se pudo leer, se dice de donde sale. */
  const sinNube = !estado.enLinea || estado.sinCalculo || (estado.bases.rutina || {}).error, deAqui = r.local && sinNube && sesionDe("rutina").usuario ? ", según este equipo" : "";
  const como = { hecha: "hecha", hoy: "toca hoy", salta: "se salta esta semana", pendiente: "pendiente" };
  poner(caja, h("p", { class: "vivo" }, titulo),
    h("p", { class: "nota" }, t.estado === "a-medias" ? plural(t.anotadas, "serie anotada", "series anotadas") + " sin guardar" : r.hechas + " de " + r.semana.length + " sesiones esta semana" + deAqui),
    h("ol", { class: "barra", "aria-label": "Sesiones de la semana" }, r.semana.map(x => h("li", { class: x.tipo + " " + x.estado }, h("i", { "aria-hidden": "true" }), h("span", {}, x.corto, lector(", " + como[x.estado]))))),
    h("p", { class: "nota fase" }, r.fase.nombre + (r.fase.quedan ? r.fase.quedan === 1 ? ", último día" : ", quedan " + r.fase.quedan + " días" : "")));
  const corta = (r.semana.find(x => x.estado === "hoy") || r.sesiones.find(x => x.nombre === t.nombre) || {}).corto;
  dibujarDisco(disco, t.estado === "descanso" ? "Descanso" : t.estado === "completa" ? "Completa" : corta || "Mi rutina", t.estado === "hecha" ? "Hecha" : t.series ? t.series + " series" : r.hechas + " de " + r.semana.length, COLOR_DISCO[t.tipo] || COLOR_DISCO.neutro);
  disco.hidden = false; Cielo.renovar(disco);
}
/* El disco de la sesion de hoy, con la luz del cielo de ese momento. */
function dibujarDisco(cv, arriba, abajo, color) {
  const c = cv.getContext("2d"), N = cv.width, R = N / 2 - 6, e = getComputedStyle(document.documentElement), lx = +e.getPropertyValue("--lx") || -.2, ly = +e.getPropertyValue("--ly") || -.98;
  const base = Momentos.lin(color), tono = t => Momentos.css(Momentos.mezclaLin(base, t > 0 ? [1, 1, 1] : [.004, .008, .03], Math.abs(t)));
  const aro = (r, relleno) => { c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = relleno; c.fill(); };
  const luz = (r, a, b) => { const g = c.createLinearGradient(lx * r, ly * r, -lx * r, -ly * r); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, N, N); c.translate(N / 2, N / 2);
  aro(R, luz(R, tono(.3), tono(-.32))); aro(R * .965, luz(R, tono(.02), tono(-.14))); aro(R * .9, luz(R, tono(-.22), tono(.1))); aro(R * .885, luz(R, tono(.03), tono(-.06)));
  aro(R * .54, luz(R * .5, tono(-.26), tono(.2))); aro(R * .52, luz(R * .5, tono(-.04), tono(-.12)));
  aro(R * .43, luz(R * .4, "#f3f6fa", "#6d7889")); aro(R * .405, luz(R * .4, "#aab4c2", "#dfe5ec")); aro(R * .3, luz(R * .3, "#59637a", "#c3cbd6")); aro(R * .285, luz(R * .3, "#262d3a", "#3b4354")); aro(R * .13, "#0d1119");
  c.fillStyle = "#f7f9ff"; c.textAlign = "center"; c.textBaseline = "alphabetic";
  const arco = (texto, r, centro, inverso) => {
    let cuerpo = R * .2; const poner = () => { c.font = "600 " + cuerpo + "px \"Anek Latin\", system-ui, sans-serif"; if ("fontStretch" in c) c.fontStretch = "expanded"; }; poner();
    while (c.measureText(texto).width / r > 2.5 && cuerpo > 12) { cuerpo -= 2; poner(); }
    const giro = inverso ? -1 : 1, anchos = [...texto].map(k => c.measureText(k).width / r); let a = centro - giro * anchos.reduce((x, y) => x + y, 0) / 2;
    [...texto].forEach((k, i) => { a += giro * anchos[i] / 2; c.save(); c.rotate(a); c.translate(0, inverso ? r : -r); c.fillText(k, 0, 0); c.restore(); a += giro * anchos[i] / 2; });
  };
  arco(arriba, R * .645, 0); arco(abajo, R * .785, 0, true);
}

/* ---------- Diamante+ ---------- */

const IMAGENES_DIAMANTE = "/diamante-plus/img/";
function pintarDiamante() {
  const d = estado.diamante, caja = $("#vivo-diamante"), img = $(".agente");
  if (!d) {
    poner(caja, sinDatos("diamante", "Tus partidas de Valorant, analizadas", "tu rango"));
    img.hidden = true; return;
  }
  const r = d.rango, u = d.ultima, escudo = r ? h("img", { src: IMAGENES_DIAMANTE + "rangos/" + r.imagen + ".webp", width: 128, height: 128, alt: "" }) : null;
  if (escudo) escudo.onerror = () => escudo.remove();
  poner(caja,
    r ? [h("div", { class: "rango" }, escudo, h("p", { class: "vivo" }, r.nombre, h("small", {}, num(r.rr) + " RR"))),
      r.siguiente ? [h("div", { class: "frasco", role: "img", "aria-label": r.rr + " de 100 puntos para subir de rango" }, h("i", { style: "--v:" + Math.max(3, Math.min(100, r.rr)) + "%" })), h("p", { class: "nota falta" }, r.faltan === 1 ? "Falta 1 para " : "Faltan " + r.faltan + " para ", r.siguiente)] : null]
      : h("p", { class: "vivo" }, plural(d.partidas || 0, "partida guardada", "partidas guardadas")),
    u ? h("p", { class: "nota ultima" }, u.resultado + (u.marcador ? " " + u.marcador : "") + (u.mapa ? " en " + u.mapa : "") + (u.agente ? " con " + u.agente : "") + (hayValor(u.rr) ? ", " + signo(u.rr) + " RR" : "")) : null);
  /* Asoma el agente de tu ultima partida. Si la imagen no existe, no pasa nada. */
  const ruta = u && u.imagen ? IMAGENES_DIAMANTE + "retratos/" + u.imagen + ".webp" : null;
  if (!ruta) { img.hidden = true; return; }
  if (img.getAttribute("src") === ruta) return;
  img.onload = () => { img.hidden = false; Cielo.renovar(img); }; img.onerror = () => { img.hidden = true; img.removeAttribute("src"); };      /* sin src: en la proxima vuelta se vuelve a pedir */
  img.src = ruta;
}

/* ---------- Chuta, Mi PC! ---------- */

function pintarChuta() {
  const a = ACCESOS.apps.find(x => x.atajos), celular = matchMedia("(pointer: coarse)").matches;
  poner($("#vivo-" + a.id), h("p", { class: "nota negocio" }, a.que), h("ul", { class: "atajos" }, a.atajos.map(x => h("li", {}, h("a", fuera(celular && x.celular || x.url), icono(x.icono), h("span", {}, x.nombre))))));
}

/* ---------- Bases de datos ---------- */

function pintarBases() {
  const c = ACCESOS.bases.map(b => estado.candados[b.id]), abierta = c.includes("abierta"), mudas = c.filter(x => x === "sin-respuesta").length;
  poner($("#llave"), c.some(x => !x) ? estado.enLinea ? "Probando el candado…" : "Sin comprobar" : [icono(abierta || mudas ? "i-alto" : "i-candado"), abierta ? "Hay una abierta" : mudas ? mudas < c.length ? "Una no responde" : "Sin respuesta" : "Cerradas con llave"]);
  $("#llave").classList.toggle("mal", abierta);
  for (const b of ACCESOS.bases) {
    const x = sesionDe(b.id), d = estado.bases[b.id], caja = $("#puerta-" + b.id), dentro = x.estado === "dentro";
    const nota = x.estado === "cargando" ? "Buscando tu sesión…" : x.estado === "sin-red" ? "Sin conexión con Google" : !dentro ? "Sin sesión en este equipo" : d && d.error ? explicarError(d.error) : d && d.cambiado ? "Cambió " + haceCuanto(d.cambiado) : d ? "Todavía sin datos" : "Leyendo…";
    const cajones = dentro && d && d.cajones ? d.cajones : [];
    /* Si solo cambio el "hace cuanto", los botones no se tocan: puede haber una ventana abierta que devuelva el foco a uno. */
    const firma = JSON.stringify([x.estado, !!(d && d.error), cajones]);
    if (caja.dataset.firma === firma) { $(".nota", caja).textContent = nota; continue; }
    caja.dataset.firma = firma;
    /* Se conserva el foco si el boton tocado sigue existiendo despues de repintar. */
    const foco = caja.contains(document.activeElement) ? document.activeElement.dataset.que : null;
    poner(caja, h("h3", {}, b.nombre), h("p", { class: "nota" }, nota),
      cajones.length ? h("ul", { class: "cajones n" + cajones.length }, cajones.map(([id, n, uno, varios]) => h("li", {}, h("button", { type: "button", "data-que": id, onclick: () => abrirVisor(b.id, id) }, h("b", {}, num(n)), " " + (n === 1 ? uno : varios))))) : null,
      dentro ? h("button", { class: "boton medio", type: "button", "data-que": "ver", onclick: () => abrirVisor(b.id) }, icono("i-tabla"), "Ver los datos", lector(" de " + b.nombre))
        : h("button", { class: "boton medio", type: "button", "data-que": "entrar", disabled: x.estado === "cargando", onclick: ev => entrarEn(b.id, ev.currentTarget) }, icono("i-llave"), "Entrar con Google", lector(" en " + b.nombre)),
      h("a", Object.assign({ class: "boton", "data-que": "firebase" }, fuera(FIREBASE + b.proyecto + "/firestore/data")), icono("m-firebase"), "Abrir en Firebase", lector(", " + b.nombre)));
    if (foco) { const el = $("[data-que=\"" + foco + "\"]", caja) || $("button", caja); if (el) el.focus({ preventScroll: true }); }
  }
}
async function entrarEn(id, boton) {
  boton.disabled = true;
  const problema = await entrar(id);
  boton.disabled = false;
  if (problema) avisar(problema);
}

/* ---------- GitHub ---------- */

function pintarGithub() {
  const g = estado.github, seguidos = reposFijos(), nuevos = (g && g.repos || []).map(r => r.nombre).filter(n => !seguidos.includes(n));
  poner($("#repos"), seguidos.concat(nuevos).map(n => filaTeclas(n, ACCESOS.github, GH + n)));
  /* Por la fecha del cambio que se muestra: GitHub ordena por la ultima subida a cualquier rama. */
  const fecha = r => Date.parse(r.cambios[0].cuando) || 0, lista = (g && g.repos || []).filter(r => r.cambios && r.cambios.length).sort((a, b) => fecha(b) - fecha(a)).slice(0, 4);
  const pub = { publicando: "publicándose", fallo: "falló al publicarse" };
  poner($("#lista-cambios"), !g ? h("p", { class: "nota" }, estado.enLinea ? "Preguntando a GitHub…" : "Sin conexión.")
    : g.error ? h("p", { class: "nota" }, "GitHub no contestó. Los enlaces de abajo siguen funcionando.")
    : !lista.length ? h("p", { class: "nota" }, "GitHub no entregó los cambios. Se vuelve a intentar solo.")
    : [h("ul", { class: "lista" }, lista.map(r => { const c = r.cambios[0], p = r.publicacion && pub[r.publicacion.estado]; return h("li", {}, h("a", Object.assign({ class: "cambio" }, fuera(GH + r.nombre + "/commits")), h("span", { class: "quien" }, h("b", {}, r.nombre), h("time", { datetime: c.cuando, title: fechaHora(c.cuando) }, haceCuanto(c.cuando))), h("span", {}, c.texto, p ? h("em", { class: r.publicacion.estado }, " (" + p + ")") : null))); })),
      g.copia ? h("p", { class: "nota copia" }, "Leído " + haceCuanto(g.cuando, Date.now()) + (estado.enLinea ? ": GitHub no contestó ahora." : ".")) : null]);
}
function pintarServicios() {
  for (const [donde, id] of [["firebase", "google"], ["github", "github"]]) { const x = avisoDe(estado, id); poner($("#salud-" + donde), x ? [icono(x.ok ? "i-bien" : "i-alto"), x.ok ? "Sin avisos" : "Aviso en " + x.que] : null); }
}

/* ---------- Tus accesos: solo en este equipo ---------- */

const CLAVE_PROPIOS = "panel-accesos";
/* Lo guardado puede venir de otra version o estar danado: solo pasa lo que el formulario aceptaria. */
const leerPropios = () => { const l = leerCopia(CLAVE_PROPIOS); return (Array.isArray(l) ? l : []).filter(x => x && typeof x.nombre === "string" && x.nombre.trim() && limpiarUrl(x.url)).map(x => ({ nombre: x.nombre.trim(), url: limpiarUrl(x.url) })); };
function pintarPropios() {
  poner($("#propios"), leerPropios().map(x => h("li", { class: "propio" }, h("a", Object.assign({ class: "renglon" }, fuera(x.url)), h("span", { class: "inicial", "aria-hidden": "true" }, x.nombre.trim()[0].toUpperCase()), h("span", {}, h("b", {}, x.nombre), h("small", {}, new URL(x.url).host))),
    h("button", { class: "quitar", type: "button", "aria-label": "Editar o quitar " + x.nombre, onclick: () => abrirAgregar(x) }, icono("i-ajustes")))));
}

/* ---------- La cabecera: el parte del tiempo ---------- */

function pintarParte(p) {
  $("#estado").textContent = p.titulo; document.title = p.clima === "caido" ? p.titulo : "Mis nubes";
  $("#detalle").hidden = !p.detalle; $("#detalle").textContent = p.detalle || "";
  poner($("#revisiones"), p.revisa.map(x => h("li", { class: x.mal ? "mal" : null }, icono(x.icono), h("span", { class: "largo" }, x.largo), h("span", { class: "corto", "aria-hidden": "true" }, x.corto))));
  $("#remedios").hidden = !p.remedios.length;
  poner($("#remedios"), p.remedios.map(x => x.url ? h("a", Object.assign({ class: "boton" }, fuera(x.url)), icono(x.icono), x.texto) : h("button", { class: "boton", type: "button", onclick: ev => { ev.currentTarget.disabled = true; actualizar(true); } }, icono(x.icono), x.texto)));
  /* Llueve solo sobre la pieza que fallo. */
  for (const a of ACCESOS.apps) {
    const el = $("#app-" + a.id), va = p.pieza === a.id && p.clima !== "bien" ? p.clima : undefined;
    if (el.dataset.clima !== va) { if (va) el.dataset.clima = va; else delete el.dataset.clima; Cielo.pedir(); }
  }
}
