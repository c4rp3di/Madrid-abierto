import {
  createEgm96GeoidTerrainProvider,
  loadBundledEgm96GeoidGrid,
} from '../geo/egm96-geoid.js';

export const MADRID_I3S_SCENE_LAYER_URL =
  'https://tiles-eu1.arcgis.com/UrtTdLP2PYSxwtI6/arcgis/rest/services/MODELADO_3D_MADRID/SceneServer/layers/0';

export async function createBuildingsRuntime({
  Cesium,
  viewer,
  url = MADRID_I3S_SCENE_LAYER_URL,
  gridLoader = loadBundledEgm96GeoidGrid,
  onEvent = () => {},
  tilesetOptions = {},
  calculateNormals = false,
  applySymbology = true,
} = {}) {
  if (!Cesium?.I3SDataProvider?.fromUrl) {
    throw new TypeError('CesiumJS no dispone de I3SDataProvider.fromUrl');
  }
  if (!viewer?.scene?.primitives?.add) {
    throw new TypeError('Se requiere un Viewer de Cesium válido');
  }

  const state = {
    status: 'loading',
    source: 'Madrid Geoportal I3S',
    url,
    layerCount: 0,
    layerName: null,
    verticalCrs: null,
    verticalCrsWkid: null,
    geoidTileCount: 0,
    tilesLoaded: 0,
    tilesVisible: 0,
    tilesUnloaded: 0,
    tilesFailed: 0,
    errors: [],
  };

  let provider = null;
  try {
    const grid = await gridLoader();
    const geoidTiledTerrainProvider = createEgm96GeoidTerrainProvider(grid, Cesium);
    provider = await Cesium.I3SDataProvider.fromUrl(url, {
      geoidTiledTerrainProvider,
      showFeatures: true,
      applySymbology,
      calculateNormals,
      cesium3dTilesetOptions: {
        maximumScreenSpaceError: 24,
        maximumMemoryUsage: 96,
        maximumCacheOverflowBytes: 32 * 1024 * 1024,
        skipLevelOfDetail: true,
        baseScreenSpaceError: 1024,
        skipScreenSpaceErrorFactor: 16,
        skipLevels: 1,
        immediatelyLoadDesiredLevelOfDetail: false,
        loadSiblings: false,
        dynamicScreenSpaceError: true,
        dynamicScreenSpaceErrorDensity: 0.0002,
        dynamicScreenSpaceErrorFactor: 24,
        ...tilesetOptions,
      },
    });

    viewer.scene.primitives.add(provider);
    state.layerCount = provider.layers?.length ?? 0;
    state.layerName = provider.data?.name ?? provider.layers?.[0]?._data?.name ?? null;
    state.verticalCrs = provider.data?.heightModelInfo?.vertCRS ?? null;
    state.verticalCrsWkid = provider.data?.spatialReference?.vcsWkid ?? null;
    state.geoidTileCount = provider._geoidDataList?.length ?? 0;
    state.status = 'ready';

    for (const layer of provider.layers ?? []) {
      const tileset = layer._tileset;
      if (!tileset) continue;
      tileset.tileLoad?.addEventListener?.(() => {
        state.tilesLoaded++;
        onEvent('tile-load', state);
      });
      tileset.tileVisible?.addEventListener?.(() => {
        state.tilesVisible++;
      });
      tileset.tileUnload?.addEventListener?.(() => {
        state.tilesUnloaded++;
      });
      tileset.tileFailed?.addEventListener?.(event => {
        state.tilesFailed++;
        const message = event?.message || event?.url || 'I3S tile failed';
        state.errors.push(String(message).slice(0, 500));
        onEvent('tile-failed', state, message);
      });
    }
    onEvent('ready', state);
  } catch (error) {
    state.status = 'error';
    state.errors.push(String(error?.message || error).slice(0, 500));
    onEvent('error', state, error);
    if (provider && !provider.isDestroyed?.()) {
      try { viewer.scene.primitives.remove(provider); } catch {}
    }
    throw error;
  }

  return Object.freeze({
    getState() {
      return {
        ...state,
        errors: state.errors.slice(),
        extent: provider?.data?.fullExtent ?? null,
      };
    },
    getProvider() {
      return provider;
    },
    destroy() {
      if (provider && !provider.isDestroyed?.()) {
        viewer.scene.primitives.remove(provider);
      }
      state.status = 'destroyed';
    },
  });
}
