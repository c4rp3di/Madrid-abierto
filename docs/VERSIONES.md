# Historial de versiones Next

La rama `main` contiene una sola página ejecutable, `index.html` (v0.9). Las versiones históricas v0.4–v0.8 están preservadas como tags Git.

| Tag | Hito | Commit al que apunta |
|---|---|---|
| `v0.4` | Base Cesium/Next recuperada | `997ae1e86d30d62ff671ad51f6818055d010f4de` — original |
| `v0.5` | Integración de PlayerController | `4c83a967ff36e17f4ab98d1d5fbd2594be6b0bdc` — original |
| `v0.6` | Controles direccionales visibles | `f1e86f2a54ec08c68f697d14ccd1524bc9ff9650` — snapshot |
| `v0.7` | InputRouter modular | `e525ffb533b71eda56819c75159e77d39fbc8c93` — snapshot |
| `v0.8` | CameraRig independiente | `cb761c1c2202292a0415f85690206ec73c4ab990` — snapshot |
| `v0.9` | Correcciones de suelo, avatar, reinicio y arranque | `c3bd5e76272a46297539176a45ee1d7d9c4ff481` |

**Nota de preservación:** los tags v0.4, v0.5 y v0.9 apuntan a sus commits originales. Para v0.6–v0.8 se crearon commits snapshot equivalentes de los árboles de cada hito, omitiendo únicamente `.github/workflows/test.yml`. GitHub rechazó que el token de Actions crease tags apuntando a commits que modificaban workflows porque la integración no tiene permiso `workflows`. El código, HTML, módulos, datos y documentación de esos snapshots se conservan; los commits fuente originales siguen en el historial de `main`.

Los tags son puntos históricos inmutables; no representan una garantía de aceptación funcional en Android. La aceptación de datos reales y dispositivo se registra por separado en `docs/MATRIZ-PRUEBAS.md`.
