# Madrid Abierto

Videojuego web 3D de mundo abierto ambientado en Madrid. El motor **Next** es independiente del motor antiguo (**Legacy**).

## Documentación

- [Plan maestro](docs/PLAN-MAESTRO.md)
- [Estado del proyecto](docs/ESTADO.md)
- [Fuentes de datos](docs/FUENTES-DATOS.md)
- [Geodesia y terreno](docs/GEODESIA-TERRENO.md)
- [Huellas y colisionadores de edificios](docs/BUILDING-COLLIDERS.md)
- [Matriz de pruebas](docs/MATRIZ-PRUEBAS.md)
- [Historial de versiones](docs/VERSIONES.md)
- [Resumen de Next v0.9](docs/RELEASE-NEXT-v0.9.md)

## Versión actual

- [index.html — Next v0.9](index.html): página ejecutable única de la rama `main`.
- Módulos de juego: `src/game/player-controller.js`, `src/game/input-router.js`, `src/game/camera-rig.js`, `src/game/ground-sampler.js` y `src/game/terrain-runtime.js` y `src/game/building-colliders.js` (colisión CPU optativa con `?collisions=1`; carga un único paquete `data/buildings/colliders-v2.pack`, todavía pendiente de publicar en el repositorio).
- Terreno: fuente WCS IGN PNOA MDT02 a 2 m, malla ECEF Cesium, streaming local, OPFS/IndexedDB e instalador reanudable. Prueba real en Puerta del Sol: cota 648,227 m ortométrica + N EGM08 51,111680 m = 699,339129 m elipsoidal; 9 teselas reales cargadas y reutilizadas sin fallos en Cesium.
- Geodesia: rejilla oficial IGN EGM08-REDNAP completa en `data/geodesia/EGM08_REDNAP.asc`; transformación vertical WGS84 elipsoidal en `src/geo/height-datum.js`.
- Manifiesto municipal: `data/terrain/ign-mdt02-madrid-tiles.json` (707 teselas de 1 km; estimación 247 MB).
- Edificios visuales: capa I3S oficial `MODELADO_3D_MADRID` integrada con EGM96 local y fallback a los tilesets antiguos; streaming real validado en cinco zonas (Centro, Fuencarral-El Pardo, Hortaleza, Villa de Vallecas y Latina) en Chromium móvil emulado. Las alturas se convierten por separado desde EGM96 (I3S) y EGM08-REDNAP (MDT); falta medir bases coincidentes. Colisiones físicas en preparación: análisis de huellas y alturas, generador por teselas y runtime CPU con pruebas unitarias; integración jugable y paquete de datos aún NOT RUN. Inventario alternativo: `data/buildings/multipatch-district-manifest.json` (21 ZIP oficiales por distrito; descarga binaria aún no verificada). El datum REDNAP de MDT02 se registra como inferido por la referencia altimétrica nacional, no como VCS explícito del metadato WCS.

## Historial Next

Tags Git: `v0.4`, `v0.5`, `v0.6`, `v0.7`, `v0.8` y `v0.9`. Los snapshots v0.6–v0.8 omiten solo el workflow CI por límite de permisos; se documenta en [VERSIONES](docs/VERSIONES.md).

## Legacy

- [Motor Legacy v1.5 — WebGL2](legacy/Madrid-Abierto-Legacy-v1.5-primera-tesela-webgl2.html): motor histórico aislado.
- [Ampliación Legacy Game](legacy/Game/index.html): juego WebGL2 anterior, extraído del ZIP sin `__pycache__`. Incluye sus módulos y datos JSON bajo `legacy/Game/`; no es dependencia de Next.

## Pruebas

Requiere Node.js con ES Modules. Ejecuta `npm test`. GitHub Actions añade pruebas DOM en Chromium y un smoke test integrado de `index.html` con WCS simulado. Workflows dedicados comprueban además CORS, descarga de teselas IGN reales, conversión EGM08, persistencia OPFS/IndexedDB, incorporación de una malla real a CesiumJS 1.148.1 y streaming de edificios I3S oficiales de Madrid. La instalación completa de las 707 teselas, los paquetes Multipatch y Android físico siguen pendientes. Los controles táctiles (joystick, cámara y botones) ya pasan en emulación móvil Chromium; el rendimiento en dispositivo aún no está medido.

## Criterio de estado

La documentación distingue PASS, FAIL, BLOCKED y NOT RUN. No se presentan pruebas sintéticas o de escritorio como validación de jugabilidad en Android.


## Validación geoespacial ampliada (2027-01-01)

- I3S #9: cinco de cinco ubicaciones de Madrid con streaming visible; 158 solicitudes de geometría, 69 páginas de nodos, 0 teselas fallidas y 0 errores JS.
- EGM96/EGM08-REDNAP: rejillas y asset EGM96 verificados; diferencia de ondulación muestreada en ocho puntos: −0,613 a −0,820 m. Son modelos verticales distintos; cada fuente se transforma con su propia ondulación a WGS84 elipsoidal. No equivale por sí solo a un error de colocación.
- CI #314: 125/125 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.
- Colisión de edificios: BLOCKED. La prueba de raycast disponible en Cesium es privada y potencialmente costosa; se estudiará usar huellas 2D municipales enlazadas por `ID_3D` como fuente de colliders.


La integración WCS/MDT02 se ha validado con una tesela real y malla ECEF en CesiumJS 1.148.1 (workflows #7 de terreno). La cota REDNAP sigue siendo una inferencia porque el WCS no declara VCS. La vía de huellas 2D con `ID_3D` está identificada, pero las descargas ZIP y consultas FeatureServer/MapServer devuelven HTTP 403 desde GitHub Actions; colliders siguen BLOCKED.


**Integración simultánea validada:** workflow #1 `53210144390` carga en la misma escena la capa I3S oficial y el WCS MDT02 real. Se observan 44 teselas I3S cargadas, 898 eventos visibles, 141 solicitudes de geometría (48.709.252 bytes), 70 páginas de nodos, 0 teselas fallidas, 0 respuestas I3S no satisfactorias, 0 errores JS, WebGL 2 y 102 frames. El WCS responde HTTP 200; el jugador recibe cota elipsoidal aproximada de 700,1 m. Cinco zonas mantienen streaming visible. Esto aún no mide la cota de base de ningún edificio.
