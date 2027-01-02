# Madrid Abierto — Matriz de pruebas

**Fecha de creación:** 2027-01-01  
**Regla:** cada resultado se asocia a una versión, entorno, pasos y evidencia. PASS significa que la prueba concreta se ejecutó y superó; no se extrapola a otros dispositivos o versiones.

## Estados

- **PASS:** ejecutada y superada con evidencia.
- **FAIL:** ejecutada y fallida.
- **BLOCKED:** no puede ejecutarse por una dependencia o bloqueo identificado.
- **NOT RUN:** todavía no ejecutada.

## Matriz inicial

| ID | Área | Prueba | Estado | Evidencia / condición |
|---|---|---|---|---|
| GEO-001 | Datos | Inspección del inventario de ocho endpoints 3D Tiles | PASS (investigación previa) | URLs identificadas; no equivale a prueba integrada |
| GEO-002 | Vertical | Revisar rejilla EGM08-REDNAP y convención h=H+N | PASS (investigación previa) | Interpolación revisada en Madrid ≈ +51.1111268 m |
| GEO-003 | MDT | Contrastar cuatro puntos de control disponibles | PASS (muestra limitada) | RMSE muestral ≈ 0.1893 m; no prueba exactitud global |
| GEO-004 | Edificios | Inspección de Multipatch Centro | PASS (inspección de muestra/dataset) | Hallados grupos geométricos que requieren tratamiento; no collider validado |
| GEO-005 | SIGMA | Ingesta y validación estructural de ZIP SIGMA | PASS (entorno Node previo) | 492,776 entidades; no integrada en el repo |
| GEO-006 | SIGMA | Roundtrip de paquete y transacción OPFS mock | PASS (sintético/Node previo) | No sustituye almacenamiento real de navegador |
| APP-001 | Base | Abrir v0.4 en navegador de escritorio | NOT RUN | Repetir sobre archivo exacto del repositorio |
| APP-002 | Base | Abrir v0.4 en navegador Android | NOT RUN | Registrar dispositivo, navegador y versión |
| PLAY-001 | Personaje | Movimiento a pie continuo | NOT RUN | Requiere build integrada y prueba de juego |
| PLAY-002 | Táctil | Joystick: ocho direcciones, diagonales y liberación | NOT RUN | Comprobar ausencia de movimiento fantasma |
| PLAY-003 | Cámara | Drag-look, límites y coexistencia con joystick | NOT RUN | Verificar que la cámara Cesium no compite |
| PLAY-004 | Física | Contacto con suelo, pendientes y bordes | BLOCKED | Requiere proveedor de terreno validado |
| COLL-001 | Colisión | Colisión con edificios y objetos | BLOCKED | Requiere colliders derivados y validados |
| VEH-001 | Vehículos | Entrar/salir de coche y conducción | BLOCKED | Depende de fases a pie y colisiones |
| VEH-002 | Movilidad | Moto, bicicleta, patinete, taxi, bus y camión | NOT RUN | Depende del controlador común |
| AIR-001 | Vuelo | Helicóptero y avión en modo arcade | NOT RUN | Depende de cámara y controlador de vuelo |
| DATA-001 | Instalador | Descarga reanudable, hash y ZIP corrupto | NOT RUN | Requiere gestor y manifiesto |
| DATA-002 | Offline | Reinicio sin red usando datos locales | NOT RUN | Requiere instalación completa |
| SAVE-001 | Persistencia | Guardar, cerrar y reanudar partida | NOT RUN | Requiere SaveGame |
| PERF-001 | Rendimiento | 30 FPS en escenario normal | NOT RUN | Medición en dispositivo objetivo |
| PERF-002 | Rendimiento | Sesión prolongada de 30/60 minutos | NOT RUN | Registrar FPS, memoria y errores |
| NET-001 | Red | Recuperación tras desconexión | NOT RUN | Proxy puede cubrir red; no GPU/táctil |

## Criterios de aceptación objetivo

Son umbrales propuestos, no resultados medidos:
- 30 FPS sostenidos en uso normal.
- Perfil reducido ≥24 FPS en escena exigente durante una ventana limitada.
- Respuesta de controles <100 ms.
- 0 errores JavaScript no controlados en la sesión de aceptación.
- Sin crecimiento de memoria injustificado en sesiones de 30 y 60 minutos.
- Sin pérdida de partida local al recuperar conectividad.
- Inicio offline tras completar la instalación inicial.

## Reglas de evidencia

Cada prueba futura debe añadir:
- ID y fecha.
- Versión/hash del HTML o build.
- Navegador, dispositivo y sistema operativo.
- Pasos exactos y resultado esperado/obtenido.
- Logs, capturas, métricas o artefactos pertinentes.
- Estado final y limitaciones.

Las pruebas de Node/Linux o sintéticas deben etiquetarse como tales. No declarar PASS de Android, GPU, tacto, batería o temperatura a partir de un proxy o de pruebas de escritorio.

| APP-003 | Código | Inspección estática de controles, avatar y terreno en v0.4 | PASS (estática) | Joystick/salto/correr presentes; flechas anunciadas pero no implementadas; avatar provisional; terreno no validado |
| APP-004 | Código | Inspección estática de colisiones, vehículos, instalador y guardado | PASS (estática) | No se observan implementaciones de estos subsistemas en el HTML v0.4 |
| PERF-003 | Diagnóstico | Verificar cálculo de FPS y métricas de memoria | FAIL (capacidad ausente) | El contador frames no calcula FPS temporal ni memoria |

| LEG-001 | Legacy | Identificar motor WebGL2 y separar archivo histórico de Next | PASS (inspección estática) | Archivo movido sin cambios a `legacy/`; WebGL2 propio y datos OSM/Overpass; auditoría funcional y prueba dinámica NOT RUN |


| CORE-001 | Movimiento | Composición de joystick/teclas, diagonales y zona muerta | PASS (Node.js/Linux) | 11 pruebas unitarias ejecutadas; lógica aislada y verificada por CI |
| CORE-002 | Movimiento | Integración estática del controlador en Next v0.5 | PASS (estática) | Nuevo HTML ES Module importa el controlador y delega el paso de movimiento; navegador aún NOT RUN |
| CORE-003 | Movimiento | Dirección relativa a cámara y conversión local | PASS (unitaria limitada) | Casos cardinales con yaw cero y radio terrestre; faltan pruebas de yaw no nulo y latitudes reales |
| CORE-004 | Movimiento | Controles táctiles simultáneos en Android | NOT RUN | Requiere build integrada y dispositivo |

| CORE-005 | Integración | Inspección estática del cableado HTML v0.5 | PASS (GitHub Actions) | Versión 0.5, `type=module`, importación relativa y delegación de `tick` comprobadas en checkout completo |
| CORE-006 | Navegador | Carga ES Module, movimiento y cámara en navegador | NOT RUN | CI comprueba fuente; falta navegador real servido por HTTP(S), consola, movimiento y cámara |

| CI-001 | Automatización | Ejecutar suite Node en GitHub Actions | PASS | Run #2, commit `21d42bff4625670fb4d0501df5104073cf1321dc`: 13/13 PASS, 0 fallos, 0 omitidas |


| CORE-006 | UI táctil | Existencia de los cuatro controles direccionales en Next v0.6 | PASS (CI estática) | Run #6: botones forward/back/left/right y etiquetas accesibles presentes; no prueba tacto real |
| CORE-007 | Integración | Carga del controlador modular y llamada desde Next v0.6 | PASS (CI estática) | Run #6: importación ES Module y llamada a stepWalking presentes; navegador real todavía NOT RUN |

| CI-002 | Automatización | Suite completa con pruebas estáticas v0.6 | PASS | Run #6 (`53182371695`), commit `36c7cf752db2c1efad7712ffbc98d56bad2c8786`: 18/18 PASS, 0 FAIL, 0 SKIP; Node.js 22 |

| CORE-008 | InputRouter | Mapeo teclado WASD/flechas/Shift y exclusión de campos de texto | PASS (Node.js/CI) | Run #18: eventos simulados y liberación al perder foco |
| CORE-009 | InputRouter | Entradas simultáneas teclado/táctil y múltiples punteros | PASS (Node.js/CI) | Run #18: las fuentes no se cancelan prematuramente; pointerup/cancel/lostcapture |
| CORE-010 | Integración | Next v0.7 importa InputRouter y expone diagnóstico de entrada | PASS (CI estática) | Run #18: importación, binding, cruceta y estado DEBUG comprobados |
| APP-005 | Navegador | Arranque de Next v0.8, avatar, movimiento W, botón direccional y drag-look | PASS (Chromium headless/CI; servicios simulados) | Run #45 (`53183902989`): Cesium real, tilesets ArcGIS y OSM simulados; 0 excepciones JS no controladas |
| CI-003 | Automatización | Suite completa con InputRouter y Next v0.7 | PASS | Run #18 (`53183065129`), commit `ddf3a4b9eb94a51def229ce09d4c4cc9066669b4`: 33/33 PASS, 0 FAIL, 0 SKIP; Node.js 22 |

| CORE-011 | InputRouter | Normalización de mayúsculas/minúsculas en keydown/keyup | PASS (Node.js/CI) | Run #24: Shift+W seguido de keyup w libera movimiento y carrera correctamente |
| CI-004 | Automatización | Suite completa tras corrección de normalización de teclas | PASS | Run #24 (`53183199178`), commit `7e39f65583a93d31e53e326f323ad87e7bdfe14a`: 34/34 PASS, 0 FAIL, 0 SKIP; Node.js 22 |

| CORE-012 | CameraRig | Sensibilidad, yaw, pitch y límites de cámara | PASS (Node.js/CI) | Run #29: 9 pruebas unitarias; yaw normalizado, pitch acotado y reset |
| CORE-013 | Integración | Next v0.8 utiliza CameraRig para arrastre, seguimiento y movimiento relativo | PASS (CI estática + browser simulado) | Run #29 prueba el módulo; run #45 prueba drag-look y movimiento con Cesium, tilesets simulados |
| CI-005 | Automatización | Suite completa con CameraRig y Next v0.8 | PASS | Run #29 (`53183417433`), commit `0697b85bd34b25593f3e99fece50e77d8ffdb98f`: 43/43 PASS, 0 FAIL, 0 SKIP; Node.js 22 |

| BROWSER-001 | InputRouter | Eventos reales DOM en Chromium: teclado, combinación tacto/teclado, multitáctil, cancelación y carrera | PASS (Chromium headless/CI) | Run #37 (`53183564577`), commit `249d9fd2fd95dcb48e374b8b63ec134214903c78`; harness local HTTP. No carga Cesium ni la página completa del juego |
| CI-006 | Automatización | Suite Node + smoke test Chromium | PASS | Run #37: 47/47 Node PASS y salida BROWSER PASS; Ubuntu 24.04, Node 22, Chromium |

| APP-006 | Navegador/datos | Carga de las ocho zonas municipales y OSM reales en Next v0.8 | NOT RUN | El smoke test simula los endpoints para aislar la integración; falta validar disponibilidad, CORS, contenido y geometría real |
| BROWSER-002 | Next v0.8 | Integración de la página completa con Cesium, avatar, movimiento, controles y cámara | PASS (Chromium headless/CI) | Run #45 (`53183902989`), commit `46e016293d7ba5d3d2470f7a5afd3f72920eea13`; 3D Tiles/OSM simulados, no prueba de datos reales |
| CI-007 | Automatización | Suite Node + harness DOM + Next v0.8 con Cesium | PASS | Run #45: 47/47 Node PASS; InputRouter BROWSER PASS; Next v0.8 BROWSER PASS; Ubuntu 24.04, Node 22, Chromium |

| GEO-007 | Vertical | Parser ASC EGM08-REDNAP, interpolación bilineal y convención h=H+N | PASS (Node.js/CI sintética) | Run #53: 10 pruebas con rejillas sintéticas; no usa el archivo IGN real |
| GEO-008 | Vertical | Validar parser con rejilla oficial IGN EGM08-REDNAP y muestra de Madrid | NOT RUN | Requiere incorporar/descargar el ASC oficial y comprobar su hash/metadata; no declarar validación real |
| CI-008 | Automatización | Suite completa tras añadir parser geoidal | PASS | Run #53 (`53184184713`), commit `916c47ca821f22dd214b6c395fa89367e09f3655`: 57/57 Node PASS + BROWSER PASS + NEXT v0.8 BROWSER PASS |

| GROUND-009 | Muestreo de suelo | Pasar las cinco entidades del avatar como `objectsToExclude` a Cesium | PASS (Node.js/CI) | Run #75: prueba unitaria verifica el segundo argumento; la API con edificios reales sigue NOT RUN |
| GROUND-010 | Suelo / tejados | Rechazar ascensos mayores de 0,45 m por muestra | PASS (Node.js/CI sintética) | Run #75: límites de subida, pendiente pequeña y descenso; no prueba MDT ni geometría municipal |
| UI-011 | Controles | Etiquetar ◀ ▶ como desplazamiento lateral | PASS (Chromium headless) | Run #75: el botón lateral activa movimiento y orienta el avatar en esa dirección |
| VIS-004 | Avatar | Situar y actualizar la sombra a suelo + 0,03 m | PASS (Chromium headless simulado) | Run #75: altura de sombra coincide con la cota reportada por el avatar |
| BOOT-003 | Arranque | Mostrar aviso HTTP(S) al abrir por `file://` | PASS (Chromium headless) | Run #75: script clásico muestra el aviso antes de la carga del módulo |
| HOME-002 | Reinicio | Volver al punto de inicio y volver a muestrear el suelo | PASS (Chromium headless simulado) | Run #75: contador de muestreo aumenta tras pulsar Reiniciar |
| CI-009 | Automatización | Suite completa de Next v0.9 y pruebas de interacción | PASS | Run #75 (`53185957666`), commit `2f1b2901e2fe59bf5ddbb99244e0ddc3ac34e63d`: 70/70 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS |
| APP-007 | Datos reales | Validar muestreo, altura y movimiento con los ocho tilesets/OSM reales | NOT RUN | El smoke test intercepta y simula las respuestas geográficas |
| ANDROID-001 | Dispositivo | Validar controles, cámara, sombra y reinicio en Android | NOT RUN | Requiere ejecutar la build en dispositivo físico |

| REPO-001 | Estructura | Sustituir HTML Next v0.4–v0.8 por `index.html` | PASS | Árbol `main` verificado: una sola página Next en raíz; versiones anteriores retiradas |
| REPO-002 | Historial | Preservar hitos v0.4–v0.9 mediante tags Git | PASS | Tags v0.4, v0.5, v0.6, v0.7, v0.8 y v0.9 existen; v0.6–v0.8 son snapshots que omiten solo el workflow CI por límite de permisos |
| LEGACY-001 | Archivo | Verificar integridad de `legacy/Game.zip` | PASS | ZIP de 2.184.935 bytes, 12 entradas, CRC correcto |
| LEGACY-002 | Archivo | Extraer Legacy Game sin `__pycache__` ni `.pyc` y retirar ZIP | PASS | 11 archivos extraídos en `legacy/Game/`; ZIP retirado; árbol remoto sin bytecode/caché |
| LEGACY-003 | Sintaxis | Revisar scripts y datos de Legacy Game | PASS (estática) | 6 JS pasan `node --check`; conversor Python compila; JSON parsea 1.745 + 2.247 registros. No prueba funcional de Legacy |
| CI-010 | Automatización | CI v0.9 y consolidación del repositorio | PASS | Run #85 (`53186641885`): 70/70 Node PASS, InputRouter BROWSER PASS, INDEX v0.9 BROWSER PASS y job de consolidación PASS |

| CI-011 | Automatización | CI limpia después de consolidar index.html y extraer Legacy | PASS | Run #88 (`53186924320`), commit `98607688beece88d77c7a7ec0c3251dee5ed41ad`: 70/70 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS |


| I3S-001 | Edificios | Cargar la capa oficial MODELADO_3D_MADRID y hacer streaming de geometrías/nodos | PASS (Chromium móvil emulado) | Workflow I3S #6 (`53205001096`), CesiumJS 1.148.1, viewport 412×915 DPR2: 113 geometrías, 36.169.260 bytes, 53 páginas de nodos, 262 eventos visibles, 0 HTTP no satisfactorios y 0 errores JS |
| I3S-002 | Geodesia | Conversión de alturas I3S EGM96 mediante rejilla local y Web Worker | PASS (Chromium/CI) | Capa declara EGM96_height / WKID 5773; 1 geoid tile; 0 teselas fallidas y 0 errores. Se corrigió la proyección no clonable |
| CI-012 | Automatización | Suite completa tras integrar I3S y corregir proyección EGM96 | PASS | Run #307 (`53205001038`), commit `0cd624ba6d847b1ffac33db47c2c372db01cfec8`: 125/125 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS |
| ANDROID-002 | Dispositivo | Validar edificios I3S, controles, FPS, RAM y estabilidad en Android físico | NOT RUN | Chromium móvil emulado no sustituye al Xiaomi/Android real |
| I3S-003 | Cobertura | Comprobar continuidad de edificios en todos los distritos de Madrid | NOT RUN | La prueba valida streaming en la vista/ventana de cámara del test; no recorre toda la extensión municipal |

| I3S-003 | Cobertura | Streaming visible de edificios en cinco zonas de Madrid | PASS (Chromium móvil emulado) | Workflow I3S #9 (`53208496394`): Centro +117, Fuencarral-El Pardo +119, Hortaleza +102, Villa de Vallecas +114, Latina +121; 158 geometrías solicitadas, 69 páginas de nodos, 0 teselas fallidas, 0 errores JS. No prueba cobertura municipal completa |
| GEO-008 | Geodesia | Verificar rejilla EGM96 y comparar ondulación con EGM08-REDNAP | PASS (CI/GDAL) | Workflow #12 (`53208746748`): rejilla NGA 1440×721 y SHA-256 validado; diferencia N08−N96 entre −0,6126 y −0,8205 m en ocho puntos. Modelos separados; cada fuente se convierte con su propio geoide a WGS84 elipsoidal |
| GEO-009 | Altimetría | Comparar bases I3S y terreno MDT02 en puntos coincidentes | NOT RUN | Aún no se ha extraído una cota de base I3S y una muestra MDT02 verificadas en la misma coordenada; el WCS del smoke test integrado es simulado |
| COLL-001 | Colisión | Impedir que el jugador atraviese edificios I3S | BLOCKED | No existe collider horizontal. `Scene.pickFromRay` de Cesium es API privada; investigar huellas 2D municipales enlazadas por `ID_3D` |
| CI-013 | Automatización | Suite completa tras ampliar puntos geoidales y test multidistrito | PASS | Run #314 (`53208746795`): 125/125 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS |

| FOOTPRINT-001 | Datos | Descargar e inspeccionar el ZIP municipal de huellas 2D con ID_3D | BLOCKED | Workflow dedicado #2 (`53209249330`): HTTP 403 Access Denied desde GitHub Actions, también con User-Agent y Referer de navegador; ZIP no inspeccionado en esta ejecución |
| COLL-001 | Colisión | Crear colliders horizontales a partir de huellas municipales | BLOCKED | La ficha oficial confirma polígonos 2D con `ID_3D`, pero el ZIP no se puede descargar desde el runner; no se ha implementado ni validado collider |

| TERRAIN-001 | Terreno | Descargar tesela WCS IGN real, muestrear altura y construir malla Cesium | PASS (Chromium/CI) | Workflows #7 (`53209711097`, `53209710916`): tesela 500×500 a 2 m, 250.000 celdas, muestra H=648,227449 m, 9 teselas reales cargadas, 0 fallos, segunda actualización reutiliza 9, 9 primitivas y 0 errores JS |
| GEO-010 | Geodesia | Convertir muestra WCS real con rejilla EGM08-REDNAP | PASS parcial (CI) | En −3.703790°, 40.416780°: N=51,111680 m; h=699,339129 m. El WCS no declara VCS explícito; etiqueta REDNAP inferida |
| FOOTPRINT-001 | Datos | Consultar huellas oficiales 2D por ZIP o FeatureServer/MapServer | BLOCKED | Workflow #5 (`53209988339`): ZIP SHP_ID3D y cinco endpoints (incl. EDIFICIOS_ALTURAS con `ID_3D`/`Z_EDIFICIO_HUELLA`) devuelven HTTP 403 desde runner; solo metadata pública visible |
| COLL-001 | Colisión | Crear colliders horizontales a partir de huellas municipales | BLOCKED | No hay geometría descargable validada; requiere huellas con `ID_3D` o copia local verificable |
| CI-014 | Automatización | Suite completa tras ampliar test de WCS real y conversión EGM08 | PASS | Run #333 (`53209710962`): suite Node, InputRouter BROWSER e INDEX v0.9 BROWSER PASS |

| INTEG-001 | Integración | Cargar edificios I3S oficiales y MDT02 WCS real simultáneamente en Cesium | PASS (Chromium móvil emulado) | Workflow #1 (`53210144390`): WCS HTTP 200, 1 tesela MDT activa; jugador groundHeight 700,1 m; 44 teselas I3S, 898 eventos visibles, 141 geometrías/48.709.252 bytes, 70 páginas, 0 fallos, 0 errores JS, WebGL2 y 102 frames; cinco distritos con eventos positivos |
| CI-015 | Automatización | Suite principal después del test integrado de fuentes reales | PASS | Run #343 (`53210144454`): Node, InputRouter BROWSER e INDEX v0.9 BROWSER PASS |


## Iteración de huellas y colisionadores (2027-01-01)

| ID | Área | Prueba | Estado | Evidencia / condición |
|---|---|---|---|---|
| COLL-002 | Datos | Integridad e inspección de ZIP oficiales de huellas y alturas | PASS | ZIP íntegros; 153.123 huellas PolygonZ EPSG:25830 y 492.776 registros ALTURAS |
| COLL-003 | Datos | Cruce de huellas y ALTURAS por ID_3D | PASS parcial | 130.611 IDs coincidentes; 22.512 huellas sin altura enlazada |
| COLL-004 | Geodesia | Contraste de Z_HUELLA con MDT02 WCS real en cinco distritos | PASS parcial | Workflow #2 `53212510532`; diferencias +0,305 a +1,849 m; datum WCS todavía inferido |
| COLL-005 | Datos | Generador de teselas CPU con shapefiles sintéticos | PASS | Workflow #2 `53212680651`; valida ZIP, cruce ID, delta-coding, gzip y altura máxima |
| COLL-006 | Física | Runtime CPU punto-en-polígono | PASS (unitaria) | Suite #366 `53213175502`; 133/133 Node PASS; gzip, holes, multipartes, radio, teselas vacías, caché LRU y errores |
| COLL-007 | Datos | Generar e inspeccionar 473 teselas reales desde ZIP de Biblioteca | PASS (exploratoria local) | 136.567 copias de huellas, 2.481.585 vértices, 10.973.276 bytes gzip; cinco controles dentro de su huella |
| COLL-001 | Física | Colisiones jugables con edificios | NOT RUN | Runtime aún no conectado al jugador y paquete real aún no versionado en el juego |
| PLAY-005 | Juego | Movimiento a pie bloqueado por huellas reales | NOT RUN | Requiere publicar paquete, conectar precarga fail-closed y prueba de navegador |
| PERF-004 | Rendimiento | Coste de consulta de colisión en dispositivo Android | NOT RUN | Requiere paquete integrado y prueba en dispositivo objetivo |

La cobertura de las 22.512 huellas sin altura enlazada sigue sin fallback validado; no se asigna altura inventada. Las pruebas de runtime son unitarias y no equivalen a colisión jugable.


## Integración del runtime CPU con el jugador (2027-01-01)

| ID | Área | Prueba | Estado | Evidencia / condición |
|---|---|---|---|---|
| COLL-008 | Integración | Conectar runtime CPU al bucle de movimiento mediante `?collisions=1` | PASS (Chromium, sintético) | Workflow browser #2 `53213507843`; una huella gzip sintética detiene el movimiento del jugador |
| PLAY-005 | Juego | Avance a pie bloqueado por una huella cargada | PASS (Chromium, sintético) | Mismo workflow; posición del jugador permanece estable y velocidad vuelve a cero |
| COLL-009 | Resiliencia | Movimiento fail-closed cuando no existe manifiesto de colisiones | PASS (Chromium) | Workflow browser #5 `53213724897`; jugador detenido y sin excepciones JS |
| COLL-001 | Física | Colisiones jugables con edificios municipales reales | NOT RUN | Falta publicar el paquete real de 473 teselas y probar movimiento con él |
| PERF-005 | Rendimiento | Coste de colisión CPU con teselas municipales reales en Android | NOT RUN | Requiere paquete real y dispositivo objetivo |

La prueba sintética valida el cableado del bucle y el algoritmo de consulta, no la cobertura de los edificios reales. El flag `?collisions=1` permanece desactivado por defecto.


## Estado vigente de colisiones CPU v2 (2027-01-01)

Esta sección es la referencia actual; las filas COLL-001 anteriores reflejan etapas históricas de investigación y quedan supersedidas.

| ID | Área | Prueba | Estado | Evidencia / limitación |
|---|---|---|---|---|
| COLL-001 | Física | Colisión jugable contra edificios municipales reales | NOT RUN | El paquete real está generado localmente, pero aún no está publicado en `data/buildings/colliders-v2.pack` |
| COLL-002 | Datos | Integridad y lectura de huellas y ALTURAS | PASS | 153.123 huellas PolygonZ, 492.776 filas ALTURAS; 0 discrepancias en `ALTURA = Z_CAMB_ALT - Z_HUELLA` |
| COLL-003 | Datos | Cruce de huellas con ALTURAS y cobertura de fallback | PASS parcial | 130.611 huellas con ALTURA relativa; 22.512 con fallback topZ-terreno inferido |
| COLL-004 | Geodesia | Contraste de Z superior con MDT02 real | PASS parcial | Workflow #8 `53214574391`: 40/40 WCS válidos; 20 emparejados, residual máximo absoluto 3,72 m; VCS sigue inferido |
| COLL-005 | Datos | Generador y formato binario MDCOLV2 | PASS (fixture) | Builder #14 `53215940194`; fixture verifica offsets, cabecera, manifiesto, bloques gzip y verificador completo |
| COLL-006 | Runtime | Caché LRU, holes, multipartes y fallback de altura | PASS (Node.js/CI) | Suite principal #447 `53216552227`: 136/136 PASS, 0 FAIL, 0 SKIP; InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS |
| COLL-007 | Datos | Integridad estructural del paquete real local | PASS (local) | `verify_building_colliders_pack.py`: 497 bloques gzip, 159.734 copias, 153.123 huellas únicas, offsets y recuentos verificados; 40 controles dentro de sus polígonos |
| COLL-008 | Integración | Bloqueo del jugador ante huella sin ALTURA usando topZ-terreno | PASS (Chromium, sintético) | Browser #18 `53216382944`; pack generado por builder Python desde PolygonZ; móvil emulado 412×915/DPR2, joystick táctil, MDT02 y margen de 4 m |
| COLL-009 | Resiliencia | Movimiento fail-closed cuando no está el paquete | PASS (Chromium) | Browser #18 `53216382944`; fail-closed con paquete ausente en viewport móvil, sin excepciones JS |
| COLL-010 | Datos | Fallback conservador de 4 m para edificios sin ALTURA | PASS (contraste + sintético) | 16/20 controles sin ALTURA quedan por encima de 1,65 m tras el margen; no es un VCS oficial |
| PERF-005 | Rendimiento | Coste del paquete real en Android | NOT RUN | Requiere publicar el paquete y probar en dispositivo objetivo |

El flag `?collisions=1` permanece optativo. Los PASS de Chromium usan un paquete sintético; el PASS local de integridad usa el paquete municipal generado en el entorno de trabajo. Ninguno equivale todavía a aceptar colisiones reales dentro del juego.


## Rendimiento local de colisionadores

| ID | Área | Prueba | Estado | Evidencia / limitación |
|---|---|---|---|---|
| PERF-006 | Rendimiento | Consulta CPU en la tesela municipal más densa | PASS (microbenchmark Node/Linux) | 2.764 huellas; 5.000 consultas; media 0,025 ms, p95 0,0354 ms, p99 0,0934 ms; no equivale a Android |


## Verificación del paquete municipal publicado (2027-01-02)

| ID | Área | Prueba | Estado | Evidencia / limitación |
|---|---|---|---|---|
| COLL-007 | Datos | Verificar el paquete MDCOLV2 publicado en main | PASS (GitHub Actions) | Run builder 53217213376: 12.641.691 bytes, 497 teselas, 153.123 huellas únicas, 130.611 con ALTURA, 22.512 fallback; verificador estructural status PASS |
| COLL-011 | Runtime | Cargar y consultar el paquete municipal real en Chromium | PASS (Chromium móvil emulado 412×915/DPR2) | Browser run 53217570277: 497 teselas/153.123 huellas; ID 10076933 bloquea con ALTURA relativa 2,93 m; ID 10148193 bloquea con fallback topZ-terreno inferido 28,157 m en la cota de terreno de prueba 650,123 m |
| COLL-008 | Integración | Bloqueo del bucle de movimiento del jugador con fixture | PASS (Chromium móvil emulado) | Run 53217570277: prueba sintética existente de movimiento, joystick táctil y fail-closed |
| CI-016 | Automatización | Suite principal después de añadir test del paquete real | PASS | Run 53217570309: 136/136 Node PASS, 0 FAIL; InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS |

**Límite importante:** COLL-011 prueba el runtime de colisiones directamente contra dos huellas municipales reales en Chromium; no prueba todavía el bucle de movimiento del jugador situado en esas coordenadas reales. Por tanto **COLL-001 (colisión jugable municipal integrada) sigue NOT RUN**. El fallback continúa siendo inferido y depende de la muestra MDT02 suministrada; no se declara datum vertical oficial. Android físico/Xiaomi y rendimiento Android: **NOT RUN**.


## Aceptación integrada con paquete municipal real (2027-01-02)

Las filas históricas COLL-001 anteriores quedan supersedidas por el resultado siguiente.

| ID | Área | Prueba | Estado | Evidencia / limitación |
|---|---|---|---|---|
| COLL-001 | Juego/física | Jugador bloqueado por edificios municipales reales dentro del bucle de movimiento | PASS (Chromium móvil emulado + WCS IGN real) | Workflow #25 `53219235871`: ID 10076933 con ALTURA 2,93 m bloquea tras 0,465 m; ID 10058541 con fallback topZ−MDT02−4 m ≈16,103 m bloquea tras 0,310 m. Velocidad final 0 en ambos |
| COLL-012 | Geodesia/terreno | Muestrear MDT02 real en las coordenadas de los controles de colisión | PASS (WCS real) | Dos teselas WCS HTTP 200; H=653,545077 m y H=639,687180 m; conversiones elipsoidales mediante EGM08 local. VCS REDNAP continúa inferido |
| COLL-013 | Integración | Cargar pack municipal y bloquear jugador con ALTURA enlazada y fallback | PASS (Chromium 412×915 DPR2) | Paquete 12.641.691 bytes, 497 teselas, 153.123 huellas; IDs bloqueados 10076933 y 10058541 |
| CI-017 | Automatización | Suite principal después del test integrado de jugador/MDT02 | PASS | Run `53219015899`: 136/136 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS |
| ANDROID-003 | Dispositivo | Repetir colisiones, controles, FPS y memoria en Xiaomi/Android físico | NOT RUN | Chromium móvil emulado no equivale a dispositivo físico |

### Observaciones del control fallback

El control `10148193` no se acepta como positivo: MDT02 real H=682,216 m y topZ=682,28 m; el fallback conservador no estima una altura superior a la del avatar y no bloquea. Esto evita un falso positivo, pero muestra que las 22.512 huellas sin ALTURA no tendrán todas una colisión vertical afirmativa. La cobertura de fallback debe evaluarse con controles WCS adicionales, sin relajar el margen ni atribuir datum oficial a topZ.

Los primeros fallos de la prueba integrada fueron del propio test harness (conversión grados→metros y punto de aproximación calculado desde bbox en vez del borde local), no del motor. El workflow final #25 `53219235871` terminó PASS. Android físico/Xiaomi y rendimiento real permanecen NOT RUN.


## Aceptación topológica del paquete municipal real (2027-01-02)

| ID | Área | Prueba | Estado | Evidencia / limitación |
|---|---|---|---|---|
| COLL-014 | Colisión/topología | Runtime real en límites entre teselas y huecos interiores de huellas municipales | PASS (Node.js + paquete real) | Workflow específico #28 `53220800484`: 6.384 huellas aparecen en más de una tesela; ID_3D 10047265 bloquea a ambos lados de E=430.000 m en 429_4480/430_4480; el hueco del ID_3D 10044904 devuelve `clear` en E=429.404,84 m, N=4.479.941,49 m. |
| CI-018 | Automatización | Suite principal y pruebas específicas de colisión tras añadir topología real | PASS | Run #469 `53220800406`: 137/137 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. Workflow de colisiones #28 `53220800484`: PASS, incluyendo dos controles integrados jugador+WCS real y COLL-014. |

**Alcance:** COLL-014 prueba la consulta CPU del runtime con el paquete municipal real en un límite de tesela y en un hueco real. No prueba todavía movimiento continuo del jugador atravesando todos los límites, esquinas, multipolígonos ni todas las teselas. Android físico/Xiaomi y rendimiento Android permanecen **NOT RUN**.


## Límites verticales/horizontales y búsqueda de multipartes (2027-01-02)

| ID | Área | Prueba | Estado | Evidencia / limitación |
|---|---|---|---|---|
| COLL-014 | Colisión/topología | Runtime real en límites verticales y horizontales y huecos interiores | PASS (Node.js + paquete real) | Workflow específico #30 `53221529736`: ID_3D 10047265 bloquea a ambos lados de E=430.000 m en 429_4480/430_4480; ID_3D 10045042 bloquea a ambos lados de N=4.480.000 m en 429_4479/429_4480; el hueco del ID_3D 10044904 devuelve `clear`. 6.384 huellas están compartidas entre teselas. |
| COLL-015 | Geometría | Localizar una huella municipal real con dos partes exteriores independientes y comprobar ambas | NOT RUN | La búsqueda heurística del paquete no encontró un control multipartes colisionable (`realMultipartChecks=0`). No demuestra que no existan; las pruebas sintéticas de multipartes siguen PASS. |
| CI-019 | Automatización | Suite principal y pruebas específicas tras ampliar límites en ambos ejes | PASS | Run #474 `53221529725`: 137/137 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. Workflow de colisiones #30 `53221529736`: PASS, incluyendo dos límites de tesela, hueco real y aceptación jugador+WCS. |

**Alcance:** se han probado consultas CPU del runtime a ambos lados de dos límites de tesela reales y en un hueco real. No se ha probado movimiento continuo del jugador atravesando todos los límites ni esquinas de cuatro teselas. La aceptación de multipartes con una geometría municipal real sigue **NOT RUN**.


## Integración simultánea de fuentes reales y colisión del jugador (2027-01-02)

| ID | Área | Prueba | Estado | Evidencia / limitación |
|---|---|---|---|---|
| INTEG-002 | Integración real | I3S Madrid + WCS IGN MDT02 + paquete MDCOLV2 + jugador en una misma sesión | PASS (Chromium móvil emulado) | Workflow específico #32 `53222245755`: 266 solicitudes I3S, 196 geometrías/67.334.509 bytes, 69 node pages, 1.050 eventos visibles, 0 teselas fallidas, 2 WCS HTTP 200 y 0 errores JS. ID_3D 10076933 se bloquea tras 0,465 m; ID_3D 10058541 tras 0,310 m; velocidad final 0 en ambos. |
| CI-020 | Automatización | Suite principal y aceptación integrada de las tres fuentes reales | PASS | Run #479 `53222245746`: 137/137 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. Workflow específico #32 PASS. |

**Alcance:** INTEG-002 demuestra coexistencia de las tres fuentes y colisión de dos controles reales en Chromium móvil emulado. No es aceptación en Android físico, no demuestra cobertura total de Madrid ni estabilidad prolongada en recorridos largos. VCS vertical y fallback topZ-terreno mantienen evidencia **INFERRED** donde ya estaba documentado.


## Estabilidad multidistrito de las tres fuentes reales (2027-01-02)

| ID | Área | Prueba | Estado | Evidencia / limitación |
|---|---|---|---|---|
| INTEG-003 | Integración/streaming | Cambio de cámara y jugador por cinco distritos con I3S, WCS y colisionadores activos | PASS (Chromium móvil emulado) | Workflow específico #33 `53222888099`: Centro, Vallecas, Fuencarral-El Pardo, Hortaleza y Latina; 5/5 WCS HTTP 200; cinco teselas de colisión cargadas; 365 solicitudes I3S, 276 geometrías/94.005.811 bytes, 88 node pages, 2.139 eventos visibles acumulados, 0 teselas fallidas y 0 errores JS. Los dos controles de colisión reales siguen PASS. |
| CI-021 | Automatización | Suite principal y aceptación multidistrito de las fuentes reales | PASS | Run #482 `53222888106`: 137/137 Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. Workflow específico #33 PASS. |

**Alcance:** INTEG-003 verifica cinco ventanas de cámara/distritos en una sesión, no un recorrido continuo por todo Madrid. Android físico/Xiaomi, rendimiento real y cobertura completa municipal siguen **NOT RUN**.


## Geometría de cubiertas y auditoría de asociación espacial (2027-01-02)

| ID | Área | Prueba | Estado | Evidencia / limitación |
|---|---|---|---|---|
| DATA-HEIGHT-001 | Calidad de datos | Comprobar si el ID_3D de ALTURAS_EDIFICIOS identifica la huella que contiene cada polígono | PASS (hallazgo reproducido) | Muestra reproducible de 80 parches: 27 IDs no corresponden a la huella que contiene geométricamente el parche; en esos 27 casos otra huella cubre el parche completo. No extrapolar el 33,75% a toda la ciudad. |
| ROOF-001 | Builder | Reasignación por STRtree, recorte a huella y rechazo de solapes ambiguos | PASS (fixture PolygonZ) | Workflow cubiertas #1 `53226237337`: 5 parches; 3 reasignados/aceptados, 1 ambiguo rechazado, 1 sin huella rechazado. |
| ROOF-002 | Runtime | Sampler local de parches, MDT02 requerido, huecos, borde seguro y errores de paquete | PASS (Node.js) | Workflow cubiertas #1: 6/6 pruebas PASS. El runtime es de solo lectura y no está conectado al movimiento del jugador. |
| ROOF-003 | Datos reales | Generación completa del paquete MDROOF1 y verificación de cada bloque gzip, offset, anillo y recuento | PASS (local) | Archivo 31.320.598 bytes, 473 teselas, 490.762 parches aceptados, 172.209 reasignados, 21 ambiguos y 1.993 sin huella. Verificador independiente PASS: 502.477 copias, 490.762 piezas únicas, 523.545 anillos y 6.361.228 vértices. El pack aún no está publicado en el repo. |
| ROOF-004 | Jugabilidad | Escalar y caminar por cubiertas reales con transiciones de altura, bordes y huecos | NOT RUN | No se ha conectado aún el sampler al jugador; faltan accesos de escalada y aceptación de movimiento. |
| COLL-HEIGHT-001 | Colisión vertical | Aceptación de la asociación de alturas de todos los colliders MDCOLV2 | NOT RUN | El paquete v2 usa el ID_3D de una unión INTERSECT uno-a-uno. Se requiere reconstruir alturas por solape geométrico y repetir los controles reales. |

**Criterio de seguridad:** solo los parches que se asignen sin ambigüedad a una huella y queden recortados a ella podrán ser candidatos a superficie transitable. Las zonas sin parche, con asociación dudosa o sin MDT02 local permanecerán no transitables.


| ROOF-005 | Geodesia de cubiertas | Contrastar Z_CAMB_ALT con WCS IGN MDT02 en cinco parches reales interiores | PASS (Chromium/Node CI) | Workflow WCS #1 `53226881185`: 5/5 muestras HTTP 200 en Centro, Fuencarral-El Pardo, Hortaleza, Vallecas y Latina. Diferencias Z_CAMB_ALT−MDT02: 32,066; 5,507; 28,192; 17,085; 7,372 m. VCS de Z_CAMB_ALT sigue INFERRED. |

**Alcance de ROOF-003/005:** la generación y lectura del paquete real se hicieron localmente con los ZIP de Biblioteca; el paquete binario todavía no está en el repositorio. ROOF-005 comprueba plausibilidad vertical en cinco controles, no una declaración oficial de datum. Escalada y paseo de jugador siguen **NOT RUN**.
