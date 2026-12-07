
import { parseTestTripCsv } from '../src/services/TestTripCsvParser';
import { EventDetectionService } from '../src/services/EventDetectionService';

// Access Node's file system through Jest.
// This avoids adding Node types to the React Native project.
const fs = jest.requireActual('fs') as {
  readFileSync: (path: string, encoding: string) => string;
};

describe('Professor Test Trip CSV', () => {
  const csv = fs.readFileSync(
    'test-data/Test Trip-2026-09-12.csv',
    'utf8',
  );

  const result = parseTestTripCsv(csv);

  test('reads the complete professor-provided file', () => {
    expect(result.originalRows).toBe(622);
    expect(result.duplicateTimestamps).toBe(6);
    expect(result.samples).toHaveLength(616);
  });

  test('preserves the trip duration', () => {
    expect(result.endedAt - result.startedAt).toBe(662000);
  });

  test('preserves the maximum speed', () => {
    const maximumSpeed = Math.max(
      ...result.samples.map(
        sample => (sample.speedMetersPerSecond ?? 0) * 3.6,
      ),
    );

    expect(maximumSpeed).toBeCloseTo(83.7, 1);
  });

  test('calculates valid accelerations', () => {
    const accelerations = result.samples
      .map(sample => sample.accelerationMetersPerSecondSquared)
      .filter((value): value is number => value !== null);

    expect(accelerations).toHaveLength(615);

    for (const acceleration of accelerations) {
      expect(Number.isFinite(acceleration)).toBe(true);
    }
  });

  test('does not invent road speed limits', () => {
    for (const sample of result.samples) {
      expect(sample.roadSpeedLimitKmh).toBeNull();
      expect(sample.speedLimitSource).toBeNull();
    }
  });

  test('detects events using our existing thresholds', () => {
    const detector = new EventDetectionService();
    const events = detector.detectEvents(result.samples);

    expect(events).toHaveLength(0);
  });
});
