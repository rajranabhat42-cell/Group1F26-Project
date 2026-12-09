
/**
 * File Name: TripRoute.tsx
 * Project: Mobile Driver Analytics System
 * Description: Displays recorded GPS routes on a street map.
 * User Story: US07 / AB#45
 */

import React from 'react';

import {
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  Map as MapView,
  Camera,
  GeoJSONSource,
  Layer,
} from '@maplibre/maplibre-react-native';

import type {
  LocationSample,
} from '../services/TripLocationTracker';

type TripRouteProps = {
  samples: LocationSample[];
};

const MAP_HEIGHT = 160;

const MAP_STYLE =
  'https://tiles.openfreemap.org/styles/liberty';

const COLORS = {
  navy: '#14233D',
  orange: '#FF6B20',
  background: '#E9EDF1',
  gray: '#667085',
  white: '#FFFFFF',
};

function TripRoute({
  samples,
}: TripRouteProps) {
  
  const validSamples = samples
    .filter(
      sample =>
        Number.isFinite(sample.latitude) &&
        Number.isFinite(sample.longitude) &&
        Number.isFinite(sample.timestamp) &&
        Math.abs(sample.latitude) <= 85.05112878 &&
        Math.abs(sample.longitude) <= 180,
    )
    .sort(
      (first, second) =>
        first.timestamp - second.timestamp,
    );

  if (validSamples.length < 2) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyTitle}>
          Route unavailable
        </Text>

        <Text style={styles.emptyText}>
          Not enough GPS data to display a route.
        </Text>
      </View>
    );
  }

  const coordinates = validSamples.map(
    sample =>
      [
        sample.longitude,
        sample.latitude,
      ] as [number, number],
  );

  const firstPoint = coordinates[0];

  const lastPoint =
    coordinates[coordinates.length - 1];

  let west = firstPoint[0];
  let east = firstPoint[0];
  let south = firstPoint[1];
  let north = firstPoint[1];

  for (const [longitude, latitude] of coordinates) {
    west = Math.min(west, longitude);
    east = Math.max(east, longitude);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  }

  // Prevent excessive zoom for stationary trips.
  const minimumRange = 0.0003;

  if (east - west < minimumRange) {
    const center = (east + west) / 2;

    west = center - minimumRange / 2;
    east = center + minimumRange / 2;
  }

  if (north - south < minimumRange) {
    const center = (north + south) / 2;

    south = center - minimumRange / 2;
    north = center + minimumRange / 2;
  }

  const bounds: [
    number,
    number,
    number,
    number,
  ] = [
    Math.max(-180, west),
    Math.max(-85.05112878, south),
    Math.min(180, east),
    Math.min(85.05112878, north),
  ];

  const routeData = {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'LineString' as const,
      coordinates,
    },
  };

  const startData = {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'Point' as const,
      coordinates: firstPoint,
    },
  };

  const endData = {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'Point' as const,
      coordinates: lastPoint,
    },
  };

  return (
    <View testID="trip-route">
      <View style={styles.mapContainer}>
        <View
          style={styles.map}
          pointerEvents="none"
        >
          <MapView
            key={bounds.join(',')}
            style={styles.map}
            mapStyle={MAP_STYLE}
            androidView="texture"
            dragPan={false}
            touchZoom={false}
            doubleTapZoom={false}
            doubleTapHoldZoom={false}
            touchRotate={false}
            touchPitch={false}
            compass={false}
            scaleBar={false}
            logo={false}
            attribution={false}
            testID="trip-street-map"
          >
            <Camera
              initialViewState={{
                bounds,
                padding: {
                  top: 24,
                  bottom: 24,
                  left: 24,
                  right: 24,
                },
                bearing: 0,
                pitch: 0,
              }}
              maxZoom={18}
            />

            <GeoJSONSource
              id="trip-route-source"
              data={routeData}
            >
              <Layer
                id="trip-route-line"
                type="line"
                paint={{
                  'line-color': COLORS.orange,
                  'line-width': 3,
                  'line-opacity': 1,
                }}
                layout={{
                  'line-cap': 'round',
                  'line-join': 'round',
                }}
              />
            </GeoJSONSource>

            <GeoJSONSource
              id="trip-start-source"
              data={startData}
            >
              <Layer
                id="trip-start-marker"
                type="circle"
                paint={{
                  'circle-color': COLORS.navy,
                  'circle-radius': 6,
                  'circle-stroke-color': COLORS.white,
                  'circle-stroke-width': 1.5,
                }}
              />
            </GeoJSONSource>

            <GeoJSONSource
              id="trip-end-source"
              data={endData}
            >
              <Layer
                id="trip-end-marker"
                type="circle"
                paint={{
                  'circle-color': COLORS.orange,
                  'circle-radius': 6,
                  'circle-stroke-color': COLORS.white,
                  'circle-stroke-width': 1.5,
                }}
              />
            </GeoJSONSource>
          </MapView>
        </View>

        <View
          style={styles.attributionContainer}
          pointerEvents="none"
        >
          <Text style={styles.attributionText}>
            © OpenMapTiles · © OpenStreetMap contributors
          </Text>
        </View>
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={styles.startDot} />

          <Text style={styles.legendText}>
            Start
          </Text>
        </View>

        <View style={styles.legendItem}>
          <View style={styles.endDot} />

          <Text style={styles.legendText}>
            End
          </Text>
        </View>
      </View>

      <Text style={styles.sampleText}>
        {validSamples.length} GPS points recorded
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mapContainer: {
    width: '100%',
    height: MAP_HEIGHT,
    backgroundColor: COLORS.background,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },

  map: {
    flex: 1,
  },

  attributionContainer: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: 'rgba(255,255,255,0.85)',
    paddingHorizontal: 4,
    paddingVertical: 2,
  },

  attributionText: {
    fontSize: 8,
    color: COLORS.gray,
  },

  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    gap: 20,
  },

  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  startDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.navy,
  },

  endDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.orange,
  },

  legendText: {
    fontSize: 12,
    color: COLORS.gray,
  },

  sampleText: {
    fontSize: 12,
    color: COLORS.gray,
    textAlign: 'center',
    marginTop: 8,
  },

  emptyContainer: {
    minHeight: 100,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    backgroundColor: COLORS.background,
    borderRadius: 12,
  },

  emptyTitle: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 6,
  },

  emptyText: {
    fontSize: 12,
    color: COLORS.gray,
    lineHeight: 18,
    textAlign: 'center',
  },
});

export default TripRoute;
