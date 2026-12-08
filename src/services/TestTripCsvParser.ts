
import type {
  EventDetectionSample,
} from './EventDetectionService';

export interface ParsedTestTrip {
  samples: EventDetectionSample[];
  originalRows: number;
  duplicateTimestamps: number;
  startedAt: number;
  endedAt: number;
}

interface RawReading {
  timestamp: number;
  latitude: number;
  longitude: number;
  speedKmh: number;
}

// Split CSV fields while respecting quoted timestamps.
function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let insideQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const character = line[i];

    if (character === '"') {
      if (insideQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (character === ',' && !insideQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += character;
    }
  }

  if (insideQuotes) {
    throw new Error('CSV contains an unclosed quotation mark.');
  }

  fields.push(current.trim());
  return fields;
}

// Parse the professor's MM/DD/YYYY, HH:MM:SS AM/PM format.
function parseTimestamp(value: string): number {
  const match = value.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4}),\s*(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)$/i,
  );

  if (!match) {
    throw new Error(`Invalid timestamp: ${value}`);
  }

  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  const hour12 = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const period = match[7].toUpperCase();

  if (
    month < 1 || month > 12 ||
    hour12 < 1 || hour12 > 12 ||
    minute > 59 || second > 59
  ) {
    throw new Error(`Invalid timestamp: ${value}`);
  }

  const hour = (hour12 % 12) + (period === 'PM' ? 12 : 0);

  // CSV timestamps have no timezone.
  // Interpret them using the simulator device's local time.
  const date = new Date(
    year,
    month - 1,
    day,
    hour,
    minute,
    second,
  );

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new Error(`Invalid date: ${value}`);
  }

  return date.getTime();
}

function parseNumber(value: string, field: string): number {
  if (!value.trim()) {
    throw new Error(`Missing ${field}.`);
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw new Error(`Invalid ${field}: ${value}`);
  }

  return number;
}

export function parseTestTripCsv(
  csvContent: string,
): ParsedTestTrip {
  const lines = csvContent
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter(line => line.trim().length > 0);

  if (lines.length < 2) {
    throw new Error('The test trip CSV is empty.');
  }

  const expectedHeaders = [
    'Timestamp',
    'Latitude',
    'Longitude',
    'Speed (km/h)',
    'Speed source',
  ];

  const headers = parseCsvRow(lines[0]);

  if (
    headers.length !== expectedHeaders.length ||
    headers.some(
      (header, index) => header !== expectedHeaders[index],
    )
  ) {
    throw new Error('Unexpected test trip CSV format.');
  }

  const readings: RawReading[] = [];
  let duplicateTimestamps = 0;

  for (let i = 1; i < lines.length; i++) {
    const fields = parseCsvRow(lines[i]);

    if (fields.length !== 5) {
      throw new Error(`Invalid CSV row ${i + 1}.`);
    }

    const reading: RawReading = {
      timestamp: parseTimestamp(fields[0]),
      latitude: parseNumber(fields[1], 'latitude'),
      longitude: parseNumber(fields[2], 'longitude'),
      speedKmh: parseNumber(fields[3], 'speed'),
    };

    if (
      Math.abs(reading.latitude) > 90 ||
      Math.abs(reading.longitude) > 180 ||
      reading.speedKmh < 0
    ) {
      throw new Error(`Invalid GPS measurement at row ${i + 1}.`);
    }

    const previous = readings[readings.length - 1];

    if (previous && reading.timestamp < previous.timestamp) {
      throw new Error('GPS timestamps must be chronological.');
    }

    // Keep the latest reading when timestamps are repeated.
    if (previous && reading.timestamp === previous.timestamp) {
      readings[readings.length - 1] = reading;
      duplicateTimestamps++;
    } else {
      readings.push(reading);
    }
  }

  const samples: EventDetectionSample[] = readings.map(
    (reading, index) => {
      const previous = readings[index - 1];
      const speedMetersPerSecond = reading.speedKmh / 3.6;

      let acceleration: number | null = null;

      if (previous) {
        const elapsedSeconds =
          (reading.timestamp - previous.timestamp) / 1000;

        if (elapsedSeconds > 0) {
          acceleration =
            (speedMetersPerSecond -
              previous.speedKmh / 3.6) /
            elapsedSeconds;
        }
      }

      return {
        sequenceNo: index,
        timestamp: reading.timestamp,
        latitude: reading.latitude,
        longitude: reading.longitude,
        speedMetersPerSecond,
        accuracyMeters: Number.POSITIVE_INFINITY,
        accelerationMetersPerSecondSquared: acceleration,

        // GPS is the speed source, not a road speed limit.
        roadSpeedLimitKmh: null,
        speedLimitSource: null,
      };
    },
  );

  return {
    samples,
    originalRows: lines.length - 1,
    duplicateTimestamps,
    startedAt: readings[0].timestamp,
    endedAt: readings[readings.length - 1].timestamp,
  };
}
