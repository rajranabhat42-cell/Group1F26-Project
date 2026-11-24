/**
 * File Name: TripScoreCalculator.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Calculates a trip score out of 100 and its category
 * breakdown from completed event-analysis results (score-v1 rules).
 * User Story: US09 / AB#51
 * Task: AB#52
 *
 * @format
 */

// Provisional project rules. See docs/scoring-rules.md.
export const SCORE_RULES_VERSION = 'score-v1';
export const STARTING_SCORE = 100;

export type ScoreCategory = 'speeding' | 'harshBraking' | 'rapidAcceleration';

export interface CategoryRule {
  label: string;
  pointsPerEvent: number;
  maximumDeduction: number;
}

// The three caps add up to exactly 100, so the total cannot go below 0.
export const SCORE_V1_RULES: Readonly<
  Record<ScoreCategory, Readonly<CategoryRule>>
> = {
  speeding: {
    label: 'Speeding',
    pointsPerEvent: 5,
    maximumDeduction: 40,
  },
  harshBraking: {
    label: 'Harsh braking',
    pointsPerEvent: 4,
    maximumDeduction: 30,
  },
  rapidAcceleration: {
    label: 'Rapid acceleration',
    pointsPerEvent: 3,
    maximumDeduction: 30,
  },
};

// Categories are always processed and displayed in this order.
export const SCORE_CATEGORIES: readonly ScoreCategory[] = [
  'speeding',
  'harshBraking',
  'rapidAcceleration',
];

// Result of analyzing one category for one trip.
export type CategoryAnalysisResult =
  | { status: 'completed'; eventCount: number }
  | { status: 'pending' }
  | { status: 'failed' }
  | { status: 'insufficientData' };

// Analysis results for one trip. A missing category is not zero events.
export interface TripEventAnalysis {
  speeding?: CategoryAnalysisResult;
  harshBraking?: CategoryAnalysisResult;
  rapidAcceleration?: CategoryAnalysisResult;
}

// How the calculator classified each category after validation.
export type CategoryState =
  | 'completed'
  | 'pending'
  | 'failed'
  | 'insufficientData'
  | 'missing'
  | 'invalid';

export interface CategoryBreakdown {
  category: ScoreCategory;
  label: string;
  eventCount: number;
  pointsPerEvent: number;
  maximumDeduction: number;
  deduction: number;
  capReached: boolean;
}

// Only the 'scored' result contains a numeric score.
export type TripScoreResult =
  | {
      status: 'scored';
      rulesVersion: string;
      startingScore: number;
      totalDeduction: number;
      totalScore: number;
      categories: CategoryBreakdown[];
    }
  | {
      status: 'pending';
      rulesVersion: string;
      categoryStates: Record<ScoreCategory, CategoryState>;
    }
  | {
      status: 'unavailable';
      rulesVersion: string;
      reason: 'insufficientData' | 'missingAnalysis';
      categoryStates: Record<ScoreCategory, CategoryState>;
    }
  | {
      status: 'failed';
      rulesVersion: string;
      reason: 'analysisFailed' | 'invalidAnalysis';
      categoryStates: Record<ScoreCategory, CategoryState>;
    };

// Event counts must be whole numbers of zero or more.
function isValidEventCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

// Check one category result without trusting its shape.
function getCategoryState(result: unknown): CategoryState {
  if (result === undefined || result === null) {
    return 'missing';
  }

  if (typeof result !== 'object' || !('status' in result)) {
    return 'invalid';
  }

  switch (result.status) {
    case 'completed':
      return 'eventCount' in result && isValidEventCount(result.eventCount)
        ? 'completed'
        : 'invalid';
    case 'pending':
      return 'pending';
    case 'failed':
      return 'failed';
    case 'insufficientData':
      return 'insufficientData';
    default:
      return 'invalid';
  }
}

function calculateCategoryBreakdown(
  category: ScoreCategory,
  eventCount: number,
): CategoryBreakdown {
  const rule = SCORE_V1_RULES[category];
  const uncappedDeduction = eventCount * rule.pointsPerEvent;
  const deduction = Math.min(uncappedDeduction, rule.maximumDeduction);

  return {
    category,
    label: rule.label,
    eventCount,
    pointsPerEvent: rule.pointsPerEvent,
    maximumDeduction: rule.maximumDeduction,
    deduction,
    capReached: uncappedDeduction >= rule.maximumDeduction,
  };
}

/*
 * Calculates the trip score from the analysis results.
 *
 * All three categories must be completed with valid counts.
 * Otherwise the most serious state wins:
 * failed, then unavailable, then pending.
 */
export function calculateTripScore(
  analysis: TripEventAnalysis | null | undefined,
): TripScoreResult {
  const input: Record<string, unknown> | null =
    typeof analysis === 'object' && analysis !== null
      ? (analysis as Record<string, unknown>)
      : null;

  const isMalformed = analysis !== undefined && analysis !== null && !input;

  const categoryStates = {} as Record<ScoreCategory, CategoryState>;

  for (const category of SCORE_CATEGORIES) {
    categoryStates[category] = isMalformed
      ? 'invalid'
      : getCategoryState(input?.[category]);
  }

  const states = SCORE_CATEGORIES.map(category => categoryStates[category]);

  if (states.includes('invalid')) {
    return {
      status: 'failed',
      rulesVersion: SCORE_RULES_VERSION,
      reason: 'invalidAnalysis',
      categoryStates,
    };
  }

  if (states.includes('failed')) {
    return {
      status: 'failed',
      rulesVersion: SCORE_RULES_VERSION,
      reason: 'analysisFailed',
      categoryStates,
    };
  }

  if (states.includes('insufficientData')) {
    return {
      status: 'unavailable',
      rulesVersion: SCORE_RULES_VERSION,
      reason: 'insufficientData',
      categoryStates,
    };
  }

  if (states.includes('missing')) {
    return {
      status: 'unavailable',
      rulesVersion: SCORE_RULES_VERSION,
      reason: 'missingAnalysis',
      categoryStates,
    };
  }

  if (states.includes('pending')) {
    return {
      status: 'pending',
      rulesVersion: SCORE_RULES_VERSION,
      categoryStates,
    };
  }

  // Every category is completed with a valid count at this point.
  const categories = SCORE_CATEGORIES.map(category => {
    const result = input?.[category] as { eventCount: number };

    return calculateCategoryBreakdown(category, result.eventCount);
  });

  const totalDeduction = categories.reduce(
    (sum, breakdown) => sum + breakdown.deduction,
    0,
  );

  return {
    status: 'scored',
    rulesVersion: SCORE_RULES_VERSION,
    startingScore: STARTING_SCORE,
    totalDeduction,
    totalScore: STARTING_SCORE - totalDeduction,
    categories,
  };
}
