/**
 * File Name: TripRoute.tsx
 * Project: Mobile Driver Analytics System
 * Description: Visualizes recorded GPS coordinates.
 * User Story: US07 / AB#45
 */

import React, { useState } from 'react';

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

const MAP_HEIGHT = 160;
const PADDING = 20;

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
  const [mapWidth, setMapWidth] =
    useState(250);

  const validSamples = samples
    .filter(
      sample =>
        Number.isFinite(sample.latitude) &&
        Number.isFinite(sample.longitude) &&
        Number.isFinite(sample.timestamp) &&
        Math.abs(sample.latitude) <= 90 &&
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
    Math.max(
      mapWidth - PADDING * 2,
      1,
    ) /
      Math.max(
        correctedLongitudeRange,
        0.000001,
      ),

    (MAP_HEIGHT - PADDING * 2) /
      Math.max(
        latitudeRange,
        0.000001,
      ),
  );

  const offsetX =
    (mapWidth -
      correctedLongitudeRange * scale) /
    2;

  const offsetY =
    (MAP_HEIGHT -
      latitudeRange * scale) /
    2;

  const points = validSamples.map(sample => ({
    x:
      offsetX +
      (sample.longitude - minLongitude) *
        longitudeCorrection *
        scale,

    y:
      offsetY +
      (maxLatitude - sample.latitude) *
        scale,
  }));

  const firstPoint = points[0];

  const lastPoint =
    points[points.length - 1];

  return (
    <View testID="trip-route">
      <View
        style={styles.map}
        onLayout={event => {
          const width =
            event.nativeEvent.layout.width;

          if (
            width > 0 &&
            Math.abs(width - mapWidth) > 1
          ) {
            setMapWidth(width);
          }
        }}
      >
        {points.slice(1).map(
          (point, index) => {
            const previous = points[index];

            const dx =
              point.x - previous.x;

            const dy =
              point.y - previous.y;

            const length = Math.sqrt(
              dx * dx + dy * dy,
            );

            const angle =
              Math.atan2(dy, dx) *
              (180 / Math.PI);

            return (
              <View
                key={`segment-${index}`}
                style={[
                  styles.routeLine,
                  {
                    width: length,
                    left:
                      (previous.x +
                        point.x) /
                        2 -
                      length / 2,

                    top:
                      (previous.y +
                        point.y) /
                        2 -
                      1.5,

                    transform: [
                      {
                        rotate: `${angle}deg`,
                      },
                    ],
                  },
                ]}
              />
            );
          },
        )}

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

      <Text style={styles.caption}>
        Recorded GPS route · No street basemap
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    width: '100%',
    height: MAP_HEIGHT,
    backgroundColor: COLORS.background,
    borderRadius: 14,
    position: 'relative',
    overflow: 'hidden',
  },

  routeLine: {
    position: 'absolute',
    height: 3,
    backgroundColor: COLORS.orange,
    borderRadius: 2,
  },

  startMarker: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.navy,
    borderWidth: 1,
    borderColor: COLORS.white,
  },

  endMarker: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.orange,
    borderWidth: 1,
    borderColor: COLORS.white,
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

  caption: {
    fontSize: 10,
    color: COLORS.gray,
    textAlign: 'center',
    marginTop: 4,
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
    color: COLORS.gray,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
});

export default TripRoute;