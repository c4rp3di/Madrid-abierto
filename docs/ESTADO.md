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
