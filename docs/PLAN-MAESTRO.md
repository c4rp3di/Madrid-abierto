# Madrid Abierto — Plan maestro

**Estado del documento:** línea base de planificación.  
**Fecha de revisión:** 2027-01-01.  
**Base Next actual:** `index.html` v0.9 en `main`; hitos v0.4–v0.8 conservados mediante tags Git.

## 1. Objetivo del producto

Madrid Abierto es un videojuego web 3D de mundo abierto ambientado en Madrid. No debe convertirse en un visor cartográfico. La geografía y los edificios reales forman el escenario; una capa de juego independiente controla personaje, cámara, movimiento, colisiones, vehículos, actividades y persistencia.

Prioridad de desarrollo: **jugabilidad primero**. La primera meta funcional es desplazarse a pie con controles táctiles fiables, cámara estable, suelo y colisiones coherentes; después, incorporar el primer coche sobre la misma arquitectura de movilidad que utilizarán los demás vehículos.

## 2. Alcance de juego

- Personaje controlable en tercera persona.
- Joystick táctil y cámara controlada mediante arrastre.
- Movimiento a pie, salto/interacción cuando corresponda y colisiones.
- Entrada y salida de vehículos con controles contextuales.
- Sistema común de movilidad parametrizable para coche, moto, bicicleta, patinete/monopatín, taxi, autobús, camión, helicóptero, avión, tanques y vehículos especiales.
- Más adelante: tráfico, peatones, actividades y mundo vivo.
- Guardado local y reanudación de partida.
- Instalación inicial de datos y funcionamiento offline una vez completada.

Los vehículos no serán minijuegos aislados: compartirán ciclo de vida, entrada/salida, cámara, controles, colisión y estado, con parámetros y controladores específicos por categoría.

## 3. Arquitectura objetivo

CesiumJS y 3D Tiles se encargan del escenario geográfico, visualización y streaming. La simulación del videojuego permanece separada y no depende de la cámara interna de Cesium.

Módulos previstos:
- `WorldOrigin`: origen local y conversión entre coordenadas geográficas, EPSG:25830 y espacio local.
- `GameState`: estado de partida y modo de movilidad.
- `PlayerController` / `MovementController`: movimiento del personaje.
- `VehicleController`: ciclo de vida y control común de vehículos.
- `CameraRig`: cámara de juego independiente.
- `CollisionWorld`: colisionadores simplificados y consultas físicas.
- `SurfaceHeightProvider`: terreno y alturas con datum conocido.
- `src/geo/egm08-rednap.js`: parser ASC, interpolador bilineal y conversión ortométrica/elipsoidal EGM08-REDNAP; todavía no conectado al proveedor de terreno.
- `InputRouter`: entrada táctil, teclado y mandos.
- `SaveGame`: persistencia local.
- `WorldStreamingManager`: carga y descarga por zona y nivel de detalle.

La malla fotogramétrica/LOD2 no se considerará automáticamente una superficie de colisión válida. Los colliders se generarán o derivarán por separado, con validación geométrica.

## 4. Datos y coordenadas

- Proyección de trabajo municipal: EPSG:25830.
- Cesium utiliza coordenadas geográficas/elipsoidales; las alturas ortométricas requieren transformación vertical explícita.
- Modelo geoidal de referencia previsto para Madrid: rejilla oficial EGM08-REDNAP del IGN.
- MDT municipal actualizado de 1 m como candidato principal de terreno, sujeto a verificación de referencia vertical y controles adicionales.
- SIGMA edificios-alturas como fuente auxiliar de alturas relativas y contraste, no como terreno ni cota absoluta sin datum.
- 3D Tiles municipales como escenario visual; Multipatch/SLPK y capas 2D como fuentes para construir paquetes y colisiones después de inspección.
- Catastro e IGN como fuentes complementarias para huellas, direcciones, transportes, hidrografía y contraste.

No se mezclan cotas de fuentes distintas sin documentar datum, unidades, transformación y error.

## 5. Instalación inicial offline-first

En la primera ejecución, el juego debe gestionar automáticamente la descarga de los 21 paquetes Multipatch distritales y los demás datos requeridos por la versión instalada. El jugador no debe tener que descargar ni importar archivos manualmente.

Flujo objetivo:
1. Consultar manifiesto versionado con URL, tamaño esperado, hash, formato, dependencias y licencia.
2. Comprobar conectividad y espacio disponible; informar del tamaño estimado y recomendar Wi-Fi.
3. Descargar de forma reanudable y por distrito/paquete.
4. Validar integridad del ZIP y hashes.
5. Procesar y convertir en workers, sin bloquear el hilo de juego.
6. Crear paquetes runtime separados para geometría visual, colisiones, terreno, índices y metadatos.
7. Guardar en OPFS/IndexedDB según capacidades, solicitar persistencia cuando esté disponible y comprobar cuotas.
8. Verificar los paquetes completos y activar la versión de forma atómica.
9. Limpiar temporales y conservar rollback hasta confirmar la instalación.
10. En siguientes ejecuciones, usar los datos locales; actualizar solo paquetes modificados.

Debe medirse el espacio real antes de iniciar. No se presupone que todos los datos caben en cualquier dispositivo. La descarga podrá permitir jugar en una zona ya preparada mientras continúa el resto, si la coherencia del mundo lo permite. El objetivo final es poder jugar offline tras instalar los datos.

## 6. Fases de desarrollo

| Fase | Objetivo | Criterio de salida |
|---|---|---|
| 0 | Base Next y escena geográfica | Base identificada, carga controlada y diagnóstico |
| 1 | Núcleo a pie | Personaje, joystick, cámara y movimiento integrados y probados |
| 2 | Terreno y colisiones | Suelo municipal y colliders validados en puntos de control |
| 3 | Primer coche | Entrada/salida, conducción, cámara y colisiones |
| 4 | Movilidad terrestre ampliada | Moto, bicicleta, patinete, taxi, autobús, camión y especiales |
| 5 | Vuelo arcade | Helicóptero y avión con controles y límites adecuados |
| 6 | Mundo vivo | Tráfico, peatones y actividades con presupuesto de rendimiento |
| 7 | Persistencia y UX | Instalador, guardado, recuperación y diagnóstico |
| 8 | Optimización y aceptación | Pruebas prolongadas, compatibilidad y paquete de entrega |

No se avanza a una fase dependiente si la anterior no supera sus criterios esenciales.

## 7. Rendimiento y calidad

Objetivos de aceptación, todavía no resultados:
- 30 FPS sostenidos en uso normal.
- Perfil reducido de al menos 24 FPS en escenas exigentes, con degradación temporal limitada.
- Respuesta de controles inferior a 100 ms.
- Cero errores JavaScript no controlados durante las pruebas de aceptación.
- Sesiones de 30 y 60 minutos sin degradación o crecimiento injustificado de memoria.
- Recuperación de conectividad sin perder la partida local.
- Perfiles rendimiento, equilibrado, calidad y automático.

## 8. Privacidad, licencias y atribución

La partida y los datos del jugador deben permanecer en el dispositivo salvo acción explícita del usuario. Las descargas de contenido geográfico se limitan a los proveedores declarados. Cada fuente debe conservar atribución, licencia, fecha, versión y condiciones de redistribución en el manifiesto/documentación.

## 9. Secuencia inmediata del núcleo a pie

1. Extraer la composición de entrada y el paso determinista de movimiento a un módulo independiente de Cesium y del DOM.
2. Probar direcciones, diagonales, zona muerta, carrera, límites temporales y coordenadas.
3. Integrar el módulo en Next sin cambiar todavía la fuente de alturas ni simular colisiones inexistentes.
4. Añadir proveedor de suelo y colisionadores solo después de cerrar la referencia vertical y el formato de geometría.
5. Ejecutar pruebas de navegador y reservar la validación táctil Android para una build compacta.

El `index.html` v0.9 integra `player-controller.js`, `input-router.js`, `camera-rig.js` y `ground-sampler.js`. La revisión v0.9 excluye las cinco entidades del avatar en el muestreo, limita ascensos bruscos a 0,45 m por muestra, corrige las etiquetas laterales, actualiza la sombra a la cota del suelo, muestra aviso al abrir por `file://` y remuestrea al reiniciar. GitHub Actions run #75 ejecutó 70/70 pruebas Node PASS, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS con CesiumJS real y servicios geográficos simulados. Datos municipales reales y Android siguen NOT RUN. Los hitos v0.4–v0.8 se archivaron como tags Git; `main` mantiene únicamente `index.html`. Los tags v0.6–v0.8 son snapshots que omiten solo el workflow de CI por el límite de permisos de la integración, conservando el resto de cada árbol.

## 10. Reglas de ingeniería

- Mantener el motor antiguo como Legacy, separado del motor Next.
- No introducir dependencias ocultas del motor Legacy.
- No declarar una función implementada por existir un módulo o una prueba sintética.
- Registrar cada prueba con versión, entorno, pasos, evidencia y estado PASS/FAIL/BLOCKED/NOT RUN.
- No extrapolar pruebas Node/Linux a rendimiento Android.
- No usar pruebas de proxy como sustituto de GPU, tacto, RAM o temperatura del dispositivo.
- Conservar decisiones y resultados en este repositorio para continuidad.
