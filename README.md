# Madrid Abierto

Videojuego web 3D de mundo abierto ambientado en Madrid. El motor **Next** es independiente del motor antiguo (**Legacy**).

## Documentación

- [Plan maestro](docs/PLAN-MAESTRO.md)
- [Estado del proyecto](docs/ESTADO.md)
- [Fuentes de datos](docs/FUENTES-DATOS.md)
- [Matriz de pruebas](docs/MATRIZ-PRUEBAS.md)
- [Historial de versiones](docs/VERSIONES.md)

## Versión actual

- [index.html — Next v0.9](index.html): página ejecutable única de la rama `main`.
- Módulos de juego: `src/game/player-controller.js`, `src/game/input-router.js`, `src/game/camera-rig.js`, `src/game/ground-sampler.js`.
- Módulo geodésico: `src/geo/egm08-rednap.js` (todavía no conectado al proveedor de terreno).

## Historial Next

Los hitos v0.4, v0.5, v0.6, v0.7 y v0.8 se conservan como tags Git. La rama `main` mantiene una sola página ejecutable: `index.html`.

## Legacy

- [Motor Legacy v1.5 — WebGL2](legacy/Madrid-Abierto-Legacy-v1.5-primera-tesela-webgl2.html): motor histórico aislado.
- `legacy/Game/`: ampliación Legacy extraída del ZIP, excluyendo cachés Python. No es dependencia de Next.

## Pruebas

Requiere Node.js con ES Modules. Ejecuta `npm test`. GitHub Actions añade pruebas DOM en Chromium y un smoke test de `index.html` con CesiumJS real y endpoints geográficos simulados. La suite no valida datos municipales reales, Android ni rendimiento del dispositivo.

## Criterio de estado

La documentación distingue PASS, FAIL, BLOCKED y NOT RUN. No se presentan pruebas sintéticas o de escritorio como validación de jugabilidad en Android.
