# Madrid Abierto

Proyecto de videojuego web 3D de mundo abierto ambientado en Madrid. El motor **Next** se desarrolla de forma independiente del motor antiguo (**Legacy**).

## Documentación del proyecto

- [Plan maestro](docs/PLAN-MAESTRO.md) — alcance, arquitectura, instalación offline-first y fases.
- [Estado del proyecto](docs/ESTADO.md) — base identificada, estado real, bloqueos y próximas tareas.
- [Fuentes de datos](docs/FUENTES-DATOS.md) — Geoportal, MDT, EGM08-REDNAP, SIGMA, Catastro e IGN.
- [Matriz de pruebas](docs/MATRIZ-PRUEBAS.md) — pruebas, estados y criterios de aceptación.

## Base de desarrollo

- [Madrid-Abierto-Next-v0.8.html](Madrid-Abierto-Next-v0.8.html) — integra CameraRig independiente para cámara y movimiento relativo.
- [Madrid-Abierto-Next-v0.7.html](Madrid-Abierto-Next-v0.7.html) — integra InputRouter modular y diagnóstico de entrada.
- [Madrid-Abierto-Next-v0.6.html](Madrid-Abierto-Next-v0.6.html) — añade controles direccionales táctiles visibles.
- [Madrid-Abierto-Next-v0.5.html](Madrid-Abierto-Next-v0.5.html) — primera integración del controlador de movimiento modular.
- [Madrid-Abierto-Next-v0.4.html](Madrid-Abierto-Next-v0.4.html) — base anterior conservada como referencia.
- [Legacy v1.5 — motor WebGL2](legacy/Madrid-Abierto-Legacy-v1.5-primera-tesela-webgl2.html) — archivo histórico separado; se conserva como referencia y no es dependencia de Next.
- Rama principal: `main`.

## Núcleo geodésico

- `src/geo/egm08-rednap.js` — parser ASC, interpolación bilineal y conversión de alturas EGM08-REDNAP (módulo aislado; no conectado aún al terreno).

## Pruebas locales

Requiere Node.js con soporte ES Modules. Ejecuta `npm test` para lanzar las pruebas unitarias. GitHub Actions ejecuta un smoke test DOM de InputRouter y un smoke test de Next v0.8 con CesiumJS en Chromium headless. Este último simula los endpoints geográficos; no valida datos municipales reales ni Android. Estas pruebas no sustituyen la integración con Cesium ni la validación en navegador o Android.

## Criterio de estado

La documentación distingue PASS, FAIL, BLOCKED y NOT RUN. Los resultados históricos de investigación o pruebas sintéticas no se presentan como validación de jugabilidad en Android. Las funciones solo se considerarán terminadas cuando se integren y superen sus pruebas correspondientes.
