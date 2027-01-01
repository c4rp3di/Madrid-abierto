# Madrid Abierto — Estado del proyecto

**Fecha:** 2027-01-01  
**Rama:** `main`  
**Base Next identificada:** `Madrid-Abierto-Next-v0.4.html`  
**SHA del blob conocido:** `48f1ac814d1514c395b5f1246fde8ba488a0c23b`

## Estado ejecutivo

El repositorio contiene una base HTML Next v0.4 y un README mínimo. Esta documentación establece el plan y registra el punto de partida; no significa que las fases de juego estén completadas.

## Base actual conocida

Según la inspección previa de v0.4:
- CesiumJS 1.148.1 y ocho zonas municipales.
- Joystick táctil y cámara drag-look.
- Avatar provisional compuesto por entidades geométricas simples.
- Terreno fallback basado en el elipsoide.
- La consulta de altura de teselas no equivale al MDT municipal ni a una superficie física de juego.

## Funciones que todavía no se consideran implementadas

- Personaje definitivo y controlador de movimiento integrado y probado.
- Cámara de juego desacoplada y estable en dispositivo.
- Terreno municipal validado con datum vertical conocido.
- Colisiones físicas fiables con edificios y entorno.
- Vehículos y entrada/salida.
- Instalador automático offline-first de datos.
- Guardado y recuperación de partida.
- Tráfico, peatones y actividades.

## Fases y bloqueos

| Fase | Estado | Motivo / siguiente condición |
|---|---|---|
| 0 — Base Next | Base identificada; validación de aceptación pendiente | Confirmar carga y diagnóstico sobre versión exacta |
| 1 — Juego a pie | En desarrollo / integración pendiente | Probar avatar, movimiento, joystick y cámara |
| 2 — Terreno y colisiones | BLOCKED | Integrar MDT, resolver datum y validar colliders |
| 3 — Primer coche | BLOCKED | Depende de fases 1 y 2 |
| 4 — Movilidad terrestre ampliada | NOT RUN | Depende del sistema común y primer coche |
| 5 — Vuelo arcade | NOT RUN | Depende de control y cámara estables |
| 6 — Mundo vivo | NOT RUN | Prioridad posterior |
| 7 — Instalador y persistencia | NOT RUN | Diseñar e implementar tras fijar manifiesto |
| 8 — Optimización y aceptación | NOT RUN | Requiere build integrada y pruebas en dispositivos |

## Hallazgos geoespaciales que condicionan el desarrollo

- Las alturas ortométricas del MDT no deben mezclarse sin transformación con alturas elipsoidales.
- Para Madrid se ha identificado EGM08-REDNAP como modelo geoidal oficial de referencia.
- Los metadatos revisados de Multipatch no declaran referencia vertical suficiente.
- SIGMA ofrece alturas relativas útiles, pero `Z_HUELLA` no es una referencia independiente de terreno.
- La geometría visual no es un collider fiable por defecto.

## Pruebas de dispositivo

No se registra aquí ningún PASS de jugabilidad en Android para v0.4. Las pruebas estáticas, sintéticas o de fuentes de datos no sustituyen la comprobación en navegador/dispositivo. ApkRunner debe reservarse para una build preparada y una secuencia compacta de pruebas táctiles.

## Próximas tareas técnicas

1. Recuperar y revisar el contenido actual de v0.4 desde el repositorio antes de editarlo.
2. Comprobar la estructura real del proyecto y decidir la extracción gradual de módulos sin romper el HTML ejecutable.
3. Preparar diagnóstico reproducible: versión, FPS, errores, teselas, caché, coordenadas, altura, modo de movilidad y entradas.
4. Cerrar la referencia vertical del MDT y establecer puntos de control.
5. Implementar y probar el núcleo a pie antes de ampliar el alcance.
6. Mantener el registro de pruebas con evidencia y estado explícito.

## Registro de cambios

- 2027-01-01: se incorpora este documento como línea base de estado; no se declara código nuevo de motor ni pruebas nuevas de aceptación.


## Auditoría estática de v0.4 (2027-01-01)

Archivo inspeccionado directamente desde `main`; versión declarada en el código: `0.4`.

Hallazgos verificables en el HTML:
- La interfaz contiene joystick analógico, botón de salto y botón de correr. No existen botones direccionales con atributo `data-move`, aunque hay código preparado para registrarlos y el texto de ayuda describe flechas. Por tanto, las flechas direccionales no están presentes en la interfaz actual.
- La función `movement(dx,dy)` está declarada, pero no se observa invocación en el flujo actual.
- El avatar se compone de entidades Cesium (elipsoide/cilindros/ellipse); es un marcador provisional, no un modelo de personaje.
- La altura inicial se establece en 650 m y luego intenta sustituirse mediante `scene.sampleHeightMostDetailed`. El proveedor de terreno configurado es `EllipsoidTerrainProvider`; el muestreo de teselas 3D no demuestra que se esté usando el MDT municipal ni que se obtenga la cota del suelo.
- El movimiento actual actualiza longitud/latitud mediante aproximación local y no consulta un mundo de colisiones.
- No se observa sistema de colisión de edificios, física de suelo, vehículos, guardado ni instalador offline-first.
- Los ocho tilesets se solicitan en paralelo. No hay todavía un gestor de streaming de contenido local ni manifiesto de paquetes.
- El diagnóstico cuenta frames acumulados, pero no calcula FPS en ventanas temporales ni registra métricas de memoria.
- La captura de cámara se conecta al canvas; el joystick tiene su propio pointer capture. La coexistencia táctil real y el comportamiento en móvil siguen NOT RUN.

Estos hallazgos son inspección de código, no una prueba dinámica. No se modificó el HTML durante esta auditoría.
