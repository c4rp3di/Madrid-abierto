# Madrid Abierto

Videojuego web 3D de mundo abierto ambientado en Madrid. El motor **Next** es independiente del motor antiguo (**Legacy**).

## Documentación

- [Plan maestro](docs/PLAN-MAESTRO.md)
- [Estado del proyecto](docs/ESTADO.md)
- [Fuentes de datos](docs/FUENTES-DATOS.md)
- [Geodesia y terreno](docs/GEODESIA-TERRENO.md)
- [Matriz de pruebas](docs/MATRIZ-PRUEBAS.md)
- [Historial de versiones](docs/VERSIONES.md)
- [Resumen de Next v0.9](docs/RELEASE-NEXT-v0.9.md)

## Versión actual

- [index.html — Next v0.9](index.html): página ejecutable única de la rama `main`.
- Módulos de juego: `src/game/player-controller.js`, `src/game/input-router.js`, `src/game/camera-rig.js`, `src/game/ground-sampler.js`.
- Módulos geodésicos: `src/geo/egm08-rednap.js` y `src/geo/height-datum.js` (conversión vertical estricta; aún no conectados al proveedor MDT).

## Historial Next

Tags Git: `v0.4`, `v0.5`, `v0.6`, `v0.7`, `v0.8` y `v0.9`. Los snapshots v0.6–v0.8 omiten solo el workflow CI por límite de permisos; se documenta en [VERSIONES](docs/VERSIONES.md).

## Legacy

- [Motor Legacy v1.5 — WebGL2](legacy/Madrid-Abierto-Legacy-v1.5-primera-tesela-webgl2.html): motor histórico aislado.
- [Ampliación Legacy Game](legacy/Game/index.html): juego WebGL2 anterior, extraído del ZIP sin `__pycache__`. Incluye sus módulos y datos JSON bajo `legacy/Game/`; no es dependencia de Next.

## Pruebas

Requiere Node.js con ES Modules. Ejecuta `npm test`. GitHub Actions añade pruebas DOM en Chromium y un smoke test de `index.html` con CesiumJS real y endpoints geográficos simulados. La suite no valida datos municipales reales, Android ni rendimiento del dispositivo.

## Criterio de estado

La documentación distingue PASS, FAIL, BLOCKED y NOT RUN. No se presentan pruebas sintéticas o de escritorio como validación de jugabilidad en Android.
