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

- [index.html — Next v0.9](index.html): página ejecutable única de la rama `main`; el motor anterior permanece aislado en Legacy.
- Colisiones CPU optativas con `?collisions=1`; paquete municipal real `data/buildings/colliders-v2.pack` comprometido en el repositorio. Contiene 497 teselas y 153.123 huellas únicas: 130.611 con ALTURA relativa y 22.512 con fallback topZ-terreno inferido.
- Terreno: fuente WCS IGN PNOA MDT02 a 2 m, malla ECEF Cesium, streaming local, OPFS/IndexedDB e instalador reanudable. Rejilla EGM08-REDNAP completa en `data/geodesia/EGM08_REDNAP.asc`; la cota WCS ortométrica se convierte a altura elipsoidal WGS84. El VCS del WCS no está declarado explícitamente y se mantiene como inferido.
- Edificios visuales: capa I3S oficial `MODELADO_3D_MADRID`, convertida desde EGM96 con la rejilla local. Streaming real validado en cinco distritos.
- Integración simultánea: I3S real + WCS MDT02 real + paquete municipal de colisiones en una sesión Chromium móvil emulada de cinco distritos. 365 solicitudes I3S, 276 geometrías (94.005.811 bytes), 88 páginas de nodos, 5/5 respuestas WCS HTTP 200, 5 teselas de colisión cargadas, cero fallos I3S y cero errores JS.
- Colisión del jugador verificada en dos controles reales y cinco distritos en Chromium móvil emulado. El paquete MDCOLV2 v2 sigue optativo; una auditoría posterior encontró que el ID_3D de la unión de alturas puede no corresponder a la huella geométrica, por lo que su atribución vertical global debe regenerarse antes de aceptarla para toda la ciudad.
- Cubiertas: se ha generado y verificado localmente un paquete MDROOF1 de 31,3 MB (473 teselas, 490.762 parches aceptados, 172.209 reasignados por geometría). Cinco parches reales contrastados con WCS MDT02 dan diferencias de 5,5–32,1 m. El paquete aún no está publicado en el repo ni conectado a escalada/movimiento; el VCS de Z_CAMB_ALT sigue INFERRED.
- Los datums verticales de Z_CAMB_ALT y del WCS MDT02 no se declaran conjuntamente de forma explícita; la altura sobre terreno se mantiene INFERRED. No se ha demostrado alineación vertical de todas las bases I3S con MDT02.

## Historial Next

Tags Git: `v0.4`, `v0.5`, `v0.6`, `v0.7`, `v0.8` y `v0.9`. Los snapshots v0.6–v0.8 omiten solo el workflow CI por límite de permisos; se documenta en [VERSIONES](docs/VERSIONES.md).

## Legacy

- [Motor Legacy v1.5 — WebGL2](legacy/Madrid-Abierto-Legacy-v1.5-primera-tesela-webgl2.html): motor histórico aislado.
- [Ampliación Legacy Game](legacy/Game/index.html): juego WebGL2 anterior, extraído del ZIP sin `__pycache__`. Incluye sus módulos y datos JSON bajo `legacy/Game/`; no es dependencia de Next.

## Pruebas

Requiere Node.js con ES Modules. Ejecuta `npm test`. La CI principal (#482) pasa 137/137 pruebas Node, InputRouter BROWSER e INDEX v0.9 BROWSER. El workflow específico de colisiones (#33) valida el stack I3S+WCS+MDCOLV2 en cinco distritos y dos controles reales del jugador en Chromium móvil emulado. También se comprueban límites de tesela y huecos reales. La instalación completa de las 707 teselas, los paquetes Multipatch, las multipartes municipales reales, la cobertura de todo Madrid y Android físico siguen NOT RUN. El rendimiento en dispositivo aún no está medido.

## Criterio de estado

La documentación distingue PASS, FAIL, BLOCKED y NOT RUN. No se presentan pruebas sintéticas o de escritorio como validación de jugabilidad en Android.


## Validación geoespacial ampliada (2027-01-01)

- I3S #9: cinco de cinco ubicaciones de Madrid con streaming visible; 158 solicitudes de geometría, 69 páginas de nodos, 0 teselas fallidas y 0 errores JS.
- EGM96/EGM08-REDNAP: rejillas y asset EGM96 verificados; diferencia de ondulación muestreada en ocho puntos: −0,613 a −0,820 m. Son modelos verticales distintos; cada fuente se transforma con su propia ondulación a WGS84 elipsoidal. No equivale por sí solo a un error de colocación.
- CI #314: 125/125 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.
- Colisión de edificios: BLOCKED. La prueba de raycast disponible en Cesium es privada y potencialmente costosa; se estudiará usar huellas 2D municipales enlazadas por `ID_3D` como fuente de colliders.


La integración WCS/MDT02 se ha validado con una tesela real y malla ECEF en CesiumJS 1.148.1 (workflows #7 de terreno). La cota REDNAP sigue siendo una inferencia porque el WCS no declara VCS. La vía de huellas 2D con `ID_3D` está identificada, pero las descargas ZIP y consultas FeatureServer/MapServer devuelven HTTP 403 desde GitHub Actions; colliders siguen BLOCKED.


**Integración simultánea validada:** workflow #1 `53210144390` carga en la misma escena la capa I3S oficial y el WCS MDT02 real. Se observan 44 teselas I3S cargadas, 898 eventos visibles, 141 solicitudes de geometría (48.709.252 bytes), 70 páginas de nodos, 0 teselas fallidas, 0 respuestas I3S no satisfactorias, 0 errores JS, WebGL 2 y 102 frames. El WCS responde HTTP 200; el jugador recibe cota elipsoidal aproximada de 700,1 m. Cinco zonas mantienen streaming visible. Esto aún no mide la cota de base de ningún edificio.


## Juego publicado

- **[Jugar a Madrid Abierto](https://c4rp3di.github.io/Madrid-abierto/)** — publicación pública mediante GitHub Pages.
- Despliegue verificado: workflow [Publicar Madrid Abierto en GitHub Pages #2](https://github.com/c4rp3di/Madrid-abierto/actions/runs/53228518521), commit `f1e03e4ea21e2f06e153bb28817d613c4965921b`; preparación del sitio, subida del artefacto y despliegue: PASS.
- El workflow `.github/workflows/deploy-pages.yml` vuelve a publicar automáticamente al cambiar `index.html`, `src/**` o `data/**` en `main`.
