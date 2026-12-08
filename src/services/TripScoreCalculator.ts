
/**
 * File Name: TripScoreCalculator.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Calculates complete and provisional trip scores.
 * User Story: US09 / AB#51
 */

export const SCORE_RULES_VERSION = 'score-v1';
export const STARTING_SCORE = 100;

export const MIN_SPEEDING_COVERAGE_PERCENT = 90;

export type ScoreCategory =
  | 'speeding'
  | 'harshBraking'
  | 'rapidAcceleration';

export interface CategoryRule {
  label: string;
  pointsPerEvent: number;
  maximumDeduction: number;
}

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

export const SCORE_CATEGORIES: readonly ScoreCategory[] = [
  'speeding',
  'harshBraking',
  'rapidAcceleration',
];

export type CategoryAnalysisResult =
  | { status: 'completed'; eventCount: number }
  | {
      status: 'partial';
      eventCount: number;
      matchedSamples: number;
      totalSamples: number;
    }
  | { status: 'pending' }
  | { status: 'failed' }
  | { status: 'insufficientData' };

export interface TripEventAnalysis {
  speeding?: CategoryAnalysisResult;
  harshBraking?: CategoryAnalysisResult;
  rapidAcceleration?: CategoryAnalysisResult;
}

export type CategoryState =
  | 'completed'
  | 'partial'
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

export type TripScoreResult =
  | {
      status: 'scored';
      rulesVersion: string;
      startingScore: number;
      totalDeduction: number;
      totalScore: number;
      categories: CategoryBreakdown[];
      provisional?: boolean;
      speedingCoveragePercent?: number;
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

function isValidEventCount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function getCategoryState(
  result: unknown,
  category: ScoreCategory,
): CategoryState {
  if (result === undefined || result === null) {
    return 'missing';
  }

  if (
    typeof result !== 'object' ||
    !('status' in result)
  ) {
    return 'invalid';
  }

  switch (result.status) {
    case 'completed':
      return (
        'eventCount' in result &&
        isValidEventCount(result.eventCount)
      )
        ? 'completed'
        : 'invalid';

    case 'partial': {
      if (
        category !== 'speeding' ||
        !('eventCount' in result) ||
        !('matchedSamples' in result) ||
        !('totalSamples' in result)
      ) {
        return 'invalid';
      }

      const {
        eventCount,
        matchedSamples,
        totalSamples,
      } = result;

      if (
        !isValidEventCount(eventCount) ||
        !isValidEventCount(matchedSamples) ||
        !isValidEventCount(totalSamples) ||
        totalSamples < 2 ||
        matchedSamples >= totalSamples ||
        eventCount > matchedSamples
      ) {
        return 'invalid';
      }

      const coverage =
        (matchedSamples / totalSamples) * 100;

      return coverage >= MIN_SPEEDING_COVERAGE_PERCENT
        ? 'partial'
        : 'insufficientData';
    }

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

  const uncappedDeduction =
    eventCount * rule.pointsPerEvent;

  const deduction = Math.min(
    uncappedDeduction,
    rule.maximumDeduction,
  );

  return {
    category,
    label: rule.label,
    eventCount,
    pointsPerEvent: rule.pointsPerEvent,
    maximumDeduction: rule.maximumDeduction,
    deduction,
    capReached:
      uncappedDeduction >= rule.maximumDeduction,
  };
}

export function calculateTripScore(
  analysis: TripEventAnalysis | null | undefined,
): TripScoreResult {
  const input: Record<string, unknown> | null =
    typeof analysis === 'object' && analysis !== null
      ? (analysis as Record<string, unknown>)
      : null;

  const isMalformed =
    analysis !== undefined &&
    analysis !== null &&
    !input;

  const categoryStates = {} as Record<
    ScoreCategory,
    CategoryState
  >;

  for (const category of SCORE_CATEGORIES) {
    categoryStates[category] = isMalformed
      ? 'invalid'
      : getCategoryState(
          input?.[category],
          category,
        );
  }

  const states = SCORE_CATEGORIES.map(
    category => categoryStates[category],
  );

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

  const categories = SCORE_CATEGORIES.map(
    category => {
      const result = input?.[category] as {
        eventCount: number;
      };

      return calculateCategoryBreakdown(
        category,
        result.eventCount,
      );
    },
  );

  const totalDeduction = categories.reduce(
    (sum, breakdown) => sum + breakdown.deduction,
    0,
  );

  const speedingAnalysis = analysis?.speeding;

  const provisional =
    categoryStates.speeding === 'partial';

  return {
    status: 'scored',
    rulesVersion: SCORE_RULES_VERSION,
    startingScore: STARTING_SCORE,
    totalDeduction,
    totalScore: STARTING_SCORE - totalDeduction,
    categories,

    ...(provisional &&
    speedingAnalysis?.status === 'partial'
      ? {
          provisional: true,
          speedingCoveragePercent:
            (speedingAnalysis.matchedSamples /
              speedingAnalysis.totalSamples) *
            100,
        }
      : {}),
  };
}
