# panel

"Mis nubes": una página personal con los accesos a todas mis páginas, bases de datos y consolas. https://chutamipc.github.io/panel/

Sin frameworks ni build: se publica tal cual con GitHub Pages desde `main`. Se puede instalar como app (PWA) y abre sin internet.

El cielo es el estado: despejado si todo responde y tus datos se pueden leer, nublado si algo pide atención, tormenta si algo está caído o una base quedó abierta. La hora es la de Cuenca.

## Archivos

| Archivo | Qué tiene |
|---|---|
| `js/accesos.js` | Los accesos: páginas, bases, consolas y repos. **Es lo que más se cambia** |
| `index.html` | Estructura, íconos y ventanas |
| `css/panel.css` | Diseño para celular, tablet y PC |
| `js/momentos.js` | Colores del cielo y del vidrio a cada hora |
| `js/cielo.js`, `js/ciudad.js` | El cielo, el vidrio (WebGL 2) y la silueta de la ciudad |
| `js/estado.js` | Revisa todo y lo convierte en el parte del tiempo |
| `js/github.js`, `js/nube.js` | Lectura de GitHub (API pública) y de Firebase |
| `js/tablero.js`, `js/visor.js`, `js/ventanas.js` | Las piezas, el visor de datos, la vista previa y el buscador |
| `js/trabajador-rutina.js` | Calcula qué toca hoy con el código de Rutina |
| `js/util.js`, `js/inicio.js` | Utilidades y arranque |
| `sw.js`, `manifest.webmanifest`, `img/` | App instalable y uso sin internet |
| `fonts/` | Anek Latin (licencia OFL) |
| `pruebas/` | Pruebas automáticas con datos inventados. La página no las usa |

## Seguridad

- **El código es público.** Aquí solo va lo que ya es público. Los accesos privados (clientes, equipos de la red) se agregan desde la página con "Agregar acceso" y quedan solo en ese equipo.
- Las bases son de **solo lectura**: no hay ninguna función que escriba, `pedirBase` rechaza todo lo que no sea una consulta y las pruebas lo vigilan.
- Al cerrar sesión desde el panel se borra de ese equipo lo mismo que borra cada app, y lo leído nunca queda en el disco del navegador.
- Se usa la sesión que ya está abierta en Rutina y en Diamante+ (mismo dominio, misma clave y mismo nombre de app) y la API REST de Firestore, que respeta las reglas de cada base.
- "Cerradas con llave" se comprueba de verdad: el panel intenta leer sin sesión una ruta por cada tipo de dato (`candado` en `accesos.js`) y espera un rechazo. No prueba si otra cuenta de Google podría entrar: eso se mira en las reglas.

## Depende de

- `status.cloud.google.com` para saber si Firestore tiene una caída (en la página de estado de Firebase no sale) y `githubstatus.com` para GitHub.
- `/rutina/js/plan.js` y `/rutina/js/datos.js` para "Hoy toca". Si en Rutina cambian `sugerir` o `faseDe`, revisar `js/trabajador-rutina.js`.
- `/diamante-plus/img/` para el escudo del rango y el agente de la última partida. Si una imagen no existe, no se muestra.

## Publicar un cambio

1. Subir la versión en dos sitios: `VERSION` en `sw.js` y `?v=` en `index.html`.
2. Correr las pruebas: `node pruebas/panel.js` (necesita Playwright y una copia de Rutina en `../rutina`).
3. Si cambian los colores de `js/momentos.js`, rehacer los cielos de respaldo con `node pruebas/cielos.js`. Se usan en equipos sin tarjeta gráfica (escritorio remoto, máquinas virtuales).

Para probar: `?hora=18.2`, `?estado=bien|aviso|caido|neblina`, `?fecha=2026-12-22` y `?webgl=1` (pinta el cielo aunque el equipo sea lento).
