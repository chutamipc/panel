"use strict";
/* ==========================================================================
   ACCESOS - CAMBIAR AQUI
   Todo lo que se puede abrir desde el panel. El codigo es publico: aqui solo va
   lo que ya es publico. Los accesos privados (clientes, equipos de tu red) se
   agregan desde la misma pagina, con "Agregar acceso", y quedan solo en ese
   equipo. Nunca pongas aqui claves, nombres de clientes ni direcciones internas.
   url: direccion. busca: otras palabras con las que se encuentra en el buscador.
   ========================================================================== */
const FIREBASE = "https://console.firebase.google.com/project/", GH = "https://github.com/chutamipc/";

const ACCESOS = {
  usuario: "chutamipc",

  apps: [
    { id: "rutina", nombre: "Mi rutina", que: "Entrenamiento, dieta y progreso", url: "/rutina/", repo: "rutina", base: "rutina", busca: "entrenamiento dieta progreso gimnasio gym pesas" },
    { id: "diamante", nombre: "Diamante+", que: "Tus partidas de Valorant, analizadas", url: "/diamante-plus/", repo: "diamante-plus", base: "diamante", busca: "valorant partidas rango coach raspberry" },
    { id: "chuta", nombre: "Chuta, Mi PC!", que: "La página de tu negocio", url: "/", repo: "chutamipc.github.io", busca: "negocio soporte tecnico pagina clientes",
      atajos: [
        { nombre: "WhatsApp", icono: "m-whatsapp", url: "https://web.whatsapp.com/", celular: "https://wa.me/593962529610", busca: "mensajes clientes" },
        { nombre: "Instagram", icono: "m-instagram", url: "https://www.instagram.com/chutamipc.ec/", busca: "redes" },
        { nombre: "TikTok", icono: "m-tiktok", url: "https://www.tiktok.com/@chutamipc.ec", busca: "redes videos" },
        { nombre: "Correo", icono: "i-correo", url: "https://mail.google.com/mail/?authuser=chutamipc.ec@gmail.com", busca: "gmail email" }
      ] }
  ],

  /* Repos que no son una app pero tambien quieres a mano. Los nuevos que tengan
     pagina aparecen solos. */
  repos: ["panel"],

  /* La configuracion web de Firebase es publica por diseño (va en el codigo de cada
     app). Lo que protege los datos son las reglas de cada base.
     app: nombre con el que la pagina original abre la sesion; asi se comparte.
     candado: rutas que se prueban sin sesion para confirmar que la base sigue cerrada,
     una por cada tipo de dato (las reglas se escriben por ruta).
     cajones: lo que muestra el visor. ruta con {uid} = tu cuenta. campo = parte del
     documento. campos = solo se piden esos (las fotos pesan mucho). */
  bases: [
    { id: "rutina", nombre: "Mi rutina", proyecto: "rutina-9572d", app: null, candado: ["usuarios", "usuarios/prueba/datos/principal", "usuarios/prueba/registros", "usuarios/prueba/fotos"],
      config: { apiKey: "AIzaSyAkWGXnn5rVfgLlDEd1EL9IhSHar93OHfw", authDomain: "rutina-9572d.firebaseapp.com", projectId: "rutina-9572d", appId: "1:38953618508:web:0f00dc48c18fab278538e9" },
      cajones: [
        { id: "sesiones", nombre: "Sesiones", ruta: "usuarios/{uid}/registros", coleccion: true, orden: "fecha desc" },
        { id: "peso", nombre: "Peso", ruta: "usuarios/{uid}/datos/principal", campo: "pesos" },
        { id: "dias", nombre: "Día a día", ruta: "usuarios/{uid}/datos/principal", campo: "diario" },
        { id: "medidas", nombre: "Medidas", ruta: "usuarios/{uid}/datos/principal", campo: "medidas" },
        { id: "cintura", nombre: "Cintura", ruta: "usuarios/{uid}/datos/principal", campo: "cinturas" },
        { id: "metas", nombre: "Metas", ruta: "usuarios/{uid}/datos/principal", campo: "metas" },
        { id: "fotos", nombre: "Fotos", ruta: "usuarios/{uid}/fotos", coleccion: true, orden: "fecha desc", campos: ["fecha", "tipo"], foto: "img" }
      ] },
    { id: "diamante", nombre: "Diamante+", proyecto: "diamante-plus", app: "diamante", candado: ["diamante", "diamante/meta", "diamante/partidas"],
      config: { apiKey: "AIzaSyDE_RjOpcGaqMJ439e1OdQ9qisNfSVfKso", authDomain: "diamante-plus.firebaseapp.com", projectId: "diamante-plus", appId: "1:183737136709:web:979dd2d7d356374e2e152c" },
      cajones: [
        { id: "partidas", nombre: "Partidas", ruta: "diamante/partidas", campo: "lista", detalle: "diamante/partida_{id}" },
        { id: "rango", nombre: "Rango y resumen", ruta: "diamante/meta" },
        { id: "plan", nombre: "Plan", ruta: "diamante/plan" },
        { id: "coach", nombre: "Coach", ruta: "diamante/coach" },
        { id: "stats", nombre: "Estadísticas", ruta: "diamante/stats" },
        { id: "duelos", nombre: "Duelos", ruta: "diamante/duelos" },
        { id: "clips", nombre: "Clips", ruta: "diamante/clips" },
        { id: "raspberry", nombre: "Raspberry", ruta: "diamante/latido" }
      ] }
  ],

  /* Pantallas de cada proyecto en la consola de Firebase. */
  firebase: [
    { nombre: "Datos", icono: "i-base", ruta: "/firestore/data", busca: "base de datos firestore bd" },
    { nombre: "Usuarios", icono: "i-usuarios", ruta: "/authentication/users", busca: "cuentas correos sesion" },
    { nombre: "Reglas", icono: "i-reglas", ruta: "/firestore/rules", busca: "seguridad permisos" },
    { nombre: "Uso", icono: "i-uso", ruta: "/firestore/usage", busca: "consumo limites cuota" },
    { nombre: "Ajustes", icono: "i-ajustes", ruta: "/settings/general", busca: "configuracion claves" }
  ],
  /* Pantallas de cada repositorio en GitHub. */
  github: [
    { nombre: "Código", icono: "i-codigo", ruta: "", busca: "repositorio archivos" },
    { nombre: "Cambios", icono: "i-cambios", ruta: "/commits", busca: "commits historial" },
    { nombre: "Publicación", icono: "i-publicar", ruta: "/deployments", busca: "deploy pages" },
    { nombre: "Ajustes", icono: "i-ajustes", ruta: "/settings/pages", busca: "configuracion dominio pages" }
  ],
  otros: [
    { nombre: "Drive", que: "Los clips de tus partidas", icono: "m-drive", url: "https://drive.google.com/drive/search?q=Diamante%2B", busca: "google videos clips carpeta" },
    { nombre: "AI Studio", que: "Claves de Gemini", icono: "m-gemini", url: "https://aistudio.google.com/api-keys", busca: "google llaves inteligencia artificial" },
    { nombre: "HenrikDev", que: "Datos de Valorant", icono: "i-mira", url: "https://api.henrikdev.xyz/dashboard/", busca: "api clave valorant" },
    { nombre: "Claude Code", que: "Donde se arma todo esto", icono: "m-claude", url: "https://claude.ai/code", busca: "inteligencia artificial programar" }
  ]
};
