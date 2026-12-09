
/* eslint-env jest */

/**
 * Global Jest setup.
 * Mocks native MapLibre components for unit testing.
 */

jest.mock('@maplibre/maplibre-react-native', () => ({
  Map: 'MapLibreMap',
  Camera: 'MapLibreCamera',
  GeoJSONSource: 'MapLibreGeoJSONSource',
  Layer: 'MapLibreLayer',
}));
