import { sampleGeoidUndulation } from './egm08-rednap.js';
import { utm30ToGeographic } from './utm30.js';

/**
 * Convierte una tesela MDT ortométrica en geometría ECEF para Cesium.
 * stride=2 usa una muestra cada 4 m sobre el MDT de 2 m.
 */
export function buildTerrainMeshGeometry({
  grid,
  geoidGrid,
  tileEasting,
  tileNorthing,
  cartesianFromDegrees,
  stride = 2,
  geographicFromUtm = utm30ToGeographic,
  geoidSampler = sampleGeoidUndulation,
  heightOffsetMetres = 0,
} = {}) {
  if (!grid || !(grid.values instanceof Float64Array) ||
      grid.values.length !== grid.ncols * grid.nrows) {
    throw new TypeError('Grid MDT inválida para construir malla');
  }
  if (!geoidGrid || !(geoidGrid.values instanceof Float64Array)) {
    throw new TypeError('Grid EGM08-REDNAP inválida');
  }
  if (typeof cartesianFromDegrees !== 'function') {
    throw new TypeError('Se requiere conversor de coordenadas a Cartesian3');
  }
  if (!Number.isInteger(stride) || stride < 1 ||
      !Number.isFinite(heightOffsetMetres)) {
    throw new RangeError('Parámetros de malla inválidos');
  }

  const columns = [];
  const rows = [];
  for (let column = 0; column < grid.ncols; column += stride) columns.push(column);
  if (columns[columns.length - 1] !== grid.ncols - 1) columns.push(grid.ncols - 1);
  for (let row = 0; row < grid.nrows; row += stride) rows.push(row);
  if (rows[rows.length - 1] !== grid.nrows - 1) rows.push(grid.nrows - 1);

  const width = columns.length;
  const height = rows.length;
  const positions = new Float64Array(width * height * 3);
  const valid = new Uint8Array(width * height);
  let minOrthometricHeight = Infinity;
  let maxOrthometricHeight = -Infinity;

  for (let outRow = 0; outRow < height; outRow++) {
    const sourceRow = rows[outRow];
    const northing = grid.northCenter - sourceRow * grid.cellSize;
    for (let outColumn = 0; outColumn < width; outColumn++) {
      const sourceColumn = columns[outColumn];
      const easting = grid.westCenter + sourceColumn * grid.cellSize;
      const sourceIndex = sourceRow * grid.ncols + sourceColumn;
      const orthometric = grid.values[sourceIndex];
      const targetIndex = outRow * width + outColumn;
      if (!Number.isFinite(orthometric) ||
          (grid.noDataValue !== null && orthometric === grid.noDataValue)) continue;

      const geographic = geographicFromUtm(easting, northing);
      const longitude = geographic.longitudeDegrees;
      const latitude = geographic.latitudeDegrees;
      const undulation = geoidSampler(geoidGrid, longitude, latitude);
      if (!Number.isFinite(undulation)) continue;
      const ellipsoidal = orthometric + undulation + heightOffsetMetres;
      const cartesian = cartesianFromDegrees(longitude, latitude, ellipsoidal);
      if (!cartesian || !Number.isFinite(cartesian.x) ||
          !Number.isFinite(cartesian.y) || !Number.isFinite(cartesian.z)) continue;

      const positionIndex = targetIndex * 3;
      positions[positionIndex] = cartesian.x;
      positions[positionIndex + 1] = cartesian.y;
      positions[positionIndex + 2] = cartesian.z;
      valid[targetIndex] = 1;
      minOrthometricHeight = Math.min(minOrthometricHeight, orthometric);
      maxOrthometricHeight = Math.max(maxOrthometricHeight, orthometric);
    }
  }

  const indexList = [];
  for (let row = 0; row < height - 1; row++) {
    for (let column = 0; column < width - 1; column++) {
      const topLeft = row * width + column;
      const topRight = topLeft + 1;
      const bottomLeft = (row + 1) * width + column;
      const bottomRight = bottomLeft + 1;
      if (!valid[topLeft] || !valid[topRight] || !valid[bottomLeft] || !valid[bottomRight]) continue;
      // El grid ASC comienza al norte y crece hacia el sur: este orden mantiene normales hacia arriba.
      indexList.push(topLeft, bottomLeft, topRight, topRight, bottomLeft, bottomRight);
    }
  }
  if (!indexList.length) throw new RangeError('La tesela no contiene celdas triangulables');

  return Object.freeze({
    positions,
    indices: Uint32Array.from(indexList),
    width,
    height,
    vertexCount: valid.reduce((sum, value) => sum + value, 0),
    triangleCount: indexList.length / 3,
    minOrthometricHeight,
    maxOrthometricHeight,
    horizontalCrs: 'EPSG:25830',
    verticalDatum: 'ELLIPSOIDAL_WGS84',
    sourceVerticalDatum: 'ORTHOMETRIC_EGM08_REDNAP',
    stride,
  });
}

/** Crea un Primitive Cesium de color uniforme a partir de la geometría ECEF. */
export function createCesiumTerrainPrimitive(Cesium, mesh, {
  color = Cesium.Color.fromBytes(110, 125, 105, 72),
  asynchronous = true,
} = {}) {
  if (!Cesium?.Geometry || !Cesium?.Primitive || !mesh?.positions || !mesh?.indices) {
    throw new TypeError('Cesium o geometría de terreno no disponibles');
  }
  const geometry = new Cesium.Geometry({
    attributes: {
      position: new Cesium.GeometryAttribute({
        componentDatatype: Cesium.ComponentDatatype.DOUBLE,
        componentsPerAttribute: 3,
        values: mesh.positions,
      }),
    },
    indices: mesh.indices,
    primitiveType: Cesium.PrimitiveType.TRIANGLES,
    boundingSphere: Cesium.BoundingSphere.fromVertices(mesh.positions),
    vertexFormat: Cesium.PerInstanceColorAppearance.FLAT_VERTEX_FORMAT,
  });
  const instance = new Cesium.GeometryInstance({
    geometry,
    attributes: {
      color: Cesium.ColorGeometryInstanceAttribute.fromColor(color),
    },
  });
  return new Cesium.Primitive({
    geometryInstances: instance,
    appearance: new Cesium.PerInstanceColorAppearance({
      flat: true,
      translucent: color.alpha < 1,
      closed: false,
    }),
    asynchronous,
    releaseGeometryInstances: true,
  });
}
