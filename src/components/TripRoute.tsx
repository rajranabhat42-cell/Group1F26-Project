/**
 * File Name: TripRoute.tsx
 * Project: Mobile Driver Analytics System
 * Description: Visualizes recorded GPS coordinates.
 * User Story: US07 / AB#45
 */

import React from 'react';
import {
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type {
  LocationSample,
} from '../services/TripLocationTracker';

type TripRouteProps = {
  samples: LocationSample[];
};

const MAP_WIDTH = 250;
const MAP_HEIGHT = 200;
const PADDING = 20;

function TripRoute({ samples }: TripRouteProps) {
  const validSamples = samples
    .filter(
      sample =>
        Number.isFinite(sample.latitude) &&
        Number.isFinite(sample.longitude) &&
        Number.isFinite(sample.timestamp) &&
        Math.abs(sample.latitude) <= 90 &&
        Math.abs(sample.longitude) <= 180,
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  if (validSamples.length < 2) {
    return (
      <Text style={styles.emptyText}>
        Not enough GPS data to display a route.
      </Text>
    );
  }

  const latitudes = validSamples.map(
    sample => sample.latitude,
  );

  const longitudes = validSamples.map(
    sample => sample.longitude,
  );

  const minLatitude = Math.min(...latitudes);
  const maxLatitude = Math.max(...latitudes);
  const minLongitude = Math.min(...longitudes);
  const maxLongitude = Math.max(...longitudes);

  const latitudeRange =
    maxLatitude - minLatitude;

  const longitudeRange =
    maxLongitude - minLongitude;

  const longitudeCorrection = Math.max(
    0.000001,
    Math.cos(
      ((minLatitude + maxLatitude) / 2) *
        (Math.PI / 180),
    ),
  );

  const correctedLongitudeRange =
    longitudeRange * longitudeCorrection;

  const scale = Math.min(
    (MAP_WIDTH - PADDING * 2) /
      Math.max(correctedLongitudeRange, 0.000001),
    (MAP_HEIGHT - PADDING * 2) /
      Math.max(latitudeRange, 0.000001),
  );

  const offsetX =
    (MAP_WIDTH - correctedLongitudeRange * scale) / 2;

  const offsetY =
    (MAP_HEIGHT - latitudeRange * scale) / 2;

  const points = validSamples.map(sample => ({
    x:
      offsetX +
      (sample.longitude - minLongitude) *
        longitudeCorrection *
        scale,

    y:
      offsetY +
      (maxLatitude - sample.latitude) * scale,
  }));

  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];

  return (
    <View testID="trip-route">
      <View style={styles.map}>
        {points.slice(1).map((point, index) => {
          const previous = points[index];

          const dx = point.x - previous.x;
          const dy = point.y - previous.y;

          const length = Math.sqrt(
            dx * dx + dy * dy,
          );

          const angle =
            Math.atan2(dy, dx) * (180 / Math.PI);

          return (
            <View
              key={`segment-${index}`}
              style={[
                styles.routeLine,
                {
                  width: length,
                  left:
                    (previous.x + point.x) / 2 -
                    length / 2,
                  top:
                    (previous.y + point.y) / 2 - 1.5,
                  transform: [
                    { rotate: `${angle}deg` },
                  ],
                },
              ]}
            />
          );
        })}

        <View
          style={[
            styles.startMarker,
            {
              left: firstPoint.x - 6,
              top: firstPoint.y - 6,
            },
          ]}
        />

        <View
          style={[
            styles.endMarker,
            {
              left: lastPoint.x - 6,
              top: lastPoint.y - 6,
            },
          ]}
        />
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={styles.startDot} />
          <Text style={styles.legendText}>Start</Text>
        </View>

        <View style={styles.legendItem}>
          <View style={styles.endDot} />
          <Text style={styles.legendText}>End</Text>
        </View>
      </View>

      <Text style={styles.sampleText}>
        {validSamples.length} GPS points recorded
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    backgroundColor: '#F5F0E8',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E3D9CC',
    alignSelf: 'center',
    position: 'relative',
    overflow: 'hidden',
    marginVertical: 12,
  },
  routeLine: {
    position: 'absolute',
    height: 3,
    backgroundColor: '#FF6B20',
    borderRadius: 2,
  },
  startMarker: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#16A34A',
  },
  endMarker: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#DC2626',
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 8,
    gap: 24,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  startDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#16A34A',
  },
  endDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#DC2626',
  },
  legendText: {
    fontSize: 13,
    color: '#7A6555',
  },
  sampleText: {
    fontSize: 13,
    color: '#7A6555',
    textAlign: 'center',
    marginTop: 12,
  },
  emptyText: {
    fontSize: 14,
    color: '#7A6555',
    textAlign: 'center',
    paddingVertical: 16,
  },
});

export default TripRoute;