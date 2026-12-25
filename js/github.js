"use strict";
/* GitHub: repositorios, ultimos cambios y estado de la publicacion. Usa la API
   publica, sin clave (la pagina es publica: aqui no puede ir ninguna). Por eso
   hay un limite de 60 consultas por hora y por conexion, y se guarda una copia
   de 15 minutos. Si GitHub no responde o se acaba el limite, se usa la copia
   anterior y se dice de cuando es. */
const GITHUB = { api: "https://api.github.com", clave: "panel-github", minutos: 15, cambios: 4 };

async function pedirGithub(ruta) {
  const r = await fetch(GITHUB.api + ruta, { headers: { Accept: "application/vnd.github+json" }, referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw Object.assign(new Error("GitHub respondió " + r.status), { codigo: r.status, limite: r.headers.get("x-ratelimit-remaining") === "0" });
  return r.json();
}

/* Los repos publicos de la cuenta, del mas reciente al mas antiguo. Si creas uno nuevo, aparece solo. */
function limpiarRepo(r) {
  return { nombre: r.name, url: r.html_url, que: r.description || "", subido: r.pushed_at, lenguaje: r.language || "", pagina: r.has_pages === true, rama: r.default_branch, copia: r.fork === true, archivado: r.archived === true };
}
function limpiarCambio(c) {
  const linea = String(c.commit && c.commit.message || "").split("\n")[0];
  return { id: c.sha, corto: c.sha.slice(0, 7), url: c.html_url, texto: linea.replace(/ \(#\d+\)$/, ""), cuando: c.commit && c.commit.committer && c.commit.committer.date };
}
/* "publicada", "publicando", "fallo" o null si no se sabe. */
function limpiarPublicacion(lista) {
  const x = (lista.workflow_runs || []).find(r => /pages-build-deployment/.test(r.path || "") || /^pages build/i.test(r.name || ""));
  if (!x) return null;
  const estado = x.status !== "completed" ? "publicando" : x.conclusion === "success" ? "publicada" : x.conclusion === "cancelled" || x.conclusion === "skipped" ? null : "fallo";
  return estado && { estado, cuando: x.updated_at, url: x.html_url };
}

async function leerRepo(usuario, repo) {
  const base = "/repos/" + usuario + "/" + repo.nombre;
  const [cambios, corridas] = await Promise.allSettled([pedirGithub(base + "/commits?per_page=" + GITHUB.cambios), pedirGithub(base + "/actions/runs?per_page=5&event=dynamic")]);
  return Object.assign(repo, {
    cambios: cambios.status === "fulfilled" ? cambios.value.map(limpiarCambio) : null,
    publicacion: corridas.status === "fulfilled" ? limpiarPublicacion(corridas.value) : null
  });
}

/* Devuelve { repos, cuando, copia }: copia = true si son datos guardados porque ahora no se pudo leer. */
async function leerGithub(usuario, seguidos, forzar) {
  const ahora = Date.now(), leido = leerCopia(GITHUB.clave);
  const guardado = leido && Array.isArray(leido.repos) && leido.repos.every(r => r && typeof r.nombre === "string") && leido.cuando <= ahora ? leido : null;
  if (!forzar && guardado && ahora - guardado.cuando < GITHUB.minutos * 60000) return Object.assign(guardado, { copia: false });
  try {
    const repos = (await pedirGithub("/users/" + usuario + "/repos?per_page=100&sort=pushed")).map(limpiarRepo).filter(r => !r.copia && !r.archivado);
    /* Solo se pide el detalle de los que interesan y de los que tienen pagina: cada repo gasta 2 consultas. */
    const detalle = repos.filter(r => seguidos.includes(r.nombre) || r.pagina).slice(0, 7);
    await Promise.all(detalle.map(r => leerRepo(usuario, r)));
    if (detalle.length && detalle.every(r => !r.cambios)) throw Object.assign(new Error("GitHub no entregó los cambios"), { limite: true });
    for (const r of detalle) { const v = guardado && guardado.repos.find(x => x.nombre === r.nombre); if (v) { r.cambios = r.cambios || v.cambios; r.publicacion = r.publicacion || v.publicacion; } }
    const nuevo = { repos, cuando: ahora };
    guardarCopia(GITHUB.clave, nuevo);
    return Object.assign({ copia: false }, nuevo);
  } catch (e) {
    if (guardado) return Object.assign(guardado, { copia: true, motivo: e.limite ? "limite" : "sin-respuesta" });
    throw e;
  }
}
