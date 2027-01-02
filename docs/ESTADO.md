# Madrid Abierto — Estado del proyecto


## Validación adicional de movimiento y capturas visuales (2027-01-02, 03:23 UTC)

- Se amplió `tests/browser/index.mobile.browser.mjs` para comprobar la posición del jugador **antes de enviar touchEnd**. Workflow móvil #30 (`53241208466`, commit `9b272c7e233b8e79fe3fa807306e0bb83586d28d`): **PASS**. Con joystick táctil mantenido durante 750 ms, el jugador ya se había desplazado antes de levantar el dedo: delta de longitud `0.000005102284486` grados (aprox. 0,43 m al spawn), velocidad registrada `2.162 m/s`; después de touchEnd la velocidad volvió a cero. No se reprodujo el síntoma de movimiento solo al soltar en Chromium móvil emulado. Esto no descarta diferencias de WebView/GPU/táctil del Xiaomi.
- CI principal #531 (`53241235692`, commit `c4c1d61e6c1ae49a38a7d9869490c9567108ab6e`): **PASS**, incluyendo unitarias, input-router browser smoke e integración de `index.html` v0.9.
- Workflow móvil #31 (`53241227761`, commit `cc1fb06f9f6dacababbdcff8108bf92b414b49a9`): **PASS**, con captura PNG `madrid-mobile-avatar.png` publicada como artefacto `madrid-mobile-avatar` (ID `18442556605`, retención hasta 2027-01-09). La captura usa el test mode con tileset 3D vacío/simulado y terreno simulado: sirve para inspeccionar el avatar y la composición de controles, **no** para validar el aspecto de edificios reales. La imagen muestra el avatar provisional actual compuesto por elipsoides y cilindros; no es todavía un modelo humano detallado.
- Se amplió `tests/browser/i3s-stream.browser.mjs` para guardar capturas PNG de la escena I3S real en Centro, Fuencarral-El Pardo, Hortaleza, Villa de Vallecas y Latina. Se añadió carga de artefactos en los workflows I3S y I3S+WCS real. Commits: `586216f81d985f011d337f3a2dfdfe99125fb0ea`, `f5406472b6e49cd818f13017c011886624ab5afb`, `c4c1d61e6c1ae49a38a7d9869490c9567108ab6e`. Workflows #11 (`53241218635`), #12 (`53241231546`) y #9 (`53241235703`) seguían **IN PROGRESS** al redactar esta actualización; por tanto, las capturas I3S reales y el diagnóstico visual de edificios negros permanecen **NOT RUN / PENDING** hasta inspeccionar esos PNG.
- No se ha cambiado `src/game/buildings-runtime.js`, ni la configuración de simbología/materiales, ni el motor de movimiento. El test de movimiento ha confirmado continuidad en emulación, pero el motivo de la percepción del usuario en el dispositivo físico no está aislado.
- Vercel: la conexión consultada no tiene proyectos Git vinculados (`linkedProjects: []`). No se ha creado un proyecto Vercel duplicado: la publicación actual es GitHub Pages. Se usan GitHub Actions/Playwright para capturas reproducibles mientras no exista un deployment Vercel conectado.
- Android físico/Xiaomi: **NOT RUN**. No solicitar prueba todavía; falta revisar capturas I3S reales, estudiar el renderizado negro y corregir cualquier defecto que quede confirmado.

**Fecha:** 2027-01-02  
**Rama:** `main`  
**Base Next actual:** `index.html` — versión 0.9  
**SHA del HTML:** `40642e820c5df92aeef0f59d7e8f56d549d8be9b`  
**Último commit de código/pruebas:** `64b429054a33cf215c3824a8e9bdcc0299d1c1cb`

## Estado ejecutivo

Next v0.9 es la única página ejecutable de la rama principal. Las versiones v0.4–v0.8 se conservan como hitos de Git y el motor anterior permanece aislado en Legacy.

**CI principal #524 (`53239723559`): PASS**, 144/144 pruebas Node, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS en Chromium, sobre `64b4290`.

**Workflow específico de colisiones #37 (`53238577739`): FAIL por aserciones de recuento obsoletas**, no por fallo de carga o colisión. El paquete regenerado contiene 101.252 IDs con ALTURA enlazada y 51.871 huellas fallback; el test todavía esperaba 130.611 y 22.512. Se actualizaron exclusivamente esas dos expectativas en `tests/browser/building-colliders-real-pack.browser.mjs`.

**Workflow específico #38 (`53239723573`): PASS** sobre commit `64b429054a33cf215c3824a8e9bdcc0299d1c1cb`. Pasaron los 12 pasos, incluida la integración conjunta final de I3S municipal real + WCS IGN MDT02 real + MDCOLV2 regenerado. En Chromium móvil emulado (412×915, DPR 2): 351 solicitudes I3S (268 de geometría, 93.127.214 bytes; 82 páginas de nodos), cinco respuestas WCS HTTP 200, cinco teselas de colisión cargadas, cero errores de página y cero teselas I3S fallidas. Dos controles reales bloquearon el jugador: ID 10076933 (desplazamiento 0,465 m) e ID 10058541 (0,310 m); en ambos la velocidad quedó a cero. La prueba recorrió además Fuencarral-El Pardo, Hortaleza y Latina con deltas I3S positivos. El test topológico pasó con 153.123 huellas únicas, 6.384 huellas que cruzan teselas, un control de límite vertical, uno horizontal y un hueco interior. El paquete usado mide 12.574.135 bytes y declara 497 teselas.

La aceptación es válida para los controles y distritos ejercitados en Chromium emulado; no representa cobertura exhaustiva de Madrid ni aceptación en Android físico. La altura vertical del control de Vallecas sigue identificada como inferida, y la referencia vertical nacional no sustituye una validación topográfica definitiva. La comprobación de geometrías multipart reales no encontró un caso en este paquete (`NOT_FOUND_IN_REAL_PACK`).

## Estado funcional actual

- Next v0.9 arranca en Chromium con CesiumJS; teclado, controles táctiles emulados, cámara y reinicio pasan el smoke test.
- El terreno IGN MDT02 WCS real se ha cargado y muestreado; nueve teselas reales se reutilizan en la ventana de prueba. La conversión a altura elipsoidal usa la rejilla local EGM08-REDNAP.
- La capa oficial I3S `MODELADO_3D_MADRID` transmite geometría en cinco zonas de Madrid y coexiste con el WCS real en una misma escena Chromium.
- El paquete actual `data/buildings/colliders-v2.pack` contiene 497 teselas y 153.123 huellas municipales únicas: 101.252 con ALTURA relativa y 51.871 con fallback vertical inferido. El binario actual tiene 12.574.135 bytes; su SHA-256 local de generación fue `620962da43319fbccc79afe2497cab7ee554f4b5b54aa25c97a4236c5d7f84b5`.
- El jugador se detiene dentro del bucle real ante dos huellas municipales reales, una con ALTURA y otra con fallback topZ-terreno, usando muestras WCS reales.
- Integración simultánea: 266 solicitudes I3S, 196 solicitudes de geometría (67.334.509 bytes por Content-Length), 69 páginas de nodos, 1.050 eventos de tesela visible, cero fallos I3S, dos peticiones WCS HTTP 200 y cero errores JS; los dos controles de colisión pasan con el I3S activo.
- La prueba topológica del paquete real verifica 6.384 huellas repartidas entre teselas; ID_3D 10047265 bloquea a ambos lados del límite vertical E=430.000 m, ID_3D 10045042 a ambos lados del límite horizontal N=4.480.000 m y el hueco del ID_3D 10044904 no produce colisión.
- El flag `?collisions=1` sigue optativo; no se activa por defecto hasta cerrar aceptación más amplia.
- La evidencia de datum vertical REDNAP del WCS y la altura topZ usada por fallback continúa **INFERRED**, no declarada explícitamente por los servicios.

## Límites y bloqueos

- Streaming I3S: PASS en cinco ventanas de cámara; cobertura visual de todo Madrid y continuidad de todas las capas: **NOT RUN**.
- Colisiones municipales del paquete regenerado: PASS en controles unitarios Chromium, dos controles con WCS IGN MDT02 real y prueba topológica de límites/huecos. Revalidación integrada simultánea I3S + MDT02 + paquete nuevo: **IN PROGRESS** (workflow #38). Cobertura de todas las huellas, esquinas y todas las teselas: **NOT RUN**. Multipartes reales: **NOT RUN**; la heurística actual no encontró un caso con dos partes exteriores independientes.
- Coincidencia de bases I3S y MDT02 en coordenadas coincidentes: **NOT RUN**.
- VCS del WCS MDT02: **INFERRED_FROM_NATIONAL_REFERENCE**; no hay declaración explícita de VCS en la respuesta del servicio.
- Android físico/Xiaomi, GPU, FPS, RAM, temperatura, batería y rendimiento real: **NOT RUN**.
- Vehículos, tráfico, peatones, persistencia e instalador offline-first: **NOT RUN**. No iniciar vehículos hasta cerrar estabilidad a pie, terreno, edificios y navegación.

## Fases

| Fase | Estado | Motivo / siguiente condición |
|---|---|---|
| 0 — Base Next | PASS en Chromium/CI | Falta aceptación Android |
| 1 — Juego a pie | PASS parcial en Chromium con controles emulados | Falta tacto y rendimiento en dispositivo físico |
| 2 — Terreno y colisiones | PASS parcial con fuentes municipales reales en Chromium | Ampliar controles/cobertura y validar Android |
| 3 — Primer coche | BLOCKED | No iniciar hasta cerrar aceptación a pie/terreno/edificios |
| 4 — Movilidad terrestre ampliada | NOT RUN | Depende de la fase 3 |
| 5 — Vuelo arcade | NOT RUN | Depende de control y cámara estables |
| 6 — Mundo vivo | NOT RUN | Prioridad posterior |
| 7 — Instalador y persistencia | NOT RUN | Diseñar tras fijar manifiesto y arquitectura |
| 8 — Optimización y aceptación | IN PROGRESS | Falta perfilado y aceptación en Android físico |

## Pruebas de dispositivo

No se registra ningún PASS de jugabilidad Android. Chromium móvil emulado no prueba GPU, memoria, temperatura, batería ni respuesta táctil física. ApkRunner/Xiaomi se reservará para una build preparada y una secuencia compacta de aceptación.

## Próximas tareas

1. Ampliar controles municipales reales: esquinas, huecos, multipartes, límites horizontales/verticales y transiciones entre varias teselas.
2. Verificar estabilidad conjunta de streaming WCS, I3S, cámara y jugador durante recorridos más largos.
3. Medir carga de teselas, latencia, memoria y FPS; optimizar solo con métricas.
4. Ejecutar aceptación compacta en Android físico antes de habilitar colisiones por defecto o empezar vehículos.

## Registro de cambios

- 2027-01-02: regeneración del paquete MDCOLV2: 101.252 IDs ALTURA y 51.871 fallback. Workflow #37 detectó expectativas antiguas en el test de metadatos; se corrigieron sin tocar el motor ni el binario. Workflow #38 PASS: paquete real, topología y colisión integrada I3S + IGN MDT02 + MDCOLV2 en Chromium móvil emulado; 351 solicitudes I3S, 5 WCS HTTP 200, dos bloqueos de jugador y cero errores/tiles fallidos. CI principal #524: 144/144 tests y browser smoke PASS. Cobertura completa Madrid y Android físico siguen pendientes.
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


## Recuperación y archivo del motor Legacy (2027-01-01)

Se ha incorporado al repositorio el archivo que el usuario subió como `Madrid-Abierto-v1.5-primera-tesela-webgl2.html`. Tras inspeccionar su contenido, se ha movido sin modificar sus bytes a `legacy/Madrid-Abierto-Legacy-v1.5-primera-tesela-webgl2.html`.

Identificación estática del archivo:
- Renderizador propio sobre WebGL2 y canvas, sin dependencia de CesiumJS.
- Incluye carga de datos de ciudad basada en OpenStreetMap/Overpass.
- Conserva lógica de jugador, cámara, vehículos y elementos urbanos del motor anterior.
- Contiene además un panel/experimento de lectura y decodificación de una muestra 3D Tiles de Geoportal (Zona 1); esto no convierte el archivo en la base Next ni implica que esa integración esté validada como mundo jugable.
- El título interno del HTML dice `Madrid Abierto · Base Geoportal v0.6`; el nombre original del archivo indicaba v1.5. Se conserva esa discrepancia en el nombre descriptivo para no alterar metadatos ni atribuirle una versión interna no confirmada.

Clasificación: **Legacy archivado — identidad compatible con el motor WebGL2 anterior, pendiente de auditoría funcional completa**. Se mantiene aislado de Next y no se reutilizarán automáticamente su motor, geometrías ni datos como dependencias. El HTML se ha movido sin cambios de contenido; no se ha probado dinámicamente.

Registro GitHub: creación del archivo en `legacy/` y retirada de la ruta anterior mediante commits separados. El README enlaza ahora ambas bases por separado.


## Iteración técnica 01 — núcleo de movimiento aislado (2027-01-01)

Se añade una primera pieza de arquitectura para la Fase 1:
- `src/game/player-controller.js`: composición de joystick/teclas, normalización de diagonales, zona muerta, velocidades de caminar/correr, límite de delta temporal y avance geográfico local en radianes.
- `tests/player-controller.test.mjs`: once pruebas unitarias con Node.js, más dos comprobaciones estáticas del cableado HTML.
- `package.json`: comando reproducible `npm test` usando el test runner integrado de Node, sin dependencias externas.

Resultado local parcial: **11 PASS, 2 SKIP, 0 FAIL** en Node.js/Linux. Después, GitHub Actions ejecutó el checkout completo y obtuvo **13 PASS, 0 FAIL, 0 SKIP** en Node.js 22; incluye las dos comprobaciones del HTML real. Esto valida únicamente la lógica matemática aislada. El módulo se ha integrado en el nuevo `Madrid-Abierto-Next-v0.5.html`: el bucle de juego delega la composición de entrada y el paso de movimiento en `composeMovementInput` y `stepWalking`. v0.4 se conserva sin cambios. La integración estática está revisada; carga real del módulo en navegador, regresiones Cesium y controles táctiles: **NOT RUN**.

Decisión: mantener el módulo puro y sin dependencia de Cesium para poder reutilizarlo en la capa de simulación y probarlo sin cargar el mundo 3D. Próximo paso: adaptar el bucle de v0.4 para consumir este módulo y mantener el comportamiento actual antes de introducir terreno o física.


## Iteración técnica 02 — integración en Next v0.5 (2027-01-01)

Se crea `Madrid-Abierto-Next-v0.5.html` como nueva versión, sin sobrescribir v0.4. El script principal pasa a ES Module e importa `src/game/player-controller.js`. El bucle `tick` usa el módulo para combinar joystick/teclas, limitar el paso temporal y actualizar longitud, latitud, rumbo, velocidad y fase de marcha.

Comprobaciones estáticas: importación relativa presente, llamada a `composeMovementInput` y `stepWalking` presente, versión declarada 0.5 y bucle anterior sustituido. **PASS (inspección estática)**. Las once pruebas unitarias y las dos comprobaciones de cableado pasaron en el checkout completo de GitHub Actions. No se ha abierto todavía v0.5 en navegador; carga ES Module, compatibilidad Cesium, controles simultáneos, cámara y comportamiento táctil permanecen **NOT RUN**. No se declara todavía una build jugable validada.


## CI — primera ejecución completa de pruebas (2027-01-01)

Se añade `.github/workflows/test.yml`, que ejecuta `npm test` en cada push a `main` y pull request hacia `main`, usando Node.js 22.

- Run #2: [GitHub Actions 53180497280](https://github.com/c4rp3di/Madrid-abierto/actions/runs/53180497280).
- Commit probado: `21d42bff4625670fb4d0501df5104073cf1321dc`.
- Resultado del log: **13 tests, 13 PASS, 0 FAIL, 0 SKIP**; duración aproximada 48 ms para la suite.
- Alcance: pruebas unitarias del controlador y comprobaciones estáticas de importación/cableado de v0.5. No es una prueba de navegador, GPU, tacto ni rendimiento Android.


## Iteración técnica 03 — controles direccionales visibles (2027-01-01)

Se crea `Madrid-Abierto-Next-v0.6.html` como versión nueva, manteniendo v0.5 intacta. La revisión de v0.5 detectó que el código registraba controles `data-move`, pero la interfaz no contenía los cuatro botones direccionales que anunciaba la ayuda. En v0.6 se incorporan botones táctiles visibles para avanzar, retroceder y girar a izquierda/derecha; se reutiliza el cableado de pointer events existente y se conservan joystick analógico, salto, correr y teclado.

Se añade `tests/next-html.test.mjs` para comprobar versión, presencia única de las cuatro direcciones, etiquetas accesibles, liberación de punteros y conexión del controlador modular. Estas comprobaciones son estáticas; no simulan eventos táctiles ni demuestran respuesta visual.

**CI verificada:** GitHub Actions run #6 (`53182371695`), commit `36c7cf752db2c1efad7712ffbc98d56bad2c8786`, Node.js 22: **18 tests, 18 PASS, 0 FAIL, 0 SKIP**. El log confirma ejecución de los tests de v0.5, v0.6 y del controlador. Navegador y Android siguen **NOT RUN**. No se declara todavía una build jugable validada. Próximo paso: ejecutar navegador real servido por HTTP(S) y revisar movimiento/cámara antes de consumir tiempo de ApkRunner.


## Iteración técnica 04 — InputRouter independiente (2027-01-01)

Se añade `src/game/input-router.js` y se integra en `Madrid-Abierto-Next-v0.7.html`. La gestión de teclado, cruceta y carrera sale del HTML y queda en un módulo independiente. El estado combina fuentes simultáneas: mantener W y el botón táctil de avanzar no provoca que una liberación anule la otra. Se contabilizan punteros por botón, se liberan entradas al perder foco y se manejan `pointerup`, `pointercancel` y `lostpointercapture`. El informe DEBUG ahora expone el estado de entrada y del joystick.

También se desplaza el panel de ayuda por encima de la zona inferior para evitar que tape el joystick. v0.6 se conserva intacta.

**CI verificada:** run #18 (`53183065129`), commit `ddf3a4b9eb94a51def229ce09d4c4cc9066669b4`, Node.js 22: **33 tests, 33 PASS, 0 FAIL, 0 SKIP**. Esto cubre InputRouter con eventos simulados y la integración estática de v0.7. No es prueba de navegador, GPU ni tacto real.

**Siguiente bloqueo:** la prueba visual/funcional de navegador requiere servir la build mediante una URL HTTP(S) accesible. El repositorio no tiene un proyecto Vercel conectado detectado; no se ha creado ni publicado un despliegue. Android continúa NOT RUN.


## Iteración técnica 05 — robustez de fuentes de teclado (2027-01-01)

Se corrige un caso límite del InputRouter: si una tecla alfabética se pulsa con mayúscula (por ejemplo, Shift+W) y se libera cuando el modificador ya cambió, los eventos `keydown` y `keyup` pueden entregar `W` y `w`. La fuente de entrada ahora normaliza las teclas alfabéticas y evita que quede movimiento/carrera atascado.

**CI verificada:** run #24 (`53183199178`), commit `7e39f65583a93d31e53e326f323ad87e7bdfe14a`, Node.js 22: **34 tests, 34 PASS, 0 FAIL, 0 SKIP**. El test nuevo reproduce el cambio de mayúsculas/minúsculas.

Base actual del repo: `Madrid-Abierto-Next-v0.7.html`. Prueba de navegador y Android siguen sin ejecutarse; el bloqueo de URL HTTP(S) de preview permanece.


## Iteración técnica 06 — CameraRig independiente (2027-01-01)

Se añade `src/game/camera-rig.js`, sin dependencia de Cesium ni del DOM, para mantener yaw, pitch y distancia de cámara; aplicar sensibilidad de arrastre; limitar el pitch; normalizar el yaw tras giros prolongados; y producir la pose que consume Cesium. Se integra en `Madrid-Abierto-Next-v0.8.html`. El movimiento a pie usa el yaw del mismo CameraRig, evitando dos estados de orientación separados. El estado se incluye en DEBUG.

**CI verificada:** run #29 (`53183417433`), commit `0697b85bd34b25593f3e99fece50e77d8ffdb98f`, Node.js 22: **43 tests, 43 PASS, 0 FAIL, 0 SKIP**. Las pruebas cubren yaw/pitch, límites, normalización, reset y conexión estática con Next v0.8.

La cámara sigue sin prueba visual real; APP-005 permanece BLOCKED por ausencia de URL de preview. Android/tacto/GPU permanecen NOT RUN.


## Iteración técnica 07 — prueba de interacción DOM en Chromium (2027-01-01)

Se añade un harness aislado `tests/browser/input-router.html` y una prueba automatizada `tests/browser/input-router.browser.mjs`. GitHub Actions instala Chromium/Playwright y ejecuta el navegador real headless sobre HTTP local. Se verifican teclado, combinación teclado+táctil, dos punteros sobre un control, cancelación de puntero, liberación de carrera y ausencia de errores JavaScript en esa página de prueba.

**CI verificada:** run #37 (`53183564577`), commit `249d9fd2fd95dcb48e374b8b63ec134214903c78`: **47 tests Node PASS** y **BROWSER PASS** en Chromium. El navegador probado ejecuta el módulo InputRouter en el harness DOM; no carga la escena Cesium ni el HTML completo Next. Por tanto, la aceptación de Next v0.8 en navegador sigue pendiente y la prueba Android/táctil real sigue NOT RUN.

La instalación de Chromium añadió varios minutos al CI. Se conserva como smoke test de interacción; no se presenta como validación visual o de rendimiento del juego.


## Iteración técnica 08 — integración de Next v0.8 en Chromium (2027-01-01)

Se añade `tests/browser/next-v08.browser.mjs`, que sirve el HTML real v0.8 por HTTP local y ejecuta Chromium con CesiumJS real. Para aislar la prueba del proveedor externo, las respuestas de los ocho tilesets ArcGIS y de las teselas OSM se simulan; Cesium crea el visor, el personaje se inicializa y se comprueban movimiento con W, botón direccional, drag-look y ausencia de excepciones JavaScript no controladas.

**CI verificada:** run #45 (`53183902989`), commit `46e016293d7ba5d3d2470f7a5afd3f72920eea13`: **47/47 tests Node PASS**, **BROWSER PASS** para InputRouter DOM y **NEXT v0.8 BROWSER PASS** para la página completa con servicios geográficos simulados.

Alcance exacto: se valida integración HTML + ES Modules + CesiumJS + avatar + movimiento + botón + cámara en Chromium headless. No se validan las URLs municipales reales, la geometría 3D real, la altura del terreno, la textura OSM real, el rendimiento con malla real ni el tacto/GPU Android. Esos puntos permanecen NOT RUN. El proyecto Vercel no está conectado; ya no bloquea el smoke test CI, que se sirve localmente dentro del runner.


## Iteración técnica 09 — parser de rejilla EGM08-REDNAP (2027-01-01)

Se añade `src/geo/egm08-rednap.js`:
- Parser ESRI ASCII Grid con cabeceras `xllcorner/yllcorner` o `xllcenter/yllcenter`, orden de filas norte-sur y validación de dimensiones.
- Muestreo bilineal de la ondulación geoidal, con rechazo explícito de puntos fuera de cobertura o celdas NODATA.
- Conversiones con convención documentada `h = H + N` y `H = h - N`.
- Función de conversión de altura ortométrica en una coordenada, que devuelve null si no hay cobertura geoidal.

Pruebas sintéticas: cabeceras corner/center, orientación, interpolación, NODATA, límites, dimensiones y signo vertical. **CI verificada:** run #53 (`53184184713`), commit `916c47ca821f22dd214b6c395fa89367e09f3655`, Node.js 22: **57/57 tests PASS**, más los dos smoke tests Chromium (InputRouter y Next v0.8).

**Límite:** no se ha incorporado la rejilla IGN real al repo ni probado este parser contra el archivo oficial completo. Tampoco se ha conectado al terreno/altura del jugador. La referencia vertical de los edificios/MDT sigue siendo bloqueo para colisiones.


## Estado vigente tras la revisión v0.9 (2027-01-01)

Las pruebas de esta revisión son **PASS en Node/Chromium con datos geográficos simulados**, no en el mapa real. La rama `main` contiene ahora solo `index.html` para Next; v0.4–v0.9 están preservadas mediante tags Git. `legacy/Game.zip` se extrajo a `legacy/Game/` sin `__pycache__` ni `.pyc` y se retiró tras verificar la extracción.

## Auditoría del paquete Legacy Game (2027-01-01)

Se ha inspeccionado `legacy/Game.zip` mediante GitHub Actions:
- ZIP original: 2.184.935 bytes, 12 entradas, CRC PASS.
- Contenía un único bytecode `Game/__pycache__/convert_madrid3d.cpython-312.pyc` (19.893 bytes). Se excluye de la extracción; no se versionan cachés Python.
- La extracción limpia conserva 11 archivos: `index.html`, `importar3d.js`, `madrid3d.js`, `malla.js`, `vuelo.js`, `museo.js`, `limpiar.js`, `convert_madrid3d.py`, `LEEME.txt` y dos bloques JSON de `madrid3d/`.
- El motor es un Legacy WebGL2 propio, con OSM/Overpass, elevación Terrarium, almacenamiento IndexedDB, importación local de edificios Multipatch, mapa, vehículos y vuelo arcade. Se conserva aislado; no se importan sus dependencias ni se mezcla con Next.
- La ruta de conversión usa triangulación de anillos y fallback por envolvente convexa que puede perder patios/entrantes; no se considera fuente de colisiones fiable sin auditoría geométrica y datum.

**Extracción completada:** `legacy/Game/` contiene 11 archivos, sin cachés Python; `legacy/Game.zip` ya no está en la rama. Se verificaron `node --check` en los seis scripts JavaScript, compilación sintáctica del conversor Python y parseo de los dos JSON (1.745 y 2.247 registros). Estas comprobaciones son estáticas; el juego Legacy no se ha ejecutado ni se ha integrado en Next.


## Consolidación de la rama y tags (2027-01-01)

GitHub Actions run #85 (`53186641885`) completó:
- **70/70 pruebas Node PASS**.
- **InputRouter BROWSER PASS**.
- **INDEX v0.9 BROWSER PASS** en Chromium headless.
- Job `consolidate-repository` **PASS**: tags v0.4–v0.9 creados, ZIP expandido sin caché y cinco HTML Next históricos retirados de la raíz.
- Árbol de `main` verificado: `index.html` es el único HTML Next en raíz; `legacy/Game.zip` no existe; no hay `__pycache__` ni `.pyc` en `legacy/Game/`.


## CI estable tras la consolidación (2027-01-01)

Tras retirar los pasos temporales de extracción del ZIP y el job de consolidación, el workflow de CI quedó reducido a la suite de pruebas del proyecto. **Run #88** (`53186924320`), commit `98607688beece88d77c7a7ec0c3251dee5ed41ad`: **70/70 Node PASS**, **InputRouter BROWSER PASS** e **INDEX v0.9 BROWSER PASS**. El smoke test sigue usando endpoints ArcGIS/OSM simulados.


## Iteración geodésica 02 — XML original del MDT (2027-01-01)

Se recuperó el XML ISO 19115 original del registro IDE de la serie `SPA_28079_SERIE_MDT_MOSAICO_ACTUALIZADO`, no solo la ficha HTML. El XML confirma EPSG:25830 como CRS horizontal y documenta la generación del TIN/COG, pero no identifica datum vertical, VCS ni transformación de alturas. No permite decidir si las cotas están en REDNAP, Alicante o son elipsoidales.

- XML original recuperado: PASS.
- Ausencia de referencia vertical en el XML recuperado: PASS como hallazgo documental.
- Inspección de tags del COG: BLOCKED (paquete no descargado en este entorno).
- Confirmación escrita del Departamento de Cartografía: NOT RUN.
- Integración del conversor con el terreno y colisiones: BLOCKED; se mantiene la regla de no inferir datum.

Contacto oficial que figura en el registro: dptocartografia@madrid.es. Próxima acción técnica: solicitar confirmación del datum y un punto de control con coordenadas, cota y reseña; en paralelo, obtener un COG accesible para inspección de GeoTIFF.


## Iteración geodésica 03 — XML del servicio y WMS (2027-01-01)

Se inspeccionó además el XML ISO 19115 del servicio `SPA_28079_SERVICIO_MDT_MOSAICO_ACTUALIZADO` y su WMS GetCapabilities. Ambos confirman EPSG:25830 como CRS horizontal y los metadatos de producción del MDT, pero no exponen VCS/datum vertical. El WMS anuncia EPSG:3857, EPSG:25830 y CRS:84 para visualización; ninguno es un datum vertical. La respuesta GetCapabilities describe mapas renderizados y no sustituye los tags internos del COG.

Estado: XML de serie PASS; XML de servicio PASS; WMS GetCapabilities PASS; datum vertical publicado en esos recursos NOT FOUND (hallazgo documental); tags COG BLOCKED; respuesta de Cartografía NOT RUN; integración terreno/colisiones BLOCKED.


## Iteración geodésica 04 — sondeo numérico WMS (2027-01-01)

Se ejecutó WMS 1.3.0 GetFeatureInfo sobre `MDT_ACTUALIZADO` en la posición de la señal IGN REDNAP 847017. La respuesta JSON devolvió `ALTITUD=644.2235717773438 m`; la reseña de la señal declara H=644.4481 m. Diferencia: -0.224528 m, dentro del RMSE Z de 0.40 m publicado por el Ayuntamiento.

Clasificación: consulta numérica WMS PASS; contraste exploratorio PASS (dentro del RMSE); datum vertical BLOCKED; validación geodésica del MDT NOT RUN. La marca puede estar sobre una estructura y no exactamente en la superficie raster; el WMS no aporta tags GeoTIFF/VCS. No se aplica offset ni se etiqueta el MDT como REDNAP.


## Iteración geodésica 05 — cuatro señales adicionales IGN (2027-01-01)

Se consultaron por WMS las señales REDNAP 847001–847004 del ramal 847 y se conservó el control 847017 anterior. Residuales MDT−H: 847001 +0.397507 m; 847002 -1.093874 m; 847003 +0.439905 m; 847004 +0.094036 m; 847017 -0.224528 m. La reseña de 847002 sitúa la marca sobre la huella del primer escalón de un paso inferior, por lo que su cota no es una muestra comparable con el terreno y se excluye de la estadística exploratoria de terreno. En los cuatro restantes: n=4, media +0.176730 m, MAE 0.288994 m y RMSE 0.320462 m. Sin embargo, 847001 y 847004 están en bordillos, 847003 en base de piedra de fuente y 847017 no tiene coincidencia marca-superficie verificada.

- Reseñas IGN 847001–847004: PASS.
- Consultas WMS GetFeatureInfo: PASS.
- Clasificación física de 847002: PASS (no comparable con terreno).
- Estadística exploratoria de cuatro señales: PASS como cálculo, NO como validación/calibración.
- Datum vertical del MDT: BLOCKED.
- Integración terreno/colisiones: BLOCKED.

No se corrige el raster ni se asume REDNAP. La muestra está concentrada en un único ramal y no constituye una red independiente de puntos de terreno despejados.


## Iteración geodésica 06 — recurso ASCII EGM08-REDNAP completo (2027-01-01)

Se abrió el endpoint oficial completo en lectura web y se verificó la cabecera de la rejilla (841 columnas × 541 filas, origen centro -9.5°/35°, paso 0.01666666°, NODATA -999). El visor expone 45.991 líneas segmentadas, suficientes para comprobar acceso de lectura al recurso, pero no se obtuvo un fichero descargable en el entorno ni un hash. No se afirma que el parser de fichero completo esté validado ni se incorporó el fichero al repo.

- Lectura web del ASCII oficial: PASS.
- Verificación de cabecera/dimensiones declaradas: PASS.
- Descarga binaria/textual completa al entorno: BLOCKED.
- SHA-256 y recuento real de celdas/NODATA: NOT RUN.
- Parser sobre rejilla completa: NOT RUN.
- Tests existentes con fixtures 2×2: mantienen el estado anterior (80/80 CI en run #107).


## Iteración geodésica 07 — rejilla EGM08-REDNAP completa verificada y versionada (2027-01-01)

Se incorporó un verificador ejecutable en CI y se descargó el ASCII oficial del IGN directamente desde su servidor. Tres ejecuciones del workflow terminaron success (runs #1–#3: `53190792007`, `53190866864`, `53190916423`). La ejecución más reciente verifica dimensiones, georreferenciación, NODATA y tres controles de Madrid, y fija la rejilla en el repositorio.

- Fichero: `data/geodesia/EGM08_REDNAP.asc` (4.094.921 bytes).
- SHA-256: `cb19d6da658d06a6f31a06c55113218bde6a0381ab995927ef55b88c3d9d5d61`.
- 841 × 541 = 454.981 celdas; NODATA=0; rango 38.772–58.118 m.
- Puerta del Sol, IFEMA y REDNAP 847017: interpolación concordante con muestras previas.
- Verificación de rejilla completa y parser real: PASS.

Nuevos archivos: `scripts/verify-egm08-rednap.mjs`, `.github/workflows/verify-egm08-rednap.yml`, `data/geodesia/EGM08_REDNAP.asc`, checksum y README de atribución IGN. La rejilla ya no requiere descarga externa para su futura integración al cliente.

El bloqueo del datum vertical del MDT municipal no cambia: los metadatos de servicio/serie no declaran VCS; no se puede asumir que sus cotas sean REDNAP. Proveedor de terreno y colisiones siguen BLOCKED.


## Iteración geodésica 08 — intento de inspección de COG municipal (2027-01-01)

Se añadieron `scripts/inspect-madrid-mdt-cog.py` y el workflow `.github/workflows/inspect-madrid-mdt-cog.yml`. GDAL se instaló correctamente, pero la descarga del ZIP COG oficial respondió HTTP 403 (485 bytes) en dos ejecuciones: run #1 `53191028226` y run #2 `53191128459`. El segundo intento añadió HTTP/1.1, User-Agent de navegador, Referer y Origin; el servidor siguió devolviendo 403. El inspector no llegó a procesar ningún GeoTIFF.

Además, el recurso de cuadrícula de distribución enlazado desde el registro ISO redirige a la página municipal de servicio no disponible. El texto de resumen de la serie menciona COG y TIN shapefile, pero la lista de recursos online solo enlaza KML de ámbito, cuadrícula de distribución y líneas de ruptura; no se encontró un enlace TIN independiente.

- Instalación GDAL en runner: PASS.
- Descarga COG desde URL pública: FAIL (HTTP 403 en dos intentos).
- Inspección tags GeoTIFF: NOT RUN (sin fichero).
- Acceso a cuadrícula de distribución: FAIL (redirección a mantenimiento).
- Datum vertical MDT: BLOCKED.
- Terreno/colisiones: BLOCKED.

Siguiente acción: conseguir enlace operativo o fichero de Cartografía y pedir confirmación expresa del datum vertical. No se altera el adaptador geoidal ni el motor.



## Iteración geodésica 09 — cargador local EGM08 y CI principal (2027-01-01)

Se añadió `src/geo/egm08-rednap-loader.js` para cargar la rejilla ya versionada desde `data/geodesia/EGM08_REDNAP.asc`, misma ruta de origen, memoizar carga concurrente y permitir reintento tras error. Cuatro tests cubren ruta, memoización, reintento y dimensiones.

GitHub Actions run #133 (`53191346335`), commit `d05ee59b5dfd931a888ebac28c17f0c6ba543499`: **84/84 Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. La prueba de navegador sigue usando tilesets simulados y no valida terreno municipal real ni Android.

El cargador no está conectado al proveedor de terreno: se mantiene bloqueado por la referencia vertical no declarada del MDT y por el HTTP 403 del ZIP COG. La rejilla geoidal completa sí está PASS y disponible en el repo.


## Iteración geodésica 10–14 — MDT02 IGN, instalación local y terreno en el juego (2027-01-01)

Se dejó de depender exclusivamente del COG municipal bloqueado por HTTP 403 y se añadió la cobertura oficial IGN PNOA MDT02 WCS (2 m, EPSG:25830). El acceso CORS directo desde Chromium está probado. Se implementaron parser multipart, transformación UTM30, fuente WCS por teselas de 1 km, codificación binaria centimétrica con gzip, almacenamiento OPFS/IndexedDB, instalador reanudable, malla ECEF y runtime.

**Datos y comprobaciones:**
- Polígono municipal oficial: 604.015 km².
- Manifiesto: 707 teselas de 1 km, 500 × 500 celdas a 2 m.
- Estimación conservadora del terreno completo: 247.450.000 bytes (~247 MB).
- Seis teselas representativas repartidas por Madrid descargadas y validadas; cero NODATA en la muestra.
- Tres teselas reales instaladas por el instalador: 3/3 PASS, 960.905 bytes comprimidos persistidos.
- Puerta del Sol: WCS H=648.227 m; EGM08 N=51.111680 m; h=699.339 m. Muestra de integración, no control independiente.
- OPFS y fallback IndexedDB: PASS.
- Primitive CesiumJS 1.148.1 con WCS real y recarga desde OPFS: PASS, run #3 `53198047080`.

**Juego integrado:**
- `index.html` importa `src/game/terrain-runtime.js`.
- El jugador obtiene altura del MDT02 y la convierte a elipsoidal; el terreno local se representa con malla ECEF y se actualiza al cambiar de tesela.
- El instalador de 707 teselas se inicia en segundo plano tras preparar la zona inicial, comprueba cuota, solicita persistencia, reanuda lo ya guardado y recomienda Wi-Fi.
- CI principal run #212 (`53198290098`): **116/116 Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.
- El test integrado de navegador usa WCS sintético y tilesets simulados; las pruebas dedicadas anteriores validan WCS y Cesium con datos reales.

**Cautelas y estado:**
- El datum REDNAP de la cobertura WCS sigue siendo una inferencia basada en la referencia altimétrica nacional (RD 1071/2007 art. 4); el metadato del servicio declara ortométrico pero no publica VCS explícito. La procedencia se registra en runtime.
- Instalación completa 707 teselas: NOT RUN; solo 3 teselas se instalaron dinámicamente.
- 21 ZIP Multipatch, edificios offline, colisiones y vehículos: NOT RUN.
- COG municipal 1 m: BLOCKED (HTTP 403); no se ha supuesto su datum.
- Android/Xiaomi y rendimiento en dispositivo: NOT RUN.


## Iteración geodésica 15 — alternativas WMS municipales y WCS deshabilitado (2027-01-01)

Se comprobaron los servicios municipales MDT_2025 y MDT_ACTUALIZADO:
- WMS GetCapabilities y GetFeatureInfo: PASS; se obtuvieron cotas en cuatro señales REDNAP.
- WCS GetCapabilities: BLOCKED por respuesta `ServiceUnavailable / Service Raster is disabled` en ambos servicios.
- GetMap `image/geotiff`: HTTP 200 y EPSG:25830, pero GDAL identifica una banda Byte Palette; es imagen coloreada, no alturas numéricas.
- GetMap `image/tiff`: ServiceException.
- ZIP municipales 2025, 2026, malla 2023 y líneas de ruptura: HTTP 403.

En cuatro controles construidos, MDT_2025 presentó media residual +0.1292 m, MAE 0.2428 m y RMSE 0.2642 m frente a H REDNAP. MDT_ACTUALIZADO: media +0.1808 m, MAE 0.2931 m, RMSE 0.3226 m. La muestra no es homogénea ni valida datum vertical; los servicios WMS no publican VCS explícito.

No se cambia la fuente de terreno del juego: el WMS municipal no proporciona un raster de elevación numérico descargable. Se mantiene IGN PNOA MDT02 WCS para la malla, con etiqueta vertical REDNAP inferida y cautela documentada.


## Iteración geodésica 16 — metadatos de producción WMS y repetición de acceso raster (2027-01-01)

Se recuperaron las capacidades completas de MDT_2025 y MDT_ACTUALIZADO. Los dos servicios declaran un paso de malla de 10 cm y error medio cuadrático en coordenada Z de 0,40 m. MDT_2025 procede del vuelo de verano de 2023 con regeneración de cuadrículas actualizadas en 2025; MDT_ACTUALIZADO combina vuelos de verano de 2023 y 2024, restitución a cota suelo y líneas de ruptura. Los CRS publicados (EPSG:3857, EPSG:25830 y CRS:84) son horizontales; no aparece VCS ni datum vertical.

La sonda `scripts/probe-madrid-mdt-wms.py`, workflow run `53198290111`, terminó success. GetFeatureInfo devolvió cuatro cotas MDT_ACTUALIZADO en señales REDNAP; las diferencias respecto a las reseñas están dentro del orden del RMSE publicado, pero no constituyen calibración ni validación del datum por la naturaleza de los puntos.

La sonda `scripts/probe-madrid-mdt-raster.py`, run `53199363267`, confirmó WCS 1.0.0, 1.1.1 y 2.0.1 respondiendo `ServiceUnavailable / Service Raster is disabled` (HTTP 200 con XML de excepción). GetMap `image/geotiff` devolvió TIFFs de 200 × 200; la primera ejecución no pudo clasificar internamente el TIFF por un error en la detección de cabecera del propio script. Se corrigió el detector (commit `1ed1e23ca27341776a99fc52f0b08f7a5f3088c9`) y la repetición está en curso: run `53199442478`, resultado de lectura GDAL pendiente.

- Metadatos de resolución/RMSE y producción: PASS.
- Ausencia de VCS en GetCapabilities: PASS como hallazgo documental.
- WCS municipal: BLOCKED (servicio raster deshabilitado).
- Clasificación numérica del GeoTIFF WMS: NOT RUN hasta finalizar la repetición corregida.
- Aplicar EGM08 al MDT municipal: BLOCKED.


## Iteración geodésica 17 — clasificación interna del GeoTIFF WMS (2027-01-01)

Se corrigió el detector de cabecera TIFF de la sonda (el primer intento no entraba en la lectura GDAL) y se añadió inspección de interpretación de banda y tabla de colores. Workflow `.github/workflows/probe-madrid-mdt-raster.yml`, run #3 `53199507781`, commit `1f529865df59fbe74a2f6a21d0a597345f9ac286`: success.

En cuatro ventanas 200 × 200 de `image/geotiff` sobre MDT_ACTUALIZADO, GDAL/rasterio confirma GTiff, EPSG:25830, resolución 0,10 m, una banda `uint8`, `colorinterp=palette` y tabla de 256 entradas. Los rangos de índices de píxel observados fueron 142–147, 147–150, 127–128 y 100–103. Por tanto, aunque el servidor entrega un TIFF georreferenciado, la banda codifica índices de color, no elevaciones en metros. No usarlo como DEM ni derivar cotas de los índices.

El WCS sigue deshabilitado (`Service Raster is disabled`) en versiones 1.0.0, 1.1.1 y 2.0.1. El WMS GetFeatureInfo sigue siendo la única salida numérica puntual comprobada, no un mecanismo para descargar una malla numérica.

- Lectura interna GeoTIFF con GDAL: PASS.
- Detección de paleta de 256 colores: PASS.
- Raster WMS utilizable como DEM: FAIL (banda paletizada, no altitudes).
- WCS municipal: BLOCKED (servicio deshabilitado).
- Fuente de terreno del juego: se mantiene IGN PNOA MDT02; sin cambios de datum ni de runtime.


## 22. Prueba de controles táctiles en Chromium móvil (2027-01-01)

Se añadió `tests/browser/index.mobile.browser.mjs` y workflow `.github/workflows/test-index-mobile.yml` con Chromium configurado como teléfono (viewport 412 × 915, deviceScaleFactor 2, isMobile y hasTouch).

Run #4 `53200011716`: PASS.
- Joystick: eventos `pointerdown/pointermove` con `pointerType=touch`; entrada X=0.697 y movimiento real del jugador (longitud −3.7034500 → −3.7034385 en el intervalo de prueba).
- Cámara: drag táctil cambia yaw.
- Botón direccional: estado activo mientras se mantiene el dedo y liberado al levantarlo.
- Joystick y panel direccional dentro del viewport; sin scroll horizontal.
- Terreno local inicializado y cero excepciones JavaScript.

Los tres primeros intentos fallaron por una aserción del test que leía `longitude/latitude` cuando la API devuelve `lon/lat`; el registro de eventos ya mostraba el joystick activo y al jugador moviéndose. Se corrigió el test y run #4 pasó. No se detectó un fallo del control táctil del juego.

**Alcance:** esto es emulación móvil en Chromium de escritorio, no prueba en Android físico. Xiaomi/Android y rendimiento real siguen NOT RUN.

CI principal run #237 `53200011887`: **116/116 Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS tras la integración de terreno.


## Iteración 16 — controles táctiles y descarga de edificios 3D (2027-01-01)

- Chromium móvil emulado, 412×915: joystick analógico, drag-look, cuatro direcciones, correr, saltar, liberación de botones y consola limpia: **PASS**, workflow #6 `53200633644`.
- CI principal run #245 `53200847370`: **116/116 Node PASS**, InputRouter BROWSER PASS, INDEX v0.9 BROWSER PASS.
- Se limitó la instrumentación de joystick/salto a `?test=1`.
- Catálogo municipal 3D actualizado inspeccionado: 5 categorías; 21 ZIP Multipatch distritales (222.38 MB publicados), más Multipatch+MDT por barrio, IFC4x3+MDT por barrio, Multipatch por manzana y OBJ por manzana (las cuatro últimas requieren selección en visor).
- Acceso desde GitHub Actions: 21/21 ZIP distritales y 4 recursos alternativos probados (I3S ciudad, I3S en construcción, shapefile 2D ID_3D y ZIP tema 01) HTTP 403 en HEAD y GET Range.
- Una sesión de navegador inició aparentemente la descarga de Moratalaz sin Access Denied, pero no se pudo verificar su finalización ni obtener el archivo. No cuenta como PASS de descarga.
- Edificios LOD2 offline: **BLOCKED**. No se ha importado ningún paquete. Android/Xiaomi: **NOT RUN**.


### Revalidación final de esta tanda

- Instrumentación del joystick/salto restringida a `?test=1`.
- Test móvil #7 `53201299130`: **PASS** (Chromium móvil emulado, 412×915; joystick, cámara, 4 direcciones, correr, saltar).
- Smoke de integración de terreno #9 `53201299113`: **PASS**.
- CI principal #250 `53201321875`: **116/116 Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.
- Sigue sin haber aceptación en Android físico/Xiaomi: **NOT RUN**.


## Iteración de datos 16 — inventario Multipatch y bloqueo de acceso HTTP (2027-01-01)

Se inspeccionó la ficha dinámica oficial de descargas del dataset 3D. La categoría `SHAPE-MULTIPACH-DISTRITOS` publica 21 ZIP por distrito; se añadió `data/buildings/multipatch-district-manifest.json` y `tests/multipatch-manifest.test.mjs`.

- Suma de tamaños publicados: 222.38 MB; no hay Content-Length confirmado. La estimación anterior de 231.56 MB sigue sin reconciliar.
- GitHub Actions HEAD + GET Range: 21/21 HTTP 403.
- Navegador stealth: Moratalaz ZIP no muestra Access Denied y parece iniciar descarga, pero el entorno no permite confirmar transferencia completa ni recuperar el archivo.
- CORS fetch desde origen externo: NOT RUN (la herramienta no ejecuta JS arbitrario en página).
- Otras categorías por barrio/manzana requieren selección en mapa y no publican enlaces de paquete. No hay I3S/SLPK en esa ficha.

Estado: inventario y enlaces PASS; descarga binaria completa NOT RUN; integración Multipatch BLOCKED. No se han alterado los edificios del motor ni se ha fingido que los ZIP están instalados.


## Iteración 17 — edificios oficiales I3S y corrección del worker geoidal (2027-01-01)

Se conecta la capa oficial `MODELADO_3D_MADRID` del Geoportal mediante `Cesium.I3SDataProvider`, manteniendo el fallback a los tilesets previos si el servicio I3S no inicializa.

La primera prueba integrada real detectó 23 fallos de teselas: el adaptador EGM96 entregaba a Cesium una proyección literal con una función `project` propia, que no puede transferirse mediante structured clone al Web Worker. Se sustituyó por `Cesium.GeographicProjection` con un elipsoide de radio `180/π`, conservando coordenadas proyectadas en grados para la rejilla global EGM96. Se endureció el smoke test para exigir cero fallos de tesela y cero errores del adaptador.

Evidencia en `main`, commit `0cd624ba6d847b1ffac33db47c2c372db01cfec8`:
- Workflow dedicado I3S #6 (`53205001096`): **PASS** con CesiumJS 1.148.1 y capa municipal oficial real.
- Workflow principal #307 (`53205001038`): **125/125 Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.
- Viewport Chromium móvil emulado: 412×915, DPR 2.
- 113 solicitudes de geometría, 36.169.260 bytes informados por Content-Length, 53 páginas de nodos y 262 eventos de tesela visible.
- **0 teselas fallidas, 0 errores del runtime I3S, 0 errores JavaScript y 0 respuestas HTTP no satisfactorias observadas**.
- Capa: `MODELADO_3D_MADRID`, una layer, referencia vertical `EGM96_height`, VCS WKID 5773, una tesela geoidal local.
- El runtime de terreno informa una tesela activa de 707 del manifiesto MDT02; la respuesta WCS y los tiles OSM del test están simulados. No se declara validación de elevación municipal real por esta prueba.

Alcance: PASS de streaming de edificios I3S oficiales en Chromium móvil emulado durante la ventana del test. No equivale a cobertura visual completa de toda la ciudad ni a aceptación en Android físico. Xiaomi/Android, GPU, RAM, temperatura y rendimiento: **NOT RUN**.

Siguiente: probar el mismo HTML en Android físico; medir memoria/FPS y estabilidad de streaming; inspeccionar cobertura de edificios por distritos y validar alturas/posicionamiento contra puntos conocidos.

## Iteración 18 — cobertura I3S multidistrito y comparación de geoides (2027-01-01)

Se corrigió el test multidistrito que no arrancaba por dos secuencias de salto de línea literales mal insertadas. Commit de corrección: `13171130004a70009e65e0b21e653b320dc527ae`.

**I3S #9 (`53208496394`) PASS**, con CesiumJS 1.148.1, Chromium móvil emulado 412×915 y DPR 2. La capa oficial `MODELADO_3D_MADRID` transmitió edificios visibles en las cinco ubicaciones muestreadas: Centro (+117 eventos), Fuencarral-El Pardo (+119), Hortaleza (+102), Villa de Vallecas (+114) y Latina (+121). Se observaron 158 solicitudes de geometría (55.605.237 bytes por Content-Length), 69 páginas de nodos, cero solicitudes I3S no satisfactorias, cero teselas fallidas y cero errores JS; WebGL 2 disponible y 105 frames renderizados. Esto valida streaming en cinco ventanas de cámara, no cobertura total de Madrid.

**Comparación EGM96 frente a EGM08-REDNAP, workflow #12 (`53208746748`) PASS.** La rejilla NGA EGM96 se descargó y cotejó con el asset versionado: 1440×721, 2.076.480 bytes, SHA-256 `3414f586fa1797039a85329b2832dc06585c7993b495690be0dc6a9b0672beeb`; el asset comprimido coincide byte a byte. En ocho puntos de control, N(EGM08-REDNAP) − N(EGM96) quedó entre −0,6126 m (Villa de Vallecas) y −0,8205 m (Fuencarral-El Pardo); Centro: −0,7058 m. Es la diferencia entre superficies de referencia geoidal, no una corrección que deba aplicarse indiscriminadamente. El MDT se convierte usando EGM08-REDNAP y los edificios I3S usando EGM96, ambos a altura elipsoidal WGS84. La referencia REDNAP del WCS continúa inferida, no declarada como VCS explícito.

**Suite principal #314 (`53208746795`) PASS:** 125/125 pruebas Node, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. En este último, Cesium real renderiza la malla ECEF y el personaje usando geoide EGM08 local; el WCS de esa prueba sigue simulado.

**Colisiones físicas siguen BLOCKED.** El bucle del jugador no tiene prueba de intersección horizontal contra edificios; el muestreo de altura del suelo no resuelve colisiones laterales. Cesium documenta `Scene.pickFromRay` como API privada y discusiones recientes describen coste y limitaciones para raycast frecuente. La ficha oficial municipal confirma que existen polígonos 2D enlazados con los objetos 3D mediante `ID_3D`; se investigará esa vía para crear colliders CPU/locales sin depender del raycast privado. Las bases de edificios todavía no se han comparado con MDT en puntos coincidentes.

Estado de aquella iteración (histórico): continuidad de cotas edificio/terreno NOT RUN; colisiones BLOCKED; Android físico/GPU/RAM/temperatura NOT RUN. La situación de colisiones se actualiza en la sección v2 posterior de este documento.


## Bloqueo de descarga de huellas 2D municipales (2027-01-01)

La ficha oficial del dataset de edificaciones indica que las 13 capas poligonales 2D incluyen `ID_3D`, identificador también presente en los objetos 3D. Se añadió `scripts/probe-building-footprints.py` y el workflow `Inspect official Madrid 2D building footprints` para descargar e inspeccionar el ZIP sin versionarlo. El workflow #1 falló con HTTP 403; tras endurecer el registro de errores, el workflow #2 (`53209249330`) terminó y emitió `status=BLOCKED`, HTTP 403 Access Denied de la CDN. No se inventan campos, conteos ni geometrías a partir de la ficha. La integración de huellas como colliders queda BLOCKED hasta disponer de una copia descargable/adjunta o un endpoint accesible.


## Iteración 19 — WCS MDT02 real, conversión EGM08 y malla ECEF (2027-01-01)

Se amplió `tests/browser/ign-mdt02-terrain-mesh.browser.mjs` para registrar la muestra WCS real, la conversión a altura elipsoidal y el rango de la tesela, evitando además un `spread` masivo sobre 250.000 muestras que había causado un fallo del test en la iteración anterior.

**Workflow Render real IGN terrain mesh #7 (`53209711097`) PASS** y **workflow Test live Madrid terrain streaming layer #7 (`53209710916`) PASS**, con Chromium headless, CesiumJS 1.148.1 y el WCS IGN real:
- Punto: lon −3.703790°, lat 40.416780°; EPSG:25830 E=440291.2888, N=4474255.1553.
- Cota ortométrica WCS: **648.227449 m**; rejilla EGM08-REDNAP: **N=51.111680 m**; altura elipsoidal calculada: **699.339129 m** (WGS84).
- Evidencia vertical del WCS: `INFERRED_FROM_NATIONAL_REFERENCE`; el servicio no publica VCS explícito.
- Tesela real 500×500, paso 2 m, 250.000 celdas válidas, rango ortométrico 634.869–668.007 m.
- Streaming de 9 teselas reales en ventana 3×3 km: 9 cargadas, 0 fallidas; segunda actualización reutiliza las 9; 9 primitivas Cesium y 333.847 bytes almacenados para la tesela central; 0 errores JS.

Suite principal #333 (`53209710962`) PASS. El WCS real ya está probado como fuente y malla en ese punto/ventana; esto no acredita cobertura de las 707 teselas, exactitud global, Android ni coincidencia de bases I3S.

### Huellas 2D y colisiones

El workflow de inspección de huellas #5 (`53209988339`) ejecutó el probe: el ZIP oficial SHP_ID3D devolvió HTTP 403 y los cinco endpoints probados (EDIFICIOS_ALTURAS, FeatureServer/MapServer de CARTOBASE_GRIS y CARTOBASE_GRIS_2023) también devolvieron HTTP 403 desde GitHub Actions. La ficha de EDIFICIOS_ALTURAS expone los campos `ID_3D`, `Z_EDIFICIO_HUELLA` y `ALTURA`, pero sus geometrías siguen sin poder consultarse desde el runner. La metadata pública indexada confirma que las capas tienen geometría poligonal, Z y campo `ID_3D`, pero no se obtuvo ninguna geometría descargable. La ingesta de huellas y los colliders siguen BLOCKED; no se ha inventado ni generado geometría de colisión.


## Iteración 20 — integración simultánea I3S + WCS real (2027-01-01)

Se creó `.github/workflows/test-madrid-i3s-real-terrain.yml` para ejecutar el test I3S multidistrito sin interceptar el WCS. **Workflow #1 (`53210144390`) PASS** y suite principal #343 (`53210144454`) PASS.

La misma instancia CesiumJS 1.148.1 / Chromium móvil emulado 412×915 DPR2 cargó la capa oficial `MODELADO_3D_MADRID` y el MDT02 WCS real:
- WCS IGN: una petición GetCoverage HTTP 200; runtime terrain listo, 1 tesela activa de 707 en manifiesto.
- Jugador: groundHeight reportado 700,1 m elipsoidales en lon −3.70345°, lat 40.41695°.
- I3S: 44 teselas cargadas, 898 eventos de tesela visible, 141 solicitudes de geometría (48.709.252 bytes por Content-Length), 70 páginas de nodos, 0 teselas fallidas y 0 errores del proveedor.
- Cinco ventanas de cámara: Centro +115 eventos; Fuencarral-El Pardo +90; Hortaleza +97; Villa de Vallecas +97; Latina +83.
- Cero respuestas I3S no satisfactorias, cero errores JavaScript, WebGL 2 disponible y 102 frames renderizados.

Esto valida que los dos orígenes reales conviven en la misma escena y que el jugador recibe altura desde el terreno real. No prueba que la base de un edificio coincida con el MDT: el jugador estaba en una coordenada y no se extrajo una base I3S en ese mismo XY. El VCS del WCS continúa inferido. Android físico y rendimiento GPU siguen NOT RUN. La colisión real se actualiza en la sección v2 posterior.


## Iteración técnica 2027-01-01 — huellas y colisionadores municipales

Se recuperaron desde la Biblioteca los ZIP oficiales `EDIFICACIONES_CONSTRUCCIONES_2D_P.zip` y `ALTURAS_EDIFICIOS.ZIP`. Ambos pasan integridad ZIP. La capa `01_EDIFICIO_P` contiene 153.123 huellas PolygonZ EPSG:25830. La capa ALTURAS contiene 492.776 registros y 131.991 ID_3D únicos; 130.611 enlazan con huellas y 22.512 huellas carecen de altura enlazada.

El XML de linaje confirma que ALTURAS se creó mediante unión espacial de polígonos de cambio de altura con huellas: `Z_HUELLA` procede de `ZMINIMA` y `ALTURA = Z_CAMB_ALT - Z_HUELLA`. La altura es relativa; no se asigna un datum absoluto no documentado. La geometría completa de `01_EDIFICIO_P` se conserva como contorno horizontal; los polígonos de cambio de altura pueden ser parciales. El primer esquema de colisión usa la altura relativa máxima por ID y deja la base vertical para el terreno local.

Se añadieron:
- `scripts/build-building-colliders.py`: generador de teselas gzip de 1 km, coordenadas EPSG:25830 cuantizadas al centímetro y anillos delta-coded.
- `src/game/building-colliders.js`: runtime CPU independiente de Cesium con carga diferida, caché LRU, holes/multipartes, radio de colisión y estado `not-loaded` explícito.
- Pruebas Node para gzip, puntos dentro/fuera, holes, multipartes, altura mínima, teselas vacías, caché/errores y disposición.
- Prueba Python del generador con shapefiles sintéticos.
- `tests/browser/building-terrain-alignment.browser.mjs`: cinco controles de edificio frente al WCS MDT02 real.

Evidencia:
- Workflow de alineación #2 `53212510532`: cinco muestras WCS reales satisfactorias. Diferencia `MDT02 ortométrica - Z_HUELLA` entre +0,305 m y +1,849 m; el VCS sigue marcado `INFERRED_FROM_NATIONAL_REFERENCE`, no confirmado explícitamente.
- Workflow del generador #2 `53212680651`: prueba de fixture Python PASS.
- Suite principal #366 `53213175502`: 133/133 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS; incluye prueba de expulsión LRU de teselas.
- Ejecución exploratoria inicial v1 sobre los ZIP reales (histórica, supersedida por v2): 473 teselas ocupadas, 136.567 copias, 154.405 anillos, 2.481.585 vértices y 10.973.276 bytes comprimidos.

**Límites actuales:** el paquete v2 real se generó y verificó localmente (497 teselas, 12.641.691 bytes), incluyendo las 22.512 huellas sin `ALTURA` mediante un fallback `Z_superior - MDT02 - 4 m` marcado INFERRED. El runtime ya está conectado al movimiento detrás de `?collisions=1` y pasa pruebas sintéticas en Chromium. El archivo `data/buildings/colliders-v2.pack` todavía no está publicado en el repositorio; la colisión jugable con edificios municipales reales sigue **NOT RUN**. Android físico sigue **NOT RUN**.


### Integración inicial del runtime CPU con el jugador (2027-01-01)

Se conectó `src/game/building-colliders.js` al bucle de movimiento de `index.html` mediante la opción de desarrollo `?collisions=1`. El jugador precarga su tesela inicial; el movimiento candidato se comprueba contra las huellas CPU y se detiene si intersecta una construcción. Si una tesela necesaria no está cargada, el movimiento espera a la carga. Si el manifiesto inicial falla, la opción queda fail-closed. La función `getBuildingCollidersState()` permite inspeccionar el estado en pruebas.

- Workflow browser #2 `53213507843` PASS: en Chromium se carga una tesela gzip sintética y el bucle real del jugador detiene el movimiento al entrar en una huella de 20 m de altura.
- Suite principal #378 `53213507788` PASS: 133/133 Node, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.
- Workflow móvil emulado #17 `53213507824`, integración terreno #13 `53213507825` e I3S+MDT02 real #3 `53213507810`: PASS.

El flag `?collisions=1` sigue optativo. La prueba browser #18 `53216382944` PASS: el paquete se genera con el builder Python del repositorio desde shapefiles PolygonZ de fixture; Chromium móvil emulado 412×915/DPR2 registra el joystick táctil, el fallback topZ-terreno bloquea el movimiento y la ausencia del paquete aplica fail-closed. La prueba WCS ampliada #8 `53214574391` PASS: 40/40 controles reales, 20 emparejados y 20 no emparejados. El paquete municipal real v2 (497 teselas) está generado y estructuralmente verificado en el entorno de trabajo, pero no se ha añadido al repositorio; por eso `COLL-001` (colisión jugable con datos municipales reales) permanece **NOT RUN**. Android físico sigue **NOT RUN**.


La suite principal tras el runtime de paquete v2 terminó PASS: run #416 `53215512654`, 136/136 Node, 0 FAIL, 0 SKIP; InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. La prueba específica de colisionadores browser #15 `53215401205` también PASS.

Microbenchmark CPU local de la tesela municipal más densa (`443_4471`, 2.764 huellas): 5.000 consultas, media 0,025 ms y p95 0,0354 ms en Node.js/Linux (**PASS local**). No es una prueba de Android; Xiaomi, rendimiento del bucle completo, GPU y temperatura siguen **NOT RUN**.


## Actualización vigente — paquete municipal de colisiones publicado (2027-01-02)

El usuario ha incorporado data/buildings/colliders-v2.pack a main. El blob publicado se verificó en GitHub: 12.641.691 bytes, cabecera MDCOLV2, versión 2, EPSG:25830, 497 teselas, 153.123 huellas únicas (130.611 con ALTURA relativa y 22.512 con fallback topZ-terreno inferido). El workflow builder 53217213376 ejecutó el verificador sobre el archivo publicado y devolvió **PASS** con esos recuentos.

Se añadió una prueba específica tests/browser/building-colliders-real-pack.browser.mjs, integrada en .github/workflows/test-building-colliders-browser.yml. **Workflow browser 53217570277 PASS** en Chromium móvil emulado 412×915/DPR2: cargó el paquete real desde el repositorio y consultó dos controles municipales:
- ID_3D 10076933, tesela 440_4474: blocked, altura 2,93 m, fuente ALTURA_RELATIVE.
- ID_3D 10148193, tesela 426_4489: blocked, altura inferida 28,157 m usando una cota MDT02 de prueba 650,123 m, fuente TOPZ_TERRAIN_INFERRED.

La misma ejecución volvió a pasar la prueba del bucle del jugador con fixture sintético, incluyendo joystick táctil y fail-closed. **Suite principal 53217570309 PASS:** 136/136 pruebas Node, 0 fallos, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.

**No confundir los alcances:** el paquete municipal real ya está publicado y su runtime pasa consultas de dos huellas reales en Chromium; la prueba del movimiento del jugador continúa siendo sintética. **COLL-001 (colisión jugable del jugador contra edificios municipales reales) permanece NOT RUN** hasta probar el bucle en las coordenadas de edificios reales con terreno coherente. Android físico/Xiaomi, rendimiento real, GPU, RAM y temperatura permanecen **NOT RUN**.

Siguiente: preparar una prueba integrada que coloque el jugador en una huella municipal de control, muestree MDT02 en esa misma posición y compruebe que el movimiento queda bloqueado; después validar cobertura y teselas adyacentes. No iniciar vehículos hasta cerrar esta aceptación.


## Estado vigente — aceptación integrada de colisión municipal (2027-01-02)

**Referencia vigente:** commit `12ee0594dbebfd2de74a14ef5e6b1bdee7565da5`, rama `main`. Esta sección supersede las filas históricas anteriores que todavía indicaban COLL-001 como NOT RUN/BLOCKED.

### Resultado de aceptación integrada

**COLL-001 — PASS (Chromium móvil emulado + IGN MDT02 WCS real + paquete municipal real).**

Workflow de colisión #25 `53219235871`, job `player-collision`, ejecutó `tests/browser/building-colliders-real-player.browser.mjs` contra `data/buildings/colliders-v2.pack` (12.641.691 bytes, 497 teselas, 153.123 huellas). El test cargó MDT02 real de 2 m desde el WCS del IGN: dos peticiones HTTP 200 para las teselas de control. La respuesta se obtuvo del WCS real; Playwright solo añadió la cabecera CORS para que Chromium pudiera consumirla. Rejilla EGM08-REDNAP local aplicada para la altura elipsoidal. Entorno Chromium 412×915, DPR 2, táctil emulado.

Controles ejecutados en el bucle real `tick()` del juego:
- Edificio con altura enlazada, ID_3D `10076933`, tesela `440_4474`: terreno ortométrico 653,545077 m; elipsoidal 704,656107 m; ALTURA relativa 2,93 m. El jugador se detuvo con desplazamiento de 0,465 m, velocidad final 0 y `lastBlockedBuildingId=10076933`. Fuente `ALTURA_RELATIVE`.
- Edificio sin ALTURA enlazada, ID_3D `10058541`, tesela `447_4470`: terreno ortométrico 639,687180 m; elipsoidal 690,806882 m; `topZ` 659,79 m. Con margen conservador de 4 m, altura inferida ≈16,103 m. El jugador se detuvo con desplazamiento de 0,310 m, velocidad final 0 y `lastBlockedBuildingId=10058541`. Fuente `TOPZ_TERRAIN_INFERRED`.

La prueba no sustituye aceptación en Android físico. La etiqueta vertical REDNAP del WCS continúa **INFERRED**, porque el servicio no publica un VCS explícito.

### Diagnósticos que ajustaron la prueba

- Los intentos iniciales `53218418947` y `53218664046` llegaron a demostrar que el jugador se detenía en el ID `10076933`; fallaba la aserción del test por convertir grados directamente a metros sin pasar a radianes. Corregido el cálculo.
- El control fallback `10148193` no era adecuado como control positivo: MDT02 real H=682,216 m y topZ=682,28 m, por lo que el fallback calculado no supera la altura del avatar. El motor hizo bien en no bloquearlo.
- El control `10058541` se eligió a partir de la calibración WCS real previa. La primera aproximación usó el máximo del bbox, que no coincidía con el borde local del polígono en ese easting; se corrigió el punto de inicio usando la intersección real del contorno. El test final confirma bloqueo.

### CI posterior

- Workflow de colisiones #25 `53219235871`: **PASS**, incluidas la prueba sintética del bucle, consultas del paquete real y aceptación integrada de ambos edificios.
- Suite principal `53219015899`: **136/136 Node PASS**, 0 fallos; InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.

### Estado de las fases

| Fase | Estado vigente | Pendiente |
|---|---|---|
| Base Next v0.9 | PASS en CI Chromium | Aceptación Android |
| Terreno MDT02 real | PASS en WCS/Chromium | Cobertura/continuidad amplia y datum explícito |
| Edificios I3S | PASS en cinco zonas | Recorrido de cobertura municipal completa |
| Colliders CPU municipales | PASS con paquete real | Más controles y bordes de tesela |
| Movimiento del jugador contra edificios reales | PASS en dos controles y dos teselas | Cobertura amplia, esquinas/holes y teselas vecinas |
| Android físico/Xiaomi | NOT RUN | Build y prueba en dispositivo |
| Vehículos | NOT RUN | No iniciar hasta cerrar aceptación a pie/terreno |

**Estimación revisada:** quedan aproximadamente 3–4 iteraciones para cerrar el núcleo explorable a pie antes de vehículos: (1) ampliar controles y límites/teselas, (2) estabilidad conjunta de streaming, cámara y jugador, (3) optimización y regresiones, (4) aceptación compacta en Android. El margen sigue siendo 3–5 según hallazgos del dispositivo. Esta estimación no incluye el desarrollo posterior de vehículos, vuelo, mundo vivo ni persistencia/instalador.


## Iteración 2027-01-02 — topología real y continuidad entre teselas de colisión

Se añade `tests/building-colliders-real-topology.test.mjs`, que abre el paquete municipal MDCOLV2 publicado, descomprime las 497 teselas y ejecuta el runtime CPU contra geometrías municipales reales.

**Workflow específico de colisiones #28 (`53220800484`): PASS.**
- 153.123 huellas únicas; 6.384 ID_3D aparecen repartidos en más de una tesela.
- Cruce real de límite: ID_3D `10047265`, límite E=430.000 m, N=4.480.617,69 m. El runtime devuelve `blocked` para el mismo edificio en las teselas `429_4480` y `430_4480`.
- Hueco real: ID_3D `10044904`, punto E=429.404,84 m, N=4.479.941,49 m. El runtime devuelve `clear`, evitando una colisión falsa dentro del hueco.
- Se mantienen PASS los dos controles anteriores de movimiento del jugador: ID_3D `10076933` con ALTURA relativa y `10058541` con fallback topZ-terreno; ambos usan WCS IGN MDT02 real HTTP 200 y terminan con velocidad del jugador igual a cero.

**CI principal #469 (`53220800406`): PASS**, 137/137 pruebas Node, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. La prueba topológica valida runtime/paquete, no un recorrido físico continuo del jugador por todos los límites. Multipartes, esquinas y cobertura completa siguen pendientes de controles adicionales. Android físico/Xiaomi y rendimiento Android permanecen **NOT RUN**.


## Iteración 2027-01-02 — límites en ambos ejes y diagnóstico de multipartes

Se amplía `tests/building-colliders-real-topology.test.mjs` para buscar controles reales a ambos lados de los límites verticales y horizontales de las teselas, además de conservar las comprobaciones de huecos.

**Workflow específico de colisiones #30 (`53221529736`): PASS.**
- Límite vertical: ID_3D `10047265`, E=430.000 m, N=4.480.617,69 m; bloqueo en `429_4480` y `430_4480`.
- Límite horizontal: ID_3D `10045042`, N=4.480.000 m, E=429.503,46 m; bloqueo en `429_4479` y `429_4480`.
- Hueco interior: ID_3D `10044904`, E=429.404,84 m, N=4.479.941,49 m; resultado `clear`.
- El paquete contiene 6.384 huellas presentes en más de una tesela, de 153.123 huellas únicas.

La búsqueda heurística no encontró una huella real con dos partes exteriores independientes que pudiera servir como control multipartes colisionable (`realMultipartChecks=0`). Esto se registra como **NOT RUN**, no como ausencia demostrada de multipartes en el dataset. Las pruebas unitarias sintéticas de multipartes siguen cubriendo el algoritmo, pero la aceptación con una geometría municipal multipartes real queda pendiente.

La primera versión de esta ampliación falló porque exigía que existiera un control multipartes real; se retiró esa suposición y el test ahora informa explícitamente la cobertura no encontrada. No fue un fallo del runtime de colisiones. **Suite principal #474 (`53221529725`): PASS, 137/137 Node, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.** Workflow específico #30: PASS.


## Iteración 2027-01-02 — integración simultánea I3S + MDT02 + colisiones

Se añade `tests/browser/madrid-real-world-collision.browser.mjs` al workflow específico. La prueba abre Next v0.9 con `?test=1&i3s=1&collisions=1` y usa en la misma sesión:
- I3S oficial `MODELADO_3D_MADRID` servido por el Geoportal.
- WCS IGN MDT02 real de 2 m (la prueba solo añade CORS mediante Playwright; no sintetiza el cuerpo).
- Paquete municipal real `data/buildings/colliders-v2.pack` de 12.641.691 bytes y 497 teselas.

**Workflow específico de colisiones #32 (`53222245755`): PASS**, Chromium móvil emulado 412×915 DPR2:
- 266 solicitudes I3S; 196 de geometría, 67.334.509 bytes por Content-Length y 69 páginas de nodos.
- 1.050 eventos de tesela visible; cero teselas I3S fallidas y cero errores JavaScript.
- Dos solicitudes WCS reales, ambas HTTP 200.
- Centro, ID_3D `10076933`: ALTURA relativa 2,93 m; el jugador se detiene tras 0,465 m, velocidad final 0 y bloqueo registrado para ese ID.
- Vallecas, ID_3D `10058541`: fallback topZ-terreno inferido; el jugador se detiene tras 0,310 m, velocidad final 0 y bloqueo registrado para ese ID.
- En ambos controles el I3S permanece `ready`; el segundo control registra 1.050 eventos visibles.

La primera ejecución conjunta no registró el ID de bloqueo esperado en el control Centro. Se ajustó el harness para confirmar que la entrada `forward` estaba activa y ampliar la ventana de observación a 1,4 s; la repetición pasó. No se modificó el motor para obtener ese resultado.

**Suite principal #479 (`53222245746`): PASS**, 137/137 Node, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. Android físico/Xiaomi, rendimiento real y cobertura completa municipal siguen **NOT RUN**.


## Iteración 2027-01-02 — estabilidad multidistrito con las tres fuentes reales

Se amplía `tests/browser/madrid-real-world-collision.browser.mjs` para desplazar cámara y jugador por cinco distritos en una sola sesión con I3S, WCS y colisionadores activos. Además de los dos controles de colisión del Centro y Vallecas, se recorren Fuencarral-El Pardo, Hortaleza y Latina; en cada zona se muestrea MDT02 y se carga la tesela municipal correspondiente.

**Workflow específico de colisiones #33 (`53222888099`): PASS**, Chromium móvil emulado 412×915 DPR2:
- 5/5 solicitudes WCS registradas HTTP 200.
- 5 teselas de colisión distintas cargadas: `440_4474` (Centro), `447_4470` (Vallecas), `434_4484` (Fuencarral-El Pardo), `446_4479` (Hortaleza) y `435_4471` (Latina).
- I3S: 365 solicitudes; 276 solicitudes de geometría, 94.005.811 bytes por Content-Length y 88 páginas de nodos.
- Eventos de visibilidad I3S: 115 en Centro, 61 en Vallecas y 43/64/65 en los tres distritos adicionales. Total observado al final: 2.139 eventos visibles acumulados.
- Cero teselas I3S fallidas y cero errores JavaScript.
- Los controles de jugador siguen bloqueando ID_3D `10076933` tras 0,465 m e ID_3D `10058541` tras 0,310 m; velocidad final cero en ambos.

**Suite principal #482 (`53222888106`): PASS**, 137/137 Node, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. Esto valida continuidad de carga entre cinco ventanas de cámara/distritos en Chromium; no es un recorrido continuo por toda la ciudad ni una prueba de Android físico. Rendimiento Android y cobertura total municipal permanecen **NOT RUN**.


## Iteración 2027-01-02 — geometría real de cubiertas y corrección de asociación espacial

Se inspeccionaron de nuevo los dos ZIP municipales originales desde Biblioteca. La capa `ALTURAS_EDIFICIOS` contiene 492.776 polígonos de cambio de altura, 131.991 `ID_3D` distintos; 88.871 IDs tienen más de un valor de altura y 60.074 tienen tres o más niveles distintos. No son simplemente techos planos: son parches geométricos con cotas diferentes.

**Hallazgo que cambia la estrategia:** el XML de linaje confirma que `ID_3D` procede de una unión espacial `INTERSECT` uno-a-uno. En una muestra reproducible de 80 polígonos elegidos de toda la capa, 27 tenían un ID que no correspondía a la huella que contenía geométricamente el polígono; en los 27 casos, otra huella cubría el polígono completo. Es una muestra diagnóstica, no una estimación estadística de toda la ciudad. No debe usarse el ID de esa capa como única clave de asignación.

Se añade un pipeline independiente para cubiertas:
- `scripts/build-building-roof-surfaces.py` indexa las 153.123 huellas con Shapely STRtree, asigna cada parche por solape geométrico real, exige cobertura mínima del 95%, rechaza candidatos secundarios con solape significativo y recorta el parche a la huella ganadora.
- Conserva `Z_CAMB_ALT` como elevación de origen y el ID de origen solo como diagnóstico. No declara datum vertical oficial: la altura sobre el terreno se calcula contra MDT02 y se etiqueta **INFERRED**.
- `src/game/building-roofs.js` es un sampler local de solo lectura, con carga por tesela/LRU, huecos no transitables, margen de seguridad de 0,34 m y rechazo si falta la muestra MDT02 o la diferencia vertical no es positiva. No activa todavía escalada ni movimiento por cubiertas.
- El paquete `MDROOF1` se mantiene separado de `MDCOLV2`; no se ha cambiado el bucle del jugador ni la colisión actual.

**Workflow específico de cubiertas #1 (`53226237337`): PASS.** El fixture PolygonZ comprobó 5 parches: 3 reasignados a la huella geométricamente correcta y recortados, 1 ambiguo rechazado y 1 sin huella rechazado. El runtime pasó 6/6 pruebas: muestreo vertical, huecos, bordes, falta de terreno, estado de tesela y cabecera inválida.

**Limitación importante:** el paquete actual MDCOLV2 v2 se generó asociando ALTURA por ID_3D sin esta corrección geométrica. Aunque sus dos controles jugables y las cinco zonas de integración siguen pasando, la asignación de alturas del conjunto completo no está aceptada para toda la ciudad. Hay que regenerar también la altura de paredes a partir de la relación espacial corregida antes de darla por definitiva. La escalada y el paseo por cubiertas permanecen **NOT RUN**.


### Resultado de generación completa y contraste WCS de cubiertas

La generación completa de MDROOF1 se ejecutó localmente con los dos ZIP municipales recuperados de Biblioteca y el builder comprometido. El verificador independiente `scripts/verify-building-roof-surfaces-pack.py` terminó **PASS** sobre el archivo completo:

- 31.320.598 bytes; 473 teselas de 1 km.
- 492.776 polígonos de origen: 490.762 aceptados, 21 ambiguos descartados, 1.993 sin huella y 0 geometrías inválidas.
- 172.209 parches (35,1% de los aceptados) se reasignaron a otra huella por geometría en vez de conservar el ID de la unión espacial.
- 151.425 edificios con al menos un parche; 490.762 piezas únicas, 502.477 copias de tesela, 523.545 anillos y 6.361.228 vértices.
- El runtime leyó una tesela del paquete real y devolvió una superficie válida en un punto interior de un parche. Ese smoke local usó una altura de terreno de prueba; no se contabiliza como calibración vertical real.

**Workflow WCS de cubiertas #1 (`53226881185`): PASS.** Cinco parches interiores reales, uno por distrito, se contrastaron con MDT02 WCS real (HTTP 200): Centro 32,066 m; Fuencarral-El Pardo 5,507 m; Hortaleza 28,192 m; Villa de Vallecas 17,085 m; Latina 7,372 m de diferencia entre `Z_CAMB_ALT` y terreno. Los cinco resultados son plausibles y superiores a 1,65 m. Esto calibra plausibilidad, no convierte el VCS de `Z_CAMB_ALT` en explícito: permanece **INFERRED**.

El archivo MDROOF1 de 31,3 MB se ha generado y verificado en el entorno de trabajo, pero todavía no está publicado en `data/buildings/` del repositorio. La escalada y el paseo del jugador por cubiertas siguen **NOT RUN**.


## Publicación web (2027-01-02)

- GitHub Pages habilitado automáticamente por el workflow oficial con permisos `pages: write` y `id-token: write`.
- URL pública: https://c4rp3di.github.io/Madrid-abierto/
- Workflow de despliegue #2: [53228518521](https://github.com/c4rp3di/Madrid-abierto/actions/runs/53228518521), commit `f1e03e4ea21e2f06e153bb28817d613c4965921b`: **PASS**. Configuración de Pages, subida del artefacto estático (15.446.979 bytes) y despliegue confirmados; GitHub reportó `success` y devolvió la URL anterior.
- Publicación configurada para actualizarse en cambios de `index.html`, `src/**` y `data/**` en `main`, además de ejecución manual.


## Aceptación Android real y finalización de instalación MDT02 (2027-01-02)

El usuario aportó un diagnóstico nuevo capturado en el Xiaomi 23078PND5G (Android 15, WebView/Chromium 159, viewport 406×727, DPR 3) mientras ejecutaba la URL pública de GitHub Pages.

**Android físico — runtime inicial y streaming: PASS.**
- `gameplay.ready=true` en modo third-person-walking; WebGL 2.0 / OpenGL ES 3.0 disponible.
- Terreno listo: 9 teselas activas de la zona actual; el manifiesto municipal conserva 707 teselas y unos 247,45 MB estimados.
- I3S oficial `MODELADO_3D_MADRID` listo, CRS vertical declarado `EGM96_height` / WKID 5773; 234 teselas cargadas, 88 descargadas, 0 fallidas y sin errores. `tilesVisible=224583` es un contador acumulado de eventos `tileVisible`, no 224.583 teselas únicas.
- Se registran 7.734 frames. El jugador se encuentra en latitud 40.417036, longitud -3.703094, con cota ortométrica 649,66 m y elipsoidal 700,8 m. La cámara informa 703,7 m; estos valores corresponden a posiciones/alturas distintas y no son por sí solos una prueba de alineación de edificios.

**Instalación offline MDT02 — PASS en ejecución Android real.** El último evento confirma 707/707 teselas procesadas, 698 descargadas durante esta ejecución y 0 fallidas. El instalador inspecciona las claves existentes antes de descargar; por diferencia, 9 teselas ya estaban almacenadas y se omitieron. La implementación persiste teselas en OPFS cuando está disponible y usa IndexedDB como alternativa. El informe no identifica qué backend eligió este dispositivo, ni incluye una prueba de recarga sin conexión; la persistencia tras reinicio/uso offline sigue **NOT RUN**.

El estado `totals` del diagnóstico muestra contadores cero que son distintos de `buildings` y `terrain`; no deben interpretarse como ausencia de carga. La telemetría específica de I3S y los eventos de instalación sí registran actividad.

**Suite principal #514 (`53229166672`): PASS.** Job `node-tests` completado con éxito: pruebas unitarias/integración, browser interaction smoke test e INDEX v0.9 browser integration smoke test, todos completados sin fallos.

**Pendiente de aceptación geoespacial:** la prueba Android confirma ejecución, streaming I3S y preparación/instalación MDT02, pero no mide bases de edificios reales contra MDT02 en las mismas coordenadas. La asignación general de alturas de `MDCOLV2` sigue pendiente de regeneración geométrica; VCS de WCS MDT02 continúa INFERRED. La prueba Android de colisión jugable, rendimiento sostenido, cierre/reapertura y funcionamiento offline real no se consideran completados por este diagnóstico.


## Control de alineación de edificios con MDT02 real (2027-01-02)

Se reforzó `tests/browser/building-terrain-alignment.browser.mjs` para que la comprobación no se limite a muestrear 40 puntos: exige que los 20 controles con `ALTURA` municipal enlazada tengan un residuo absoluto máximo de 4,0 m entre `(Z_CAMB_ALT - MDT02)` y `ALTURA`. También informa el promedio absoluto.

**Workflow específico #9 (`53229964439`): PASS.** Ejecutado en Chromium headless con 40 controles de cinco distritos, WCS IGN MDT02 real y rejilla local EGM08-REDNAP; 40/40 muestras correctas, sin errores JavaScript.
- 20 controles emparejados: residuo absoluto máximo **3,720 m**; media absoluta **1,310 m**; umbral máximo **4,0 m**.
- 20 controles sin ALTURA enlazada: muestreados y registrados como controles de diagnóstico; no se usan para la aserción de residuo de ALTURA.
- Fuente vertical WCS reportada como `ORTHOMETRIC_EGM08_REDNAP`, con evidencia `INFERRED_FROM_NATIONAL_REFERENCE`; el test no convierte esa inferencia en declaración oficial explícita.

**Alcance:** esta prueba confirma coherencia vertical de una muestra de 20 registros emparejados en cinco distritos. No demuestra que todos los IDs de `ALTURAS_EDIFICIOS` estén asignados a su huella correcta, ni que todas las bases I3S coincidan con el MDT02. El paquete MDCOLV2 publicado continúa necesitando auditoría de procedencia/reconstrucción completa con los dos ZIP originales; no se declara regenerado en esta iteración. La prueba Android física de colisiones sigue pendiente.

El commit de código de la prueba es `9b434ce2d173a33099f2425b0c92316948ca8cbd`. El resultado del workflow específico está disponible en https://github.com/c4rp3di/Madrid-abierto/actions/runs/53229964439.

**Suite principal #517 (`53229964501`): PASS.** Unitarias/integración, browser interaction smoke test e INDEX v0.9 browser integration smoke test completados con éxito sobre el commit `9b434ce2d173a33099f2425b0c92316948ca8cbd`.


## Regeneración local del paquete MDCOLV2 con los ZIP municipales originales (2027-01-02)

Se recuperaron desde la Biblioteca los dos ZIP originales aportados por el usuario y se ejecutó el builder actual `scripts/build-building-colliders.py` sobre ambos archivos completos. Esta regeneración se hizo en el entorno de trabajo; el binario resultante aún no se ha sustituido en el repositorio ni publicado en Pages.

**Builder sobre datos completos — PASS local.**
- Huellas `01_EDIFICIO_P`: 153.123; registros `ALTURAS_EDIFICIOS`: 492.776; IDs de altura: 131.991.
- Parches asignados por solape geométrico: 490.762; 318.553 conservan `ID_3D` coincidente y pueden aportar `ALTURA`; 172.209 se reasignan geométricamente a otra huella y no contaminan su altura relativa.
- 21 parches ambiguos rechazados; 1.993 sin huella; 0 registros con inconsistencia aritmética `ALTURA != Z_CAMB_ALT - Z_HUELLA`; 0 geometrías de huella inválidas.
- Resultado: 497 teselas; 159.734 copias de huella; 101.252 edificios con `ALTURA` coincidente y 51.871 con altura relativa de fallback.
- Paquete generado: 12.574.135 bytes; SHA-256 `620962da43319fbccc79afe2497cab7ee554f4b5b54aa25c97a4236c5d7f84b5`.
- Huellas ZIP SHA-256 `fcb20624076c5ba6fba2b62ac671da114276b33b4692b5534c349580634b6a12`; alturas ZIP SHA-256 `6059d4e9c5bfe7515ef22df0095af4fd3fdc21cfebe9a9407cc01d2c935169f0`.
- Verificación local adicional: 497 bloques gzip y sus offsets consecutivos; 153.123 IDs únicos; 178.030 anillos y 2.727.389 vértices únicos dentro de sus bounding boxes; 0 bytes sobrantes/faltantes.

**Cambio importante frente al paquete actualmente publicado:** la última verificación del `colliders-v2.pack` del repositorio registró 130.611 huellas con altura relativa y 22.512 de fallback. La regeneración actual produce 101.252 y 51.871 respectivamente. Por tanto, el paquete publicado no corresponde a esta nueva asignación geométrica y no debe darse por actualizado solo porque el builder y sus fixtures pasen.

**Estado de distribución:** el paquete nuevo está generado y verificado localmente, pero **NOT PUBLISHED** en `data/buildings/colliders-v2.pack`. La sustitución del binario de 12,57 MB y la aceptación topológica/colisión sobre ese binario quedan pendientes. No se ha modificado el paquete activo del juego ni se ha desplegado un cambio de colisiones.

**Suite principal #520 (`53230893400`): PASS.** La suite Node y ambos smoke tests de navegador (interacción e INDEX v0.9) finalizaron correctamente sobre el commit `79a33457ebb0920ce0d2531de5af4ca5d9a14d62`. Este resultado valida la documentación y el estado del repositorio; no publica el paquete binario local.


## Diagnóstico visual de I3S y experimentos controlados (2027-01-02, 03:36 UTC)

- Inspección humana de los 10 PNG descargados de los artefactos `madrid-i3s-captures` (workflow #13, run `53241231546`) y `madrid-i3s-real-terrain-captures` (workflow #9, run `53241235703`): Centro, Fuencarral-El Pardo, Hortaleza, Villa de Vallecas y Latina. En las diez capturas, la capa de edificios aparece como grandes superficies/siluetas casi negras, mientras el terreno y el avatar son visibles. **FAIL visual confirmado** en Chromium móvil emulado. Las pruebas de carga previas no detectaban esta regresión porque solo verificaban tiles visibles y solicitudes correctas.
- Captura de Centro: `madrid-i3s-centro.png`, 824x1830, evidencia de geometría I3S presente pero visualmente demasiado oscura. La misma anomalía se repite en los cinco distritos y con terreno WCS real. No se ha aislado todavía si el origen es normales/materiales/simbología/iluminación o un efecto de encuadre/renderer; no se ha aplicado corrección de producción.
- Se añadieron conmutadores exclusivamente para TEST_MODE en `index.html` y parámetros de `createBuildingsRuntime`: `normals=1` activa `calculateNormals`; `no-symbology=1` desactiva `applySymbology`; `directional-light=1` sustituye la luz de escena por una direccional de diagnóstico. El comportamiento normal de producción mantiene los valores anteriores (simbología activa, cálculo de normales desactivado, iluminación sin override).
- Se creó `.github/workflows/test-madrid-i3s-visual-diagnostic.yml` con matriz baseline/normals/no-symbology/directional-light y capturas reales en los cinco distritos. Runs #1 (`53242283128`), #2 (`53242297405`), #3 (`53242306382`) y #4 (`53242313786`) fueron lanzados; los jobs estaban aún `in_progress` o `queued` al redactar esta entrada. No hay conclusión de experimento todavía. No interpretar el test como PASS visual hasta comparar los PNG.
- Cesium documenta `calculateNormals` como generador de normales planas para geometría I3S que no las incluya, y `applySymbology` como aplicación de simbología I3S. Esto justifica probar ambas variables aisladas, pero no demuestra que sean la causa en el dataset municipal. Referencia: https://cesium.com/learn/cesiumjs/ref-doc/I3SDataProvider.html
- Los artefactos originales permanecen disponibles hasta 2027-01-09: `madrid-i3s-captures` ID `18443240318`, `madrid-i3s-real-terrain-captures` ID `18442586844`. Los cinco distritos de ambas ejecuciones pasaron los asserts de carga/integración, pero el aspecto visual no pasó la inspección.
- Avatar: las capturas muestran el modelo provisional compuesto por primitivas geométricas, todavía pendiente de sustituirse/mejorarse. El modelo visual del personaje sigue abierto; no confundirlo con PASS de presentación final.


## Seguimiento de la matriz visual I3S y estabilización de CI (2027-01-02, 03:34 UTC)

- La suite principal #537 (`53242297593`) completó **PASS**; también la suite principal #539 (`53242313272`) completó **PASS**. La suite #540 (`53242399885`) quedó `in_progress` al último chequeo y #541 (`53242557145`) `queued`; no declarar PASS de esas dos hasta ver su conclusión.
- El test móvil #34 (`53242297414`) completó **PASS** y la integración del terreno local #19 (`53242297417`) completó **PASS** sobre el commit `7cfc3d0`. Esto confirma que las nuevas modificaciones de diagnóstico no han roto esos workflows en ese commit, no valida el color I3S.
- La matriz visual I3S está tardando mucho en la fase `Capture real I3S rendering variant`: runs #1 (`53242283128`) y #2 (`53242297405`) llevaban varios minutos en `in_progress`; #3 (`53242306382`) también quedó en curso y #4 (`53242313786`) en cola. Los logs no están disponibles mientras los jobs no terminen (GitHub devuelve BlobNotFound). No hay capturas de las variantes experimentales ni conclusiones todavía. Se considera **BLOCKED por ejecución remota prolongada**, no PASS ni FAIL de las variantes.
- Para evitar saturar simultáneamente el servicio I3S y los runners, el workflow visual se ha serializado (`max-parallel: 1`) y limitado a 12 minutos por job / 8 minutos para el navegador, en commit `f22cd315be438a9b20a26e72fc6f0b76a5d28d97`. Nuevo workflow #5 (`53242557071`) en cola para ejecutar la matriz de forma secuencial. Los workflows antiguos no se pueden considerar concluidos solo por el nuevo límite.
- La documentación oficial de CesiumJS 1.148.1 confirma que `calculateNormals` genera normales planas solo para geometría I3S que no las incluya, y `applySymbology` determina si se interpreta y aplica la simbología de la capa. No demuestra que ninguna de ambas sea la causa del render negro. Fuente: https://cesium.com/learn/cesiumjs/ref-doc/I3SDataProvider.html
- Sin cambios de producción en color, material o iluminación. Los toggles de diagnóstico solo se activan en TEST_MODE; la configuración normal sigue con simbología activada y sin cálculo de normales ni luz direccional de override.


## Corrección del encuadre de diagnóstico I3S (2027-01-02)

- Se inspeccionaron las capturas reales de los artefactos `madrid-i3s-visual-baseline`, `madrid-i3s-visual-normals` y `madrid-i3s-visual-no-symbology` de los workflows #1 y #2. En las tres variantes las imágenes muestran el mismo patrón de grandes superficies oscuras; visualmente no hay mejora apreciable por calcular normales ni desactivar simbología.
- Sin embargo, al cruzar el código de `setCameraForTest()` con `tick()` se encontró un defecto del propio test: el test fijaba la cámara a 850m, pero el bucle de juego llamaba a `followPlayer()` en cada frame y sobrescribía la cámara con la vista cercana al personaje. Los informes reflejaban cámara a 706.9m frente al jugador/terreno en torno a 701m. Por tanto, las capturas anteriores son **NOT VALID para diagnosticar el aspecto de edificios desde una vista elevada**. No usar su similitud como prueba de que normales/simbología no influyen.
- Corrección limitada a test harness: en TEST_MODE, una vez llamado `setCameraForTest()`, se activa `testCameraOverride` y `followPlayer()` deja de sobrescribir la cámara. En producción no cambia el seguimiento del jugador. Commits: `f1802c85731664dfa225741ffd3942323bdc6594` (código) y `5a24c9eef6daca00f8a25459898af001e0e145a5` (aserción de cámara >=840m).
- La nueva prueba exige que la cámara siga a >=840m tras el flujo completo de capturas; las variantes se deben volver a comparar con el encuadre corregido. Hasta que esa aserción y las capturas se completen, el diagnóstico de edificios negros permanece **BLOCKED / NOT RESOLVED**. No se ha modificado simbología, materiales, normales ni iluminación de producción.


## Hallazgo externo específico: I3S Madrid negro en Cesium y nueva variante de iluminación (2027-01-02)

- Ya hay una captura **con encuadre corregido** del baseline: workflow #7 (`53242806517`), job baseline `164881806456`, artefacto `18442064276`. Informe del job: cámara final 850m, pitch -42°, I3S listo, 72 tilesLoaded, 570 eventos visibles, 174 peticiones de geometría (59.839.326 bytes), 78 páginas de nodos, cero errores JS y cero peticiones I3S no exitosas. Los cinco distritos dieron deltas positivos (Centro 122; Fuencarral-El Pardo 52; Hortaleza 94; Villa de Vallecas 48; Latina 69). La aserción de cámara >=840m se cumple. Esto valida el encuadre/streaming, no la calidad visual.
- La captura Centro del baseline corregido muestra que la escena sigue visualmente muy oscura y con grandes caras triangulares; no es una simple ausencia de teselas. No declarar resuelto el render negro.
- Se encontró un caso público prácticamente idéntico en Cesium Community: “I3S Layer from Madrid Geoportal Renders Black Instead of Grey” (17-07-2025), con la misma capa Geoportal de Madrid. La respuesta indica que calcular normales (`calculateNormals: true`) y usar luz blanca intensa hace que los edificios aparezcan grises. El autor original confirma que el cambio de luz era lo que había pasado por alto. Fuente: https://community.cesium.com/t/i3s-layer-from-madrid-geoportal-renders-black-instead-of-grey-styling-issues/42125
- Documentación de Cesium 1.148.1 confirma que `calculateNormals` genera normales planas para geometrías I3S que no las incluyen; `DirectionalLight` permite especificar color e intensidad. Fuentes: https://cesium.com/learn/cesiumjs/ref-doc/I3SDataProvider.html y https://cesium.com/learn/cesiumjs/ref-doc/DirectionalLight.html
- Se añadió una variante **solo TEST_MODE** `normals-bright`: `calculateNormals=true` + luz direccional blanca con intensidad 4.0. No modifica la configuración de producción. Commits: `bd2c9eab7b7c74bcc139d933a16438823c96699b`, `2a703b16f6daed31fba3f44146e996d04da95824`, `d5b2edc7d386086318cb6176e210040ae35108fc`, y workflow enfocado `53cb6d1035151b21b3e1e171f521bf120cddf20b`.
- Estado: hipótesis muy prometedora y directamente coincidente con el síntoma, pero **NOT RUN / NOT VERIFIED** hasta que la captura `normals-bright` esté disponible y comparada con el baseline corregido. No activar todavía en producción.


### Ajuste adicional de escala del encuadre (2027-01-02)

- La primera captura con la cámara ya desacoplada registró correctamente 850m de altura, pero la inspección visual de los PNG mostró un encuadre demasiado próximo a las cubiertas: algunas geometrías ocupan casi todo el viewport. Por tanto, aunque la aserción técnica de altura se cumplía, el encuadre no era todavía adecuado para comparar la apariencia de edificios a escala de ciudad.
- Se elevó el encuadre de diagnóstico a 1.500m y pitch -55°, y se endureció la aserción a >=1.490m. Solo afecta a TEST_MODE. Commits `aec331c0cb2f4c996151d9aa98bb05e8747195da` y `3cd605821034d1a66c25d931cf2ba2f8506bfb8e`.
- La variante combinada `normals-bright` se ejecutará con este encuadre. La prueba previa a 850m se conserva como evidencia de streaming, pero no se usará como criterio visual definitivo.


### Precisión de la prueba de luz intensa (2027-01-02)

- La primera ejecución `normals-bright` #11 (`53243096525`) terminó **PASS** como prueba de carga/render sin errores, con 69 tilesLoaded, 544 eventos visibles, 159 peticiones de geometría (52.272.666 bytes), 78 páginas de nodos y cinco distritos con deltas visibles positivos. No obstante, esa ejecución aún usaba la cámara antigua a 850m y aplicaba intensidad 4 a `scene.light`; la inspección de la captura Centro no muestra mejora visual clara respecto al baseline. No se considera confirmación de la solución del foro.
- La revisión de la API pública de Cesium revela que cada `I3SLayer` expone su `tileset` y que `Cesium3DTileset.lightColor` controla directamente el color de iluminación de los modelos; permite valores HDR superiores a 1. La recomendación del foro de usar `lightColor` intenso probablemente se refiere a esta propiedad, no solo a cambiar `scene.light`.
- Se ha corregido la variante de prueba para asignar, solo en TEST_MODE, `provider.layers[0].tileset.lightColor = new Cesium.Cartesian3(10,10,10)`, junto con `calculateNormals=true`. No cambia producción. Commit `65be678aa620973acdfad83945fd47d6be80459e`. Esta versión se probará con cámara a 1.500m / pitch -55°.
- Estado: variante anterior **PASS técnico / FAIL visual provisional**; variante HDR aplicada directamente al tileset **NOT RUN** hasta su workflow.


### CI posterior a los ajustes de diagnóstico (2027-01-02)

- Suite principal #549 (`53243096533`) **PASS**; suite #551 (`53243167323`) **PASS**; suite #552 (`53243169769`) **PASS**. No se reportan regresiones de unitarias/integración en esas ejecuciones.
- Controles táctiles Chromium móvil #37 (`53243167292`) **PASS**.
- Integración de juego con terreno local #21 (`53243081615`) **PASS**; #23 (`53243336353`) seguía en ejecución en el último chequeo.
- El streaming I3S #17 (`53243169732`) y la integración I3S + WCS real #20 (`53243169758`) seguían en ejecución al último chequeo; no atribuirles PASS hasta la conclusión.
- Publicación Pages #11 (`53243167308`) **FAIL** en la acción `deploy-pages` después de crear el deployment: mensaje de plataforma “Deployment failed, try again later”. El empaquetado y subida del artefacto `github-pages` sí fueron correctos (15.378.886 bytes). Pages #12 (`53243336369`) se estaba ejecutando para el commit posterior; comprobar si resuelve el fallo transitorio antes de reintentar manualmente.
- La variante combinada `normals-bright` #11 (`53243096525`) **PASS técnico** (capturas y logs generados), pero usó cámara a 850m y luz de escena, no el encuadre 1.500m ni `tileset.lightColor` HDR directo. No usar como aceptación visual. La prueba correcta es #14 (`53243336407`), en curso en el último chequeo.


### Baseline a escala urbana con cámara corregida (2027-01-02)

- Workflow I3S #17 (`53243169732`) **PASS** con cámara a 1.500m / pitch -55°. Informe: 76 tilesLoaded, 727 eventos visibles, 182 peticiones de geometría (65.845.934 bytes), 83 node pages, cero tilesFailed, cero errores JS y cero peticiones I3S no exitosas. Cinco distritos con deltas visibles positivos: Centro 152, Fuencarral-El Pardo 60, Hortaleza 104, Villa de Vallecas 50, Latina 76. El informe confirma cámara final 1.500m.
- Artefacto visual `madrid-i3s-captures` ID `18443261928`; capturas Centro y cuatro distritos revisadas. A escala urbana, la geometría se ve con grandes caras muy oscuras/negras y fragmentos azules; la apariencia continúa **FAIL visual**. El azul de fondo se debe a que el test enruta OSM a una imagen PNG vacía para estabilizar la prueba; no representa la capa de edificios.
- La captura ya es válida para juzgar el renderizado a escala de ciudad; el problema no se debe a que la cámara de prueba estuviera pegada a las cubiertas.
- La variante de iluminación que falta probar correctamente es `calculateNormals=true` + `layer.tileset.lightColor=(10,10,10)` aplicada directamente al tileset I3S. Workflow #14 (`53243336407`) en curso al último chequeo.


### Integración con fuentes reales y publicación (2027-01-02)

- Suite principal #554 (`53243336378`) **PASS** después de introducir `lightColor` de diagnóstico.
- GitHub Pages #12 (`53243336369`) **PASS** para el commit `65be678`. La publicación posterior volvió a funcionar tras el fallo transitorio de Pages #11.
- Integración I3S + WCS IGN real #20 (`53243169758`) **PASS**: I3S 66 tilesLoaded, 533 eventos visibles, 168 geometrías (57.337.042 bytes), 74 node pages, cero tilesFailed, cero errores JS; WCS real HTTP 200; MDT02 listo, cámara 1.500m / -55°; cinco distritos con deltas visibles positivos. El header HTTP no informó Content-Length (0), pero el test comprobó la respuesta HTTP 200 y estado del terreno ready.
- Streaming I3S #17 (`53243169732`) **PASS** con cinco distritos, 182 geometrías (65.845.934 bytes), 83 node pages y cámara 1.500m.
- Suite #551 y controles táctiles móviles #37 también **PASS**. Colisiones #44 seguían en ejecución al último chequeo.


### Resultado de `normals-bright` con HDR directo y cámara urbana (2027-01-02)

- Workflow visual #14 (`53243336407`) **PASS técnico** con `calculateNormals=true` y `provider.layers[0].tileset.lightColor = Cartesian3(10,10,10)`. Cámara final 1.500m / -55°. Informe: 80 tilesLoaded, 834 eventos visibles, 183 geometrías (66.150.232 bytes), 85 node pages, cero tilesFailed, cero errores JS y cero peticiones I3S fallidas. Cinco distritos con deltas visibles positivos: Centro 188, Fuencarral-El Pardo 70, Hortaleza 126, Villa de Vallecas 68, Latina 104.
- Artefacto `madrid-i3s-visual-normals-bright` ID `18443880624`, cinco PNG inspeccionados. El aspecto mejora ligeramente en Centro, pero sigue habiendo abundantes caras muy oscuras/negras y en Fuencarral el cambio es prácticamente nulo. No es una recuperación suficiente para dar por resuelto el problema.
- Comparación aproximada de píxeles en el área central (incluye terreno/fondo y no es una métrica exclusiva de fachadas): Centro, luminancia media 45,7 -> 50,2 y píxeles con luminancia <40: 60,9% -> 52,5%; Fuencarral 40,0 -> 40,2 y porcentaje <40 estable en 18,6%; Hortaleza 35,5 -> 37,3 y <40: 33,6% -> 30,7%; Villa de Vallecas 39,1 -> 39,9; Latina 38,8 -> 39,0. Por tanto, la mejora es desigual y modesta.
- Estado: **PASS técnico / FAIL visual**. No promover aún la configuración a producción. Próximo experimento: aislar simbología y back-face culling/materiales en el encuadre 1.500m, además de contrastar el resultado con la iluminación del visor oficial de Madrid.


### Separación de efectos de iluminación y próximos diagnósticos (2027-01-02)

- Se inspeccionó también la variante #13 (`53243169755`): `calculateNormals=true` + luz de escena direccional de intensidad 4, cámara 1.500m. Su captura Centro presenta mejora de luminancia respecto al baseline, pero mantiene grandes zonas negras; no resuelve la apariencia. En la región central, luminancia media aproximada 45,7 (baseline) -> 50,7 (scene light) y píxeles <40: 60,9% -> 50,5%.
- La variante #14, con `tileset.lightColor=(10,10,10)`, también mejora modestamente Centro (luminancia media 50,2; <40: 52,5%), pero no mejora de forma consistente Fuencarral, Hortaleza, Latina y Villa de Vallecas. La luz intensa ayuda parcialmente, pero no basta para aceptación.
- Se añadieron dos pruebas controladas, solo TEST_MODE y a 1.500m: `no-symbology` (aislar la simbología) y `normals-backface` (normales calculadas y `tileset.backFaceCulling=false`). Commits: `43a98a9323ef8bb5a90a9240b7e694d78093ad20`, `119a16508d9eca5ed633b8dddd3666d2854734d1`, `e4e16b94011f9e090c63444e99e2e191e288b829`.
- No se cambia producción. Próximo análisis: comparar ambas capturas por distrito y comprobar si la simbología o las caras traseras explican los parches negros. Si ninguna resuelve, analizar directamente recursos I3S (normales/materiales/índices de geometría) de nodos reales.


### Diagnóstico de reintento de GitHub Pages (2027-01-02)

- Pages #13 (`53243648047`) falló en `deploy-pages` al recuperar metadatos de artefactos; el log indica fallo de lectura de metadatos y después detecta dos artefactos `github-pages` con el mismo nombre. La preparación y subida del sitio sí terminaron correctamente.
- Se reintentó solo el job fallido, pero eso volvió a subir un segundo artefacto con el mismo nombre y confirmó el conflicto. No repetir reintentos parciales del job `deploy` para ese run.
- El despliegue Pages #12 (`53243336369`) sigue siendo el último despliegue confirmado **PASS**. El commit #13 contenía solo cambios de diagnóstico TEST_MODE, por lo que la versión publicada anteriormente mantiene la funcionalidad de producción. No se altera ni se revierte el código del juego por este problema externo de despliegue.
- En el momento de la consulta, la página pública de estado de GitHub mostraba los componentes Actions y Pages como operativos; la evidencia directa del fallo sigue siendo el error de metadatos/artifact del propio job. Fuente de estado: https://www.githubstatus.com/


### Prueba de simbología I3S aislada (2027-01-02)

- Variante `no-symbology` del workflow #17 (`53243655233`) **PASS técnico**: cámara 1.500m / -55°, 78 tilesLoaded, 732 eventos visibles, 171 geometrías (58.055.926 bytes), 83 node pages, cero tilesFailed/errores JS/solicitudes I3S fallidas; cinco distritos con deltas positivos.
- Capturas de los cinco distritos inspeccionadas frente al baseline #17. Desactivar `applySymbology` no cambia perceptiblemente el patrón de caras negras. Comparación de luminancia media / porcentaje <40 en Centro: 45,7 / 60,9% (baseline) frente a 46,0 / 60,8%; Fuencarral 40,0 / 18,6% sin cambio; Hortaleza 35,5 / 33,6% frente a 35,7 / 33,6%; Villa de Vallecas 39,1 / 22,0% frente a 39,2 / 21,9%; Latina 38,8 / 22,3% frente a 37,9 / 25,3%. Las métricas incluyen fondo y terreno, pero confirman que no hay mejora global.
- Conclusión: `applySymbology` no parece ser la causa principal del render oscuro. No cambiar la simbología de producción. La variante `normals-backface` sigue pendiente en el mismo workflow para comprobar si el descarte de caras traseras es relevante.


### Repetición de integraciones reales tras cambios de diagnóstico (2027-01-02)

- Suite principal #559 (`53243596409`), #561 (`53243652159`) y #562 (`53243655272`) **PASS**.
- Streaming I3S #18 (`53243652153`) **PASS**.
- Integración con I3S + WCS real #22 (`53243648170`) y #23 (`53243652215`) **PASS**. En #23: 81 tilesLoaded, 1.087 eventos visibles, 183 geometrías (62.499.858 bytes), 86 node pages, cero tilesFailed, cero errores JS y cero peticiones I3S fallidas; WCS real HTTP 200; cámara 1.500m / -55°; cinco distritos con deltas positivos (182, 72, 120, 60, 81). El terreno runtime quedó ready y el jugador recibió altura ortométrica 648,95m / elipsoidal 700,1m.
- Integración con terreno local #24 (`53243648037`) **PASS**.
- Controles táctiles móviles #39 (`53243648083`) y suite #560 (`53243648048`) se comprobaron en los registros de Actions; consultar su conclusión antes de declarar estado final. Colisiones #45 (`53243648044`) seguían en ejecución.


### Confirmación de controles y suite (2027-01-02)

- Controles táctiles móviles #39 (`53243648083`) **PASS**.
- Suite principal #560 (`53243648048`) **PASS**.
- Colisiones #45 (`53243648044`) seguían en ejecución al último chequeo.


### Prueba de caras traseras I3S (2027-01-02)

- Variante `normals-backface` del workflow #17 (`53243655233`) **PASS técnico**: cámara 1.500m / -55°, 79 tilesLoaded, 815 eventos visibles, 166 geometrías (60.693.594 bytes), 85 node pages, cero tilesFailed, cero errores JS ni peticiones I3S fallidas; cinco distritos con deltas positivos.
- Capturas de los cinco distritos inspeccionadas frente al baseline y `no-symbology`. Desactivar `backFaceCulling` junto con `calculateNormals=true` no recupera las superficies oscuras; métricas de Centro 45,7 luma / 60,9% <40 baseline frente a 45,6 / 61,1%; Hortaleza 35,5 / 33,6% frente a 35,5 / 33,7%; resto prácticamente igual.
- Conclusión: ni `applySymbology` ni back-face culling explican el render negro. La luz HDR y normales solo mejoran parcialmente. Siguiente paso: inspeccionar el documento JSON I3S del servicio y recursos geométricos reales para conocer la definición de materiales y si las geometrías incluyen normales/atributos.


### Cierre de colisiones integradas y controles (2027-01-02)

- Workflow de colisiones #45 (`53243648044`) **PASS** con el paquete municipal real MDCOLV2, I3S real y MDT02 IGN. Se verificaron bloqueos en Centro (ID_3D 10076933) y Villa de Vallecas (10058541); desplazamientos residuales 0,465m y 0,310m antes del bloqueo; velocidad final cero. Paquete 12.574.135 bytes, 497 teselas, 101.252 IDs emparejados, 51.871 huellas con altura fallback; runtime sin estado unavailable. Las pruebas integradas devolvieron status PASS.
- La prueba volvió a confirmar que la altura de terreno y la referencia vertical usada por el runtime están disponibles, aunque el VCS de WCS siga inferido y no sea validación topográfica definitiva.
- Controles táctiles móviles #39 (`53243648083`) **PASS**; suite principal #560 (`53243648048`) **PASS**; suite principal #565 (`53243887752`) **PASS**; suite principal #566 (`53243928696`) **PASS**; #567 (`53243972996`) **PASS**.


### Metadatos de capa I3S oficial (2027-01-02)

- La prueba de metadatos #19 (`53244082869`) **PASS** con respuesta HTTP 200 al documento `layers/0?f=pjson` del Geoportal. Datos extraídos: capa I3S `3DObject`, versión `386DB5F5-BEB7-4209-9455-A86535314828`, renderer `simple`, símbolo `Fill`, material blanco RGB [255,255,255], transparencia 0 y `colorMixMode=multiply`; bordes negros RGB [0,0,0] con transparencia 60 y tamaño 1.
- Por tanto, el documento de capa no declara un material de relleno negro; desactivar simbología tampoco cambia la imagen. El negro parece proceder del sombreado/atributos de geometría y no de un color de relleno configurado.
- El store incluye `normalReferenceFrame`, `defaultGeometrySchema`, `rootNode`, `vertexCRS`, `indexCRS`; las definiciones de geometría contienen dos buffers (0 y 1). La prueba siguiente extrae el valor de `normalReferenceFrame`, el esquema de atributos y la declaración de los buffers para confirmar si el formato lleva normales y en qué marco de referencia.
- La capa declara CRS vertical `EGM96_height`, WKID 5773, altura `gravity_related_height`, unidades metro. Extensión vertical z=493,07–981,89m.


### Últimas suites de regresión (2027-01-02)

- Suite principal #569 (`53244079377`) **PASS**; #570 (`53244082885`) **PASS**; #571 (`53244161368`) **PASS**.
- Integración de terreno real #24 (`53244079435`) **PASS**; streaming I3S #19 (`53244079405`) **PASS**.
- La nueva inspección de atributos geométricos I3S #20 (`53244273939`) estaba ejecutándose para extraer `normalReferenceFrame` y los descriptores de los buffers. La suite principal #572 (`53244273892`) también estaba en ejecución.


### Confirmación de estructura de normales I3S (2027-01-02)

- La extracción de metadatos de la prueba #20 (`53244273939`) **PASS**. El esquema geométrico por defecto declara triángulos con atributos `position: Float32x3`, `normal: Float32x3`, `uv0: Float32x2`, `color: UInt8x4`; el orden de atributos es position/normal/uv0/color. `normalReferenceFrame=earth-centered`, con `vertexCRS=indexCRS=EPSG:4326`.
- Hay dos definiciones de buffer: una explícita con posición/normales/UV/color y otra comprimida Draco que declara los mismos atributos más `feature-index`. Por tanto, el servicio sí declara normales; no se puede atribuir todavía el sombreado oscuro a ausencia de normales.
- Las capturas baseline de #20 fueron generadas con cámara elevada (1.500m) y se inspeccionarán por separado. El siguiente test extrae el JSON del nodo raíz para localizar recursos reales de geometría y verificar los atributos de los datos servidos, no solo el esquema declarado.


### Inspección visual elevada y extracción del nodo raíz (2027-01-02)

- Se descargó el artefacto de capturas del workflow visual #20 (`53244273939`), con cinco distritos y cámara reportada a 1.500m. La inspección directa de Centro y Fuencarral-El Pardo confirma que el problema visual sigue presente: superficies geométricas muy oscuras/negras, grandes zonas azul saturado y facetas triangulares; no es aceptable como representación de edificios. No se cambia producción.
- Se amplió el test browser para consultar `layers/0/nodes/root?f=pjson` y registrar claves, hijos, geometryData, featureData y referencias de recursos. Commit `0e856272099a3a9ccc5f8d48b0469eba4d9fcb88`; el informe de resultados de esa extracción aún no está disponible.
- En el mismo commit están pendientes la suite visual #21 (`53304234110`), streaming I3S #21 (`53304234101`), integración real I3S+MDT02 #26 (`53304234084`) y suite principal #575/#576 (`53304234043` / `53304256205`). A las 14:30 CET del 02-01 los cinco seguían `in_progress` sin actualización reciente desde las 13:31Z; se consideran **BLOCKED / RUNNING**, no PASS ni FAIL, hasta que Actions publique conclusión/logs.


### Inspección de nodos hijos I3S y resolución de recursos (2027-01-02)

- La suite principal #578 (run `53305215915`) **PASS**; diagnóstico visual #22 (run `53305215828`) **PASS técnico**; streaming I3S #22 (`53305215830`) **PASS técnico**; integración I3S + WCS MDT02 real #27 (`53305215854`) **PASS técnico**. Estos PASS validan ejecución/streaming, no la calidad visual de los edificios.
- El JSON del nodo raíz responde HTTP 200 y declara 59 hijos. Tres nodos hijos consultados (`0`, `105`, `213`) responden HTTP 200, nivel 1, y cada uno declara `geometryData: [{href:"./geometries/0"}]`, `sharedResource: {href:"./shared"}` y cuatro hijos. Esto localiza los recursos geométricos reales que faltaban en la inspección anterior; todavía no valida sus bytes ni los valores de normales/color.
- Se detectó que la primera construcción manual de URL de recursos añadía erróneamente el ID de nodo como directorio. Se corrigió usando resolución estándar `new URL(relativeHref, nodeUrl)`; no interpretar errores de la ruta anterior como fallos del servicio. Corrección en commit `50b33aefa6e740fce9a8d00b2fa7bab16dcb47a6`.
- Nueva inspección de payloads en streaming I3S #24 (run `53306336371`) y suite visual #24 (run `53306336331`), integración real #29 (`53306336354`) y suite principal #580 (`53306336357`) están en cola/ejecución al último chequeo. La ejecución previa #23 (`53306237451`) también seguía activa; se conserva como evidencia separada y no se atribuye resultado hasta leer su informe.
- El render oscuro/azul sigue **FAIL visual / NOT RESOLVED**. No se ha modificado el renderer de producción ni se ha declarado aceptación visual o Android físico.


### Regresión principal #579 (2027-01-02)

- Suite principal #579 (run `53306237428`, commit `50b33aefa6e740fce9a8d00b2fa7bab16dcb47a6`) **PASS: 144/144** unitarias e integración; browser interaction smoke **PASS**; INDEX v0.9 browser integration smoke **PASS**. Incluye terreno y tilesets simulados, por lo que no sustituye la inspección de I3S real ni la validación visual.


### Resultado de inspección de payloads I3S #24 y corrección de URL (2027-01-02)

- Streaming I3S #24 (run `53306336371`) **PASS técnico**; diagnóstico visual #24 (`53306336331`) **PASS técnico**; integración I3S + MDT02 #29 (`53306336354`) **PASS técnico**; suite principal #580 (`53306336357`) **PASS: 144/144**, browser interaction smoke PASS e INDEX v0.9 browser integration smoke PASS.
- El log del streaming #24 confirma 77–90 tilesLoaded según ejecución, 195–197 peticiones de geometría, 62,5–66,8 MB descargados, 79–86 páginas de nodo, cero tilesFailed, cero errores JS y cero solicitudes I3S fallidas. El test de integración con MDT02 real declara `realWcs=true`, respuesta HTTP 200 y cinco distritos con eventos I3S visibles.
- La inspección de recursos #24 produjo HTTP 404 porque el código resolvía `./geometries/0` contra una URL de nodo sin barra final, interpretando el identificador como nombre de archivo. No es evidencia de recurso ausente. Corregido en commit `fde1baf02bbdb911adcbf8096b0ace4d4284d3d5`, resolviendo la referencia relativa contra `/nodes/{id}/` como directorio.
- La captura elevada de Centro del artefacto #24 se inspeccionó visualmente: persisten edificios oscuros/negros, zonas azules intensas y facetas irregulares. El defecto visual continúa **FAIL / NOT RESOLVED**; no se cambia producción.
- Nueva ejecución con la corrección: streaming I3S #25 (`53306628333`), visual #25 (`53306628347`), integración real #30 (`53306628335`) y suite principal #583 (`53306628331`) se encuentran en cola/ejecución al último chequeo. Falta comprobar los resultados de la ruta corregida y los bytes reales de geometría.


### Recursos binarios I3S accesibles y siguiente análisis de atributos (2027-01-02)

- La corrección de URL en `fde1baf02bbdb911adcbf8096b0ace4d4284d3d5` queda verificada por streaming #25 (run `53306628333`): los recursos de geometría de nodos 0, 105 y 213 responden HTTP 200 como `application/octet-stream`, tamaños 2.594.128, 2.724.464 y 3.068.856 bytes. Los tres recursos `shared` también responden HTTP 200 como JSON.
- Los materiales compartidos declaran `vertexColors=true`, `useVertexColorAlpha=false`, ambiente [0,0,0], difuso [1,1,1], reflectividad 0, especular [0.098,0.098,0.098], `cullFace=none`. Esto hace necesario medir los colores de vértice reales antes de atribuir el negro al renderer o a iluminación.
- Los primeros 8 bytes de los tres buffers son compatibles con cabecera UInt32 de vertexCount/featureCount. La definición de geometría declara arrays por atributo y orden position/normal/uv0/color. Para nodo 0, la longitud coincide exactamente con la hipótesis de arrays Float32x3, Float32x3, Float32x2, UInt8x4 y atributos de entidad UInt64 + UInt32x2; se añade un análisis de rangos de posición, longitud de normales y distribución de colores para confirmar o descartar esa interpretación en los tres nodos.
- Streaming #25, visual #25, integración #30 y suite principal #583 completaron con éxito; suite #583 144/144, browser interaction smoke PASS e INDEX v0.9 browser integration smoke PASS. La validación visual sigue pendiente de inspección de la nueva captura; el defecto negro/azul no se considera resuelto.
- El analizador de payloads se añadió en commit `a6b92173b8f9fc01913c6e7d10112323c67259e0`; pendiente recoger su informe en la ejecución automática posterior.


## Diagnóstico I3S: colores de vértice negros — 02-01-2027

- **PASS — inspección binaria real** en el workflow I3S streaming #26, run `53307368860`, commit analizador `a6b92173b8f9fc01913c6e7d10112323c67259e0`. Los recursos geométricos de nodos 0, 105 y 213 responden HTTP 200 y sus longitudes coinciden exactamente con el layout declarado por el servicio: 2.594.128, 2.724.464 y 3.068.856 bytes; `byteLayoutMatches=true` en los tres.
- Vértices analizados: 69.894 + 72.966 + 83.748. Los tres recursos tienen un único color de vértice, `0,0,0,255` (negro opaco), en el 100% de sus vértices. Las normales son unitarias: min/max/mean aproximadamente 1,000000 en los tres nodos. Las posiciones son finitas.
- Los materiales compartidos declaran `vertexColors=true`, `useVertexColorAlpha=false`, ambiente negro y difuso blanco. El renderer de capa declara simbología Fill blanca. La evidencia señala a los colores negros del propio buffer como causa directa del aspecto negro; normales y layout binario no son la causa.
- **No se ha cambiado el renderizado de producción**. Se añadió un diagnóstico exclusivamente bajo `TEST_MODE` que pasa un `Cesium.CustomShader` unlit con color neutro a través de `cesium3dTilesetOptions`; solo se activa con `?neutral-vertex-colors=1`. No se activa en el uso normal.
- Captura comparativa baseline / neutral-vertex-colors en workflow visual #29, run `53308393814`, y suite principal #589, run `53308393836`: **QUEUED** al registrar este estado. La corrección visual sigue **FAIL / NOT RESOLVED** hasta inspeccionar las capturas elevadas y comprobar que el shader realmente anula los colores originales.
- Referencia técnica: documentación oficial de Cesium `I3SDataProvider` y `CustomShader`; el shader se utiliza únicamente como instrumento de diagnóstico, no como solución de producción.


### Resultado comparativo del shader neutro I3S — 02-01-2027

- Workflow visual #29, run `53308393814`, commit `197ad41625079a6cd1ccd86bb842e41435a97ba2`: **PASS técnico** en las variantes `baseline` y `neutral-vertex-colors`. Artefactos: baseline ID `18469579098`; neutral ID `18469249236`. Ambas variantes completaron capturas para Centro, Fuencarral-El Pardo, Hortaleza, Latina y Villa de Vallecas, con cámara de test a 1.500 m y pitch -55°.
- **PASS — causalidad visual confirmada para el negro**: al aplicar el shader unlit neutro en TEST_MODE, las superficies que aparecían negras pasan a verse claras/beige, conservando el contorno de la geometría. En Centro, la proporción de píxeles oscuros (luminancia media <35) baja del 54,5% al 7,1%; diferencia RGB media 79,9. La comparación confirma que los vertex colors negros dominaban el aspecto original.
- **FAIL / NOT RESOLVED — presentación global**: las capturas siguen mostrando grandes zonas azules sin terreno visible y, en varios distritos, edificios aislados o fragmentados. El shader solo corrige el color negro; no resuelve cobertura/encuadre/streaming de terreno y geometría. El test cambia la cámara por distrito, pero el terreno de prueba no se desplaza necesariamente junto a ella; por ello las zonas azules no se atribuyen todavía a un fallo de datos del Geoportal. Se necesita un diagnóstico separado que centre cámara, jugador y terreno en cada control de distrito y compruebe cobertura espacial del tileset.
- Suite principal #589 run `53308393836`: **PASS**. Prueba de colisiones #46 run `53308381356`: **PASS**, con I3S municipal real, MDT02 WCS real y paquete MDCOLV2 real; cinco respuestas WCS HTTP 200, 302 solicitudes I3S, 217 de geometría, 72.769.587 bytes, 84 páginas de nodos, cero errores JS y cero tiles I3S fallidos. Los bloqueos de jugador se mantienen en Centro (ID 10076933, 0,465 m) y Villa de Vallecas (ID 10058541, 0,310 m), velocidad final cero.
- No se ha aplicado el shader a producción ni se ha cambiado la paleta final de edificios. La corrección visual global sigue pendiente.


## Corrección visual I3S y transparencia del terreno — 02-01-2027 (continuación)

- **PASS — causa del negro confirmada**: los buffers I3S municipales analizados contienen colores de vértice negros opacos en todos los vértices muestreados (nodos 0, 105 y 213), aunque la simbología Fill del servicio es blanca. No era un problema de normales, orden de atributos ni culling.
- Workflow visual #39, run `53315409705`, commit `33c597b159d7d123972e7b875d84ab6434c313c1`: cuatro variantes completadas con éxito (baseline, neutral-vertex-colors, neutral-black-only y neutral-black-emissive), con capturas para Centro, Fuencarral-El Pardo, Hortaleza, Latina y Villa de Vallecas. La inspección de las cinco capturas de `neutral-black-emissive` muestra fachadas claras y relieve/sombreado PBR; la variante de sustitución unlit queda descartada porque neutraliza todos los colores.
- **PASS — terreno/cobertura en integración real**: integración #41, run `53315394244`, commit `415d940e54a851f00aa3c8aa7b5f5bb5fd906aec`: I3S oficial + WCS MDT02 real, `realWcs=true`, cinco peticiones WCS HTTP 200, 97 tiles I3S cargados, 1.835 eventos visibles, 0 tilesFailed, 0 errores JS, 269 solicitudes de geometría (95.651.095 bytes), 88 páginas de nodos y cinco distritos con deltas visibles positivos. Terreno activo/ready en los cinco controles. Esto es una muestra de cinco distritos, no cobertura exhaustiva de Madrid.
- **PASS — prueba del terreno**: workflow de renderizado de terreno real #8, run `53315394316`, y streaming de terreno #8, run `53315394270`, concluyeron con éxito. La prueba integrada de juego #29, run `53317760590`, también PASS; Chromium móvil #45, run `53317760584`, PASS. Suite principal #604 (`53317776659`) y #605 (`53317790815`) PASS; el browser smoke de INDEX v0.9 confirma Cesium, WCS de prueba, rejilla EGM08, terreno ECEF, personaje, sombra, reinicio, movimiento y drag-look sin errores de página.
- Se cambió la apariencia de la malla MDT02 en `src/geo/terrain-mesh.js` a un verde translúcido (alpha 72/255) para que el terreno no tape completamente la cartografía OSM subyacente. El terreno mantiene su geometría y alturas; el cambio es visual. El test de integración real con esta versión terminó PASS. Las capturas aún muestran un tinte verde en algunas teselas; no se declara eliminado por completo el efecto de parche.
- **Cambio de producción pendiente de validación visual final**: commit `2484749a348d99a9e088a9e636a475399158a62a` añade un CustomShader PBR que solo aporta emisión beige a vértices cuyo RGB de origen es prácticamente negro (<0,08), sin sustituir el color ni el alpha de los demás vértices. La variante de test equivalente `neutral-black-emissive` ya fue capturada con éxito en cinco distritos. Se ha añadido una variante `production-black-fix` para probar la ruta exacta de producción.
- Últimas ejecuciones pendientes al redactar: visual #40 (`53317760618`), visual #41 (`53317776844`), visual #42 (`53317790834`), integración real #42 (`53317760649`) y #43 (`53317776495`), streaming I3S #32 (`53317776375`). La aceptación de la corrección de producción queda **NOT RUN / PENDING** hasta inspeccionar la variante exacta `production-black-fix` y confirmar los artefactos de la integración con el commit que contiene el shader.
- Android físico Xiaomi/WebView sigue **NOT RUN** para la corrección visual; no se solicita todavía una prueba al usuario.


### Validación final de la corrección selectiva de edificios — 02-01-2027

- **PASS — ruta exacta de producción**: workflow visual #42, run `53317790834`, commit `b7fb663270b4c0f3c0f3ef1c920b698a736421d7`, variante `production-black-fix`. Se ejecutó el mismo bloque PBR que usa la aplicación fuera de TEST_MODE, activado en test mediante `?production-black-fix=1`. Resultado: 96 tiles I3S cargados, 0 fallidos, 0 errores del provider, 0 errores de página, 191 solicitudes de geometría (67.135.918 bytes), 0 solicitudes fallidas. Los cinco controles (Centro, Fuencarral-El Pardo, Hortaleza, Villa de Vallecas y Latina) tuvieron terreno listo y eventos visibles positivos (269, 324, 231, 290 y 333).
- **PASS — inspección visual de producción**: artefacto `madrid-i3s-visual-production-black-fix`, ID `18474955848`, cinco PNG inspeccionados. Los edificios ya no aparecen negros en ninguno de los cinco distritos; conservan geometría, contornos y sombreado PBR. La comparación confirma el objetivo inmediato de eliminar las fachadas negras. No se afirma que la apariencia final de fachada esté terminada: el color neutro es provisional y el conjunto I3S se sigue usando como renderer de edificios en esta fase.
- **PASS — confirmación independiente del mismo shader PBR**: variante `neutral-black-emissive` en visual #41 run `53317776844` y #42 run `53317790834`, ambas completadas con éxito. En #41: 99 tiles I3S, 0 fallidos, 0 errores JS, 194 solicitudes de geometría (68.063.576 bytes), sin respuestas fallidas y cinco distritos con terreno listo/eventos visibles positivos.
- **PASS — integración I3S + WCS real**: integración #42 run `53317760649`, commit `2484749a348d99a9e088a9e636a475399158a62a`: `realWcs=true`, 94 tiles I3S, 0 fallidos, 0 errores de página/provider, 248 solicitudes de geometría (92.570.284 bytes), sin respuestas fallidas; terreno listo y eventos visibles positivos en los cinco distritos. Integración #43 run `53317776495`, commit `919c735be257941619484f5779b326b995f6a156`, también PASS: WCS real, 98 tiles I3S, 0 fallidos, 0 errores JS, 282 solicitudes de geometría (94.590.603 bytes), sin respuestas fallidas.
- **PASS — suites y publicación**: suite #604 (`53317776659`), #605 (`53317790815`) y #606 (`53318149762`) PASS. GitHub Pages #19 (`53317760614`) desplegó el commit `2484749a348d99a9e088a9e636a475399158a62a` con el shader de producción. Chromium móvil #45 y la prueba integrada de juego #29 también PASS en sus commits correspondientes.
- **Limitación confirmada de textura**: los recursos `shared` inspeccionados para nodos I3S 0, 105 y 213 contienen únicamente `materialDefinitions`; no se encontraron imágenes/materiales con mapas de textura. El esquema sí declara `uv0`, pero no hay una imagen que asociar. Por ello, no se puede afirmar que se haya reutilizado textura de fachada I3S. El shader solo corrige el color negro y conserva el resto del material; la futura apariencia de la geometría propia de Next requiere otra fuente visual/material.
- **Estado**: fachadas negras **RESOLVED en pruebas remotas y desplegado en Pages**. Material/textura final de la geometría propia de Next **PENDING**. Personaje definitivo **PENDING** (el avatar sigue siendo provisional). Movimiento continuo **PASS en Chromium móvil emulado**, **NOT RUN en Xiaomi físico**. No solicitar aún prueba al usuario: primero completar las mejoras pendientes y las comprobaciones remotas posibles.


## Hoja de ruta de apariencia realista de edificios — propuesta recibida 02-01-2027

Se incorpora como dirección de trabajo, sin alterar todavía geometrías, renderer ni paquetes de datos:

1. **Cubiertas con ortofoto**: investigar recortes georreferenciados por bloque en EPSG:25830 y atlas/texturas compartidas. Muestrear la ortofoto con las coordenadas UTM de la geometría de cubierta propia de Next; no reutilizar la geometría I3S. Validar primero un bloque pequeño y comparar textura por bloque frente a color por vértice.
2. **Materiales de fachada procedurales**: catálogo compacto (ladrillo, revoco/estuco, piedra, vidrio y metal) con pocos programas/materiales compartidos y tinte/selección por edificio. No asignar por distrito sin evidencia; buscar época, tipología y atributos disponibles.
3. **Huecos y plantas**: investigar si la capa municipal de huellas y/o Catastro contiene un número de plantas fiable y enlazable por ID. Si no existe, no inferir plantas únicamente de la altura salvo como fallback visual explícito. Generar ventanas/portales/cornisas como detalle procedural con LOD y límites de coste.
4. **Protección patrimonial**: integrar el catálogo oficial de edificios protegidos (geometría, nivel, grado y número de catálogo) como capa de excepciones visuales, después de verificar claves de unión, cobertura y versión. No convertir la protección en una tipología arquitectónica automática.
5. **Sombreado**: ambient occlusion, suciedad y rugosidad se evaluarán después de validar UV/atlas, normales y geometría. Mantener el número de variantes de shader limitado y probar el rendimiento móvil.
6. **Fotografías de fachadas**: posponer hasta verificar cobertura urbana, permisos, atribución y compatibilidad de licencia; no incorporar Mapillary ni otras imágenes de calle por suposición.

### Verificaciones de fuentes oficiales

- El IGN confirma que PNOA Máxima Actualidad se distribuye por hojas 1:25.000 en COG y mediante WMS/WMTS; en áreas urbanas con Ortoimágenes Verdaderas publicadas, estas sustituyen la ortofoto PNOA en los servicios. La resolución real y fecha por zona se deben consultar en el estado/catálogo del proyecto, no asumir 10 cm para todo Madrid.
- El IGN describe las tomas de los vuelos PNOA como **verticales**. Por tanto, las fotos oblicuas de edificios mencionadas en la propuesta no se deben atribuir al vuelo PNOA estándar; requieren identificar otro producto/fuente y su cobertura.
- El catálogo de edificios protegidos de Madrid está publicado en CSV y SHP; sus metadatos describen nivel, grado de protección y número de catálogo, con licencia CC BY 4.0. Pendiente descargar, inspeccionar campos/CRS y verificar unión espacial/por identificador con las 153.123 huellas.
- No se ha verificado todavía que la capa de huellas actual incluya `numberOfFloorsAboveGround`, ni un campo equivalente fiable. Tampoco se ha probado que el número de plantas se pueda derivar de Catastro y enlazar sin ambigüedad a todos los edificios.

### Orden de ejecución propuesto

A. Inventario de atributos y licencias (huellas, alturas, Catastro, edificios protegidos, ortofoto PNOA y productos oblicuos); B. prueba de cobertura/resolución de ortofoto en un bloque de Centro y otro de un distrito periférico; C. prototipo de atlas PNOA aplicado exclusivamente a las cubiertas propias de Next; D. materiales procedurales de fachada; E. plantas/ventanas y detalles; F. AO/rugosidad; G. excepciones monumentales y fotografías solo donde haya derechos confirmados.

**Estado:** propuesta incorporada; inventario y pruebas de fuentes **PENDING**. No se ha cambiado el renderer, las mallas, los paquetes MDROOF1/MDCOLV2 ni el shader PBR de corrección de vértices negros. Se conserva la geometría propia de Next como autoridad para cubiertas y fachadas.


## Fotografías de fachada del Catastro — verificación 02-01-2027

- **CONFIRMADO**: la Sede Electrónica del Catastro ofrece fotografía de fachada asociada a un inmueble cuando existe. El Visor 3D permite seleccionar edificios y abrir la foto junto con referencia catastral/dirección. Documentación oficial: https://www.catastro.hacienda.gob.es/ayuda/visor3d.htm y https://www.catastro.hacienda.gob.es/es-ES/acceso_infocat.html.
- La descarga adicional de fotos y croquis se ofrece a usuarios autenticados dentro de sus derechos; la consulta/descarga puntual puede requerir CAPTCHA. La memoria tributaria distingue la consulta pública de datos no protegidos del acceso autenticado a fotos de fachada y datos protegidos. No existe evidencia en esta comprobación de un endpoint público masivo ni de permiso general para redistribuir las imágenes en el juego.
- **Uso previsto en Next**: primera fase, emplearlas como referencia visual para clasificar materiales y elementos de fachada (ladrillo, revoco, piedra, balcones, huecos, cornisas), sin incorporar las fotografías como texturas. Para edificios protegidos/monumentales, estudiar casos concretos y crear geometría/materiales propios. Antes de cualquier descarga automatizada o incorporación de píxeles, verificar condiciones de reutilización, atribución, acceso y derechos.
- **Pendiente**: prueba manual documentada de disponibilidad y calidad de fotos en una muestra de edificios de Centro, Ensanche y periferia; estimar tasa de cobertura y relación con referencias catastrales/huellas Next. No inferir cobertura universal.


### Evidencia adicional de fotos catastrales y validación documental — 02-01-2027

- La ayuda oficial del Visor 3D indica explícitamente que al seleccionar un edificio se muestra su fotografía de fachada cuando está disponible; el panel incluye el botón «Foto de fachada». Manual: https://www.catastro.hacienda.gob.es/ayuda/visor3d.htm.
- El manual PDF del visor incluye una captura real de la foto de fachada del inmueble de Paseo de la Castellana 272, Madrid, identificada con su referencia catastral y dirección: https://www.catastro.hacienda.gob.es/ayuda/Manual_de_usuario_visor3D.pdf.
- La ayuda del formato FXCC precisa que la primera página del PDF incluye la foto de fachada **si existe**: https://www.catastro.hacienda.gob.es/ayuda/informacion_fxcc.htm. Por tanto, la cobertura es condicional y no debe suponerse universal.
- La documentación de acceso a la información catastral indica que la foto de fachada forma parte de la información adicional accesible mediante identificación electrónica en la Sede. La documentación de consulta puntual también describe un CAPTCHA para la descarga FXCC/foto. No se ha encontrado un endpoint abierto documentado para descarga masiva, ni se ha verificado un derecho general de redistribución de las fotografías.
- **Conclusión operativa**: sí es una fuente válida para inspección visual y clasificación arquitectónica de edificios madrileños cuando exista foto; no se automatizará la extracción ni se incorporarán las imágenes como texturas hasta tener una vía de acceso autorizada y condiciones de reutilización claras. La muestra de referencia Castellana 272 acredita existencia en Madrid, pero no mide cobertura municipal.
- **PASS — CI documental**: suite principal #609, run `53320236543`, commit `94ee5e71bb2bd919cabf54a9cb3fb0af0d60ea22`: 144/144 pruebas; browser interaction smoke PASS; INDEX v0.9 browser integration smoke PASS. Esta CI valida el repositorio, no la cobertura de fotos catastrales.
