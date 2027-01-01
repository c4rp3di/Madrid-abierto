# Madrid Abierto — Fuentes de datos

**Revisión:** 2027-01-01.  
Este inventario documenta fuentes candidatas y hallazgos de investigación. Su inclusión no implica que estén descargadas, integradas o validadas en el motor.

## 1. Geoportal de Madrid — 3D Tiles

Servicios ArcGIS 3D Tiles municipales:

1. ZONA1 — https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/ZONA1/3DTilesServer/tileset.json
2. ZONA2 — https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/ZONA2/3DTilesServer/tileset.json
3. ZONA3 — https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/ZONA3/3DTilesServer/tileset.json
4. ZONA4 — https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/ZONA4/3DTilesServer/tileset.json
5. ZONA5 — https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/ZONA5/3DTilesServer/tileset.json
6. ZONA6 — https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/ZONA6/3DTilesServer/tileset.json
7. ZONA7 — https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/ZONA7/3DTilesServer/tileset.json
8. ZONA8_PRO35 — https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/ZONA8_PRO35_servicio/3DTilesServer/tileset.json

Ortofoto municipal 2024:
https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/ORTOFOTO_2024_03_20_tif/MapServer

Uso previsto: escenario visual y streaming. No asumir que las teselas visuales proporcionan colisión física o suelo fiable.

## 2. Geoportal — edificios LOD2 y Multipatch

Ficha LOD2:
https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=ece2d15a-d16f-46e8-aaec-9576771b9997

Descargas:
- Modelo 3D: https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/I3S_SLPK/MODELADO_3D_MADRID.zip
- Construcciones en obras: https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/CARTOGRAFIA/CARTOGRAFIA_ACTUALIZADA/3D_EDIFICACIONES_CONSTRUCCIONES/I3S_SLPK/MODELADO_3D_MADRID_EN_CONSTRUCCION.zip

Hallazgos:
- Edificios/construcciones LOD2 derivados de restitución de cubiertas a escala 1:1000, EPSG:25830.
- Existe capa poligonal 2D relacionada mediante `ID_3D`.
- La metadata XML consultada declara el elemento vertical como ausente (`nilReason="missing"`); no debe suponerse un datum vertical.
- La ficha 3D ofrece Multipatch por distritos/manzanas y Shapefile/IFC; se identificaron 21 ZIP distritales con tamaño agregado aproximado de 231.56 MB (estimación del inventario inspeccionado).
- Los Multipatch no incluyen por sí mismos MDT ni una declaración vertical suficiente para fijar sus cotas absolutas.
- Las mallas pueden contener anillos, huecos, superficies no planas y geometrías problemáticas. No triangular de forma ingenua ni convertir toda superficie en collider sin validación.

## 3. MDT municipal actualizado

Ficha:
https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=SPA_28079_SERVICIO_MDT_MOSAICO_ACTUALIZADO

Descarga MDT 1 m:
https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/ELEVACIONES/ACTUALIZADO/MDT/MOSAICO/MDT_1m.zip

Líneas de ruptura:
https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/ELEVACIONES/ACTUALIZADO/LINEAS_RUPTURA/LINEAS_RUPTURA.zip

WMS:
https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows

Datos declarados: vuelos 2023/2024, RMSE Z 0.40 m, CRS horizontal EPSG:25830. El registro ISO 19115 de serie `SPA_28079_SERIE_MDT_MOSAICO_ACTUALIZADO` describe TIN derivados de cartografía restituida a cota suelo, levantamientos y líneas de ruptura; el mosaico se rasteriza en COG y la versión de 1 m se generaliza desde 10 cm mediante vecino más próximo. El registro consultable identifica EPSG:25830 como referencia horizontal, pero no expone un datum vertical ni una transformación. El XML bruto y los tags GeoTIFF siguen pendientes de inspección; no asignar REDNAP por inferencia.

Cuatro controles revisados previamente:
- GI-1 Hortaleza: MDT 695.448486 m frente a H 695.51 m; residual -0.061514 m.
- GI-2 Hortaleza: MDT 694.820190 m frente a H 694.95 m; residual -0.129810 m.
- GI-3 Moratalaz: MDT 671.249573 m frente a H 671.00 m; residual +0.249573 m.
- GI-4 Moratalaz: MDT 671.005798 m frente a H 670.76 m; residual +0.245798 m.

Estadísticos de esa muestra pequeña: media +0.076012 m, MAE 0.171674 m, RMSE 0.189300 m. No aplicar el promedio como corrección vertical: la muestra es pequeña y mezcla referencias de origen.

## 4. Referencia vertical — IGN EGM08-REDNAP

Rejilla oficial:
https://datos-geodesia.ign.es/geoide/ascii/EGM08_REDNAP.asc

Índice:
https://datos-geodesia.ign.es/geoide/ascii/

Cabecera observada: 841 columnas, 541 filas, XLLCENTER=-9.5, YLLCENTER=35, CELLSIZE=0.01666666 grados, NODATA=-999; filas ordenadas desde el noroeste.

Convención: `h = H + N` y `H = h - N`. En Madrid N es aproximadamente +51.11 m; el valor interpolado de la rejilla revisada fue aproximadamente +51.1111268 m. No invertir el signo ni codificar un desplazamiento constante para toda la ciudad. EGM96 no sustituye al modelo oficial EGM08-REDNAP para este proyecto.

## 5. SIGMA — edificios y alturas

Servidor:
https://sigma.madrid.es/hosted/rest/services

Servicio:
`CARTOGRAFIA/EDIFICIOS_ALTURAS/MapServer/0`

La capa consultada es PolygonZ en EPSG:25830, con campos `ALTURA`, `Z_CAMB_ALT`, `Z_HUELLA`, `ORIGEN`, `OBJECTID` e `ID_3D`.

Hallazgos de un ZIP inspeccionado:
- 492,776 entidades, 131,991 IDs únicos, 5,277,414 puntos y 525,696 partes.
- `ALTURA = Z_CAMB_ALT - Z_HUELLA` con error numérico máximo observado de aproximadamente 1.14e-13.
- `Z_HUELLA` procede de una operación espacial sobre huellas y no es una medición independiente del terreno.
- SIGMA puede servir para alturas relativas, bandas de cambio y contraste; no debe utilizarse como cota absoluta sin datum conocido.
- No deduplicar `ID_3D` arbitrariamente: un ID puede asociarse a varias geometrías.

## 6. Catastro INSPIRE

Portal:
https://www.catastro.hacienda.gob.es/webinspire/

Servicios WFS:
- Buildings: https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx
- Cadastral Parcels: https://ovc.catastro.meh.es/INSPIRE/wfsCP.aspx
- Addresses: https://ovc.catastro.meh.es/INSPIRE/wfsAD.aspx

WMS:
http://ovc.catastro.meh.es/cartografia/INSPIRE/spadgcwms.aspx

BU aporta huellas y partes edificatorias, pero Building Extended 2D no equivale a geometría volumétrica ni proporciona por sí sola cotas fiables de cubierta. Respetar límites de consulta, condiciones de licencia y atribución del Catastro.

## 7. IGN y otras capas complementarias

- Catálogo IDEE: https://www.ign.es/web/ign/portal/ide-area-nodo-ide-ign
- WFS transportes: https://servicios.idee.es/wfs-inspire/transportes
- WFS hidrografía: https://servicios.idee.es/wfs-inspire/hidrografia
- CartoCiudad direcciones: https://www.cartociudad.es/wfs-inspire/direcciones
- Ocupación del suelo: https://servicios.idee.es/wfs-inspire/ocupacion-suelo
- PNOA máxima actualidad WMS: https://www.ign.es/wms-inspire/pnoa-ma
- Esri WorldElevation3D: https://elevation3d.arcgis.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer

WorldElevation3D proporciona alturas ortométricas; no mezclar directamente con alturas elipsoidales de Cesium. El IGN publica sus productos geográficos bajo CC BY 4.0 cuando están dentro del ámbito de su licencia; exige reconocimiento visible del origen y, para derivados, indicar «Obra derivada de». Atribución y condiciones: `https://datos-geodesia.ign.es/geoide/Licencia_License/Condiciones_Licencia_License.pdf`.

## 8. Trabajo de validación pendiente

1. Confirmar datum vertical de MDT y edificios con metadata oficial y controles adicionales.
2. Revalidar los cuatro puntos existentes y ampliar la muestra por distritos y tipos de terreno.
3. Comparar huellas/cubiertas Multipatch y SIGMA con MDT, registrando discrepancias.
4. Diseñar conversión vertical explícita y pruebas de signo/unidades.
5. Inspeccionar licencias, redistribución y atribución para cada paquete.
6. Registrar URLs, fecha de consulta, tamaño, hash y versión de cada descarga en el manifiesto de datos.


## Implementación de apoyo EGM08-REDNAP (2027-01-01)

Se añade `src/geo/egm08-rednap.js` para leer ESRI ASCII Grid y muestrear N por interpolación bilineal. La API contempla las dos variantes de origen de rejilla (`corner` y `center`), filas ordenadas de norte a sur y NODATA. Las funciones de altura aplican `h=H+N` y `H=h-N`.

Pruebas sintéticas en `tests/egm08-rednap.test.mjs`: PASS en CI. El ASC oficial del IGN no se almacena todavía en el repositorio y no se ha validado el parser contra ese fichero real. No se aplica ningún offset fijo para Madrid.
