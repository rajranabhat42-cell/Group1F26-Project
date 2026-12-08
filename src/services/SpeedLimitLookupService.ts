/**
 * File Name: SpeedLimitLookupService.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Looks up OpenStreetMap road speed limits for a saved trip's
 * GPS samples and stores the confident matches in trip_samples.
 * Also supports professor-provided simulation data.
 * User Story: US09 / AB#51
 * Task: AB#52
 *
 * @format
 */

import { supabase } from '../supabase';
import type { TripSaveRequest } from './TripPersistenceService';
import type { DrivingSample } from './TripRecordingManager';
import { notifySpeedLimitsSaved } from './SpeedLimitUpdates';

export const SPEED_LIMIT_SOURCE = 'openstreetmap';

export const SPEED_LIMIT_SERVICE_URL =
  'https://valhalla1.openstreetmap.de';

const USER_AGENT =
  'MobileDriverAnalytics/0.0.1 (Conestoga student project)';

const MAX_GPS_ACCURACY_METERS = 30;
const MAX_MATCH_DISTANCE_METERS = 20;
const ROAD_CHANGE_MARGIN_METERS = 10;
const MAX_VALID_LIMIT_KMH = 130;

const MAX_POINTS_PER_REQUEST = 400;
const REQUEST_GAP_MS = 1100;
const REQUEST_TIMEOUT_MS = 15000;
const UPDATE_BATCH_SIZE = 200;

export interface TracePoint {
  sequenceNo: number;
  lat: number;
  lon: number;
}

interface ValhallaEdge {
  way_id?: number;
  speed_limit?: number | string;
  length?: number;
}

interface ValhallaMatchedPoint {
  type?: string;
  edge_index?: number;
  distance_from_trace_point?: number;
  distance_along_edge?: number;
}

export interface TraceAttributesResponse {
  edges?: ValhallaEdge[];
  matched_points?: ValhallaMatchedPoint[];
}

// Sample sequence number to speed limit in km/h,
// or null when unavailable.
export type SpeedLimitMatches = Map<number, number | null>;

export interface SpeedLimitLookupOptions {
  fetchFn?: typeof fetch;
  serviceUrl?: string;
  wait?: (milliseconds: number) => Promise<void>;
  now?: () => number;
  allowUnknownAccuracy?: boolean;
}

const sleep = (milliseconds: number) =>
  new Promise<void>(resolve =>
    setTimeout(resolve, milliseconds),
  );

// Earliest time the next request may start,
// shared by every trip lookup.
let nextRequestAt = 0;

/*
 * Books the next free one-second slot before waiting,
 * so lookups for different trips running at the same
 * time still queue behind each other.
 */
async function waitForRequestSlot(
  wait: (milliseconds: number) => Promise<void>,
  now: () => number,
): Promise<void> {
  const currentTime = now();

  const slot = Math.max(
    currentTime,
    nextRequestAt,
  );

  nextRequestAt = slot + REQUEST_GAP_MS;

  if (slot > currentTime) {
    await wait(slot - currentTime);
  }
}

// Lets tests start from an empty schedule.
export function resetRequestSpacing(): void {
  nextRequestAt = 0;
}

/*
 * Normal driver recordings require known,
 * acceptable GPS accuracy.
 *
 * Professor-provided simulation data may have
 * unknown accuracy, represented by positive infinity.
 *
 * Unknown accuracy is accepted only when explicitly
 * enabled. Invalid coordinates are always rejected.
 */
function isUsableSample(
  sample: DrivingSample,
  allowUnknownAccuracy = false,
): boolean {
  const validCoordinates =
    Number.isFinite(sample.latitude) &&
    Number.isFinite(sample.longitude) &&
    Math.abs(sample.latitude) <= 90 &&
    Math.abs(sample.longitude) <= 180;

  const validAccuracy =
    Number.isFinite(sample.accuracyMeters) &&
    sample.accuracyMeters >= 0 &&
    sample.accuracyMeters <=
      MAX_GPS_ACCURACY_METERS;

  const unknownAccuracy =
    allowUnknownAccuracy &&
    sample.accuracyMeters ===
      Number.POSITIVE_INFINITY;

  return (
    validCoordinates &&
    (validAccuracy || unknownAccuracy)
  );
}

// save_recorded_trip numbers samples from 0
// in array order.
export function buildTracePoints(
  samples: DrivingSample[],
  allowUnknownAccuracy = false,
): TracePoint[] {
  const points: TracePoint[] = [];

  samples.forEach((sample, index) => {
    if (
      isUsableSample(
        sample,
        allowUnknownAccuracy,
      )
    ) {
      points.push({
        sequenceNo: index,
        lat: sample.latitude,
        lon: sample.longitude,
      });
    }
  });

  return points;
}

// Valhalla omits the limit, or returns 0,
// when OpenStreetMap has none.
export function toSpeedLimitKmh(
  value: unknown,
): number | null {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= MAX_VALID_LIMIT_KMH
    ? value
    : null;
}

/*
 * Near the point where one road piece meets the next,
 * a sample could belong to either piece.
 *
 * If their limits differ, the match is ambiguous.
 */
function isNearDifferentLimit(
  match: ValhallaMatchedPoint,
  edges: ValhallaEdge[],
  edgeIndex: number,
  limit: number,
): boolean {
  const lengthMeters =
    (edges[edgeIndex].length ?? 0) * 1000;

  const along = match.distance_along_edge;

  if (
    typeof along !== 'number' ||
    !(lengthMeters > 0)
  ) {
    return true;
  }

  const fromStart = along * lengthMeters;
  const fromEnd = lengthMeters - fromStart;

  const previous = edges[edgeIndex - 1];
  const next = edges[edgeIndex + 1];

  return (
    (fromStart < ROAD_CHANGE_MARGIN_METERS &&
      previous !== undefined &&
      toSpeedLimitKmh(previous.speed_limit) !==
        limit) ||
    (fromEnd < ROAD_CHANGE_MARGIN_METERS &&
      next !== undefined &&
      toSpeedLimitKmh(next.speed_limit) !== limit)
  );
}

function limitForMatch(
  match: ValhallaMatchedPoint | undefined,
  edges: ValhallaEdge[],
): number | null {
  if (
    !match ||
    (match.type !== 'matched' &&
      match.type !== 'interpolated') ||
    typeof match.edge_index !== 'number' ||
    typeof match.distance_from_trace_point !==
      'number' ||
    match.distance_from_trace_point >
      MAX_MATCH_DISTANCE_METERS
  ) {
    return null;
  }

  const edge = edges[match.edge_index];

  const limit = toSpeedLimitKmh(
    edge?.speed_limit,
  );

  if (
    limit === null ||
    isNearDifferentLimit(
      match,
      edges,
      match.edge_index,
      limit,
    )
  ) {
    return null;
  }

  return limit;
}

// Matched points come back in the same order
// as the points sent.
export function matchSpeedLimits(
  points: TracePoint[],
  response: TraceAttributesResponse,
): SpeedLimitMatches {
  const edges = response.edges ?? [];

  const matchedPoints =
    response.matched_points ?? [];

  const matches: SpeedLimitMatches = new Map();

  points.forEach((point, index) => {
    matches.set(
      point.sequenceNo,
      limitForMatch(matchedPoints[index], edges),
    );
  });

  return matches;
}

// Each request needs at least two points,
// so a lone last point joins the request before it.
export function splitIntoRequests(
  points: TracePoint[],
): TracePoint[][] {
  const requests: TracePoint[][] = [];

  for (
    let start = 0;
    start < points.length;
    start += MAX_POINTS_PER_REQUEST
  ) {
    requests.push(
      points.slice(
        start,
        start + MAX_POINTS_PER_REQUEST,
      ),
    );
  }

  const last = requests[requests.length - 1];

  if (
    requests.length > 1 &&
    last.length === 1
  ) {
    requests[requests.length - 2].push(...last);
    requests.pop();
  }

  return requests.filter(
    request => request.length >= 2,
  );
}

async function requestTraceAttributes(
  points: TracePoint[],
  fetchFn: typeof fetch,
  serviceUrl: string,
): Promise<TraceAttributesResponse | null> {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS,
  );

  try {
    const response = await fetchFn(
      `${serviceUrl}/trace_attributes`,
      {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
          'User-Agent': USER_AGENT,
        },

        body: JSON.stringify({
          // Send only the coordinates needed
          // for road matching.
          shape: points.map(point => ({
            lat: point.lat,
            lon: point.lon,
          })),

          costing: 'auto',
          shape_match: 'map_snap',
          units: 'kilometers',

          trace_options: {
            search_radius: 30,
            gps_accuracy: 10,
          },

          filters: {
            attributes: [
              'edge.way_id',
              'edge.speed_limit',
              'edge.length',
              'matched.type',
              'matched.edge_index',
              'matched.distance_from_trace_point',
              'matched.distance_along_edge',
            ],

            action: 'include',
          },
        }),

        signal: controller.signal,
      },
    );

    // Valhalla answers 400 (error 444)
    // when no road can be matched.
    if (!response.ok) {
      return null;
    }

    return (await response.json()) as TraceAttributesResponse;
  } catch {
    // Timeouts and network errors leave
    // the limits unavailable.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/*
 * Samples on the same road share requests rather
 * than sending one request per GPS measurement.
 *
 * Simulation mode may explicitly allow unknown GPS
 * accuracy without changing the normal default.
 */
export async function lookupSpeedLimits(
  samples: DrivingSample[],
  options: SpeedLimitLookupOptions = {},
): Promise<SpeedLimitMatches> {
  const fetchFn = options.fetchFn ?? fetch;

  const serviceUrl =
    options.serviceUrl ?? SPEED_LIMIT_SERVICE_URL;

  const wait = options.wait ?? sleep;
  const now = options.now ?? Date.now;

  const matches: SpeedLimitMatches = new Map(
    samples.map((_, index) => [index, null]),
  );

  const requests = splitIntoRequests(
    buildTracePoints(
      samples,
      options.allowUnknownAccuracy ?? false,
    ),
  );

  for (
    let index = 0;
    index < requests.length;
    index += 1
  ) {
    await waitForRequestSlot(wait, now);

    const response =
      await requestTraceAttributes(
        requests[index],
        fetchFn,
        serviceUrl,
      );

    if (response) {
      matchSpeedLimits(
        requests[index],
        response,
      ).forEach((limit, sequenceNo) =>
        matches.set(sequenceNo, limit),
      );
    }
  }

  return matches;
}

/*
 * Saves only usable limits and never overwrites a
 * limit that is already saved.
 *
 * RLS limits updates to the signed-in driver's
 * own trips.
 */
export async function saveSpeedLimits(
  tripId: string,
  matches: SpeedLimitMatches,
): Promise<number> {
  const samplesByLimit = new Map<
    number,
    number[]
  >();

  matches.forEach((limit, sequenceNo) => {
    if (limit !== null) {
      samplesByLimit.set(limit, [
        ...(samplesByLimit.get(limit) ?? []),
        sequenceNo,
      ]);
    }
  });

  let savedCount = 0;

  for (const [limit, sequenceNos] of samplesByLimit) {
    for (
      let start = 0;
      start < sequenceNos.length;
      start += UPDATE_BATCH_SIZE
    ) {
      const { data, error } = await supabase
        .from('trip_samples')
        .update({
          road_speed_limit_kmh: limit,
          speed_limit_source: SPEED_LIMIT_SOURCE,
        })
        .eq('trip_id', tripId)
        .in(
          'sequence_no',
          sequenceNos.slice(
            start,
            start + UPDATE_BATCH_SIZE,
          ),
        )
        .is('road_speed_limit_kmh', null)
        .select('sequence_no');

      if (error) {
        throw new Error(
          'Could not save speed limits.',
        );
      }

      savedCount += data?.length ?? 0;
    }
  }

  return savedCount;
}

const tripsInProgress = new Set<string>();

/*
 * Runs after a real trip is saved.
 *
 * It never throws, so a slow or failed lookup cannot
 * affect recording or saving. The limits simply
 * stay unavailable.
 *
 * Real trip enrichment always requires known
 * GPS accuracy.
 */
export async function enrichSavedTripSpeedLimits(
  trip: TripSaveRequest,
  options: SpeedLimitLookupOptions = {},
): Promise<number> {
  // Interrupted trips never get a score,
  // so they are not looked up.
  if (
    trip.recordingStatus === 'incomplete' ||
    tripsInProgress.has(trip.tripId)
  ) {
    return 0;
  }

  tripsInProgress.add(trip.tripId);

  try {
    const matches = await lookupSpeedLimits(
      trip.samples,
      {
        ...options,
        allowUnknownAccuracy: false,
      },
    );

    const savedCount = await saveSpeedLimits(
      trip.tripId,
      matches,
    );

    // Lets an open Trip Details screen
    // reload the score.
    if (savedCount > 0) {
      notifySpeedLimitsSaved(trip.tripId);
    }

    return savedCount;
  } catch (error) {
    console.warn(
      '[US09] Speed limit lookup failed:',
      error,
    );

    return 0;
  } finally {
    tripsInProgress.delete(trip.tripId);
  }
}