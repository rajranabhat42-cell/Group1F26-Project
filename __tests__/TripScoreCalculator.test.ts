/**
 * File Name: TripScoreCalculator.test.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Unit tests for the score-v1 trip score calculation,
 * category breakdown, input validation and analysis states.
 * User Story: US09 / AB#51
 * Task: AB#52
 *
 * @format
 */

import {
  SCORE_CATEGORIES,
  SCORE_RULES_VERSION,
  SCORE_V1_RULES,
  calculateTripScore,
  type CategoryAnalysisResult,
  type TripEventAnalysis,
  type TripScoreResult,
} from '../src/services/TripScoreCalculator';

// Small fixtures for readable tests.
function completed(eventCount: number): CategoryAnalysisResult {
  return { status: 'completed', eventCount };
}

function completedAnalysis(
  speeding: number,
  harshBraking: number,
  rapidAcceleration: number,
): TripEventAnalysis {
  return {
    speeding: completed(speeding),
    harshBraking: completed(harshBraking),
    rapidAcceleration: completed(rapidAcceleration),
  };
}

// Fails the test clearly if the result has no numeric score.
function expectScored(result: TripScoreResult) {
  if (result.status !== 'scored') {
    throw new Error(`Expected a scored result but got '${result.status}'.`);
  }

  return result;
}

function deductionFor(
  result: TripScoreResult,
  category: 'speeding' | 'harshBraking' | 'rapidAcceleration',
): number {
  const breakdown = expectScored(result).categories.find(
    item => item.category === category,
  );

  return breakdown?.deduction ?? NaN;
}

describe('US09 - Trip score calculation (score-v1)', () => {
  describe('worked examples', () => {
    test('completed analysis with zero events in every category scores 100', () => {
      const result = expectScored(
        calculateTripScore(completedAnalysis(0, 0, 0)),
      );

      expect(result.totalScore).toBe(100);
      expect(result.totalDeduction).toBe(0);
    });

    test('2 speeding, 1 braking and 3 acceleration events score 77', () => {
      const result = expectScored(
        calculateTripScore(completedAnalysis(2, 1, 3)),
      );

      expect(deductionFor(result, 'speeding')).toBe(10);
      expect(deductionFor(result, 'harshBraking')).toBe(4);
      expect(deductionFor(result, 'rapidAcceleration')).toBe(9);
      expect(result.totalScore).toBe(77);
    });

    test('9 speeding events reach the speeding cap and score 60', () => {
      const result = expectScored(
        calculateTripScore(completedAnalysis(9, 0, 0)),
      );

      expect(deductionFor(result, 'speeding')).toBe(40);
      expect(result.categories[0].capReached).toBe(true);
      expect(result.totalScore).toBe(60);
    });

    test('12 speeding, 10 braking and 15 acceleration events score 0', () => {
      const result = expectScored(
        calculateTripScore(completedAnalysis(12, 10, 15)),
      );

      expect(deductionFor(result, 'speeding')).toBe(40);
      expect(deductionFor(result, 'harshBraking')).toBe(30);
      expect(deductionFor(result, 'rapidAcceleration')).toBe(30);
      expect(result.totalScore).toBe(0);
    });
  });

  describe('category deductions', () => {
    test('one speeding event deducts 5 points', () => {
      const result = expectScored(
        calculateTripScore(completedAnalysis(1, 0, 0)),
      );

      expect(deductionFor(result, 'speeding')).toBe(5);
      expect(result.totalScore).toBe(95);
    });

    test('one harsh braking event deducts 4 points', () => {
      const result = expectScored(
        calculateTripScore(completedAnalysis(0, 1, 0)),
      );

      expect(deductionFor(result, 'harshBraking')).toBe(4);
      expect(result.totalScore).toBe(96);
    });

    test('one rapid acceleration event deducts 3 points', () => {
      const result = expectScored(
        calculateTripScore(completedAnalysis(0, 0, 1)),
      );

      expect(deductionFor(result, 'rapidAcceleration')).toBe(3);
      expect(result.totalScore).toBe(97);
    });

    test('breakdown lists each category with its count, rule and deduction', () => {
      const result = expectScored(
        calculateTripScore(completedAnalysis(2, 1, 3)),
      );

      expect(result.categories).toEqual([
        {
          category: 'speeding',
          label: 'Speeding',
          eventCount: 2,
          pointsPerEvent: 5,
          maximumDeduction: 40,
          deduction: 10,
          capReached: false,
        },
        {
          category: 'harshBraking',
          label: 'Harsh braking',
          eventCount: 1,
          pointsPerEvent: 4,
          maximumDeduction: 30,
          deduction: 4,
          capReached: false,
        },
        {
          category: 'rapidAcceleration',
          label: 'Rapid acceleration',
          eventCount: 3,
          pointsPerEvent: 3,
          maximumDeduction: 30,
          deduction: 9,
          capReached: false,
        },
      ]);
    });
  });

  describe('category caps', () => {
    // [category, count just below cap, count reaching cap, count beyond cap]
    test.each([
      ['speeding', 7, 8, 20],
      ['harshBraking', 7, 8, 20],
      ['rapidAcceleration', 9, 10, 20],
    ] as const)(
      '%s deduction stops at its cap',
      (category, belowCap, atCap, beyondCap) => {
        const rule = SCORE_V1_RULES[category];
        const analysisFor = (count: number) => ({
          ...completedAnalysis(0, 0, 0),
          [category]: completed(count),
        });

        const below = calculateTripScore(analysisFor(belowCap));
        const at = calculateTripScore(analysisFor(atCap));
        const beyond = calculateTripScore(analysisFor(beyondCap));

        expect(deductionFor(below, category)).toBeLessThan(
          rule.maximumDeduction,
        );
        expect(deductionFor(at, category)).toBe(rule.maximumDeduction);
        expect(deductionFor(beyond, category)).toBe(rule.maximumDeduction);
        expect(expectScored(beyond).totalScore).toBe(
          100 - rule.maximumDeduction,
        );
      },
    );

    test('category caps add up to exactly 100', () => {
      const capTotal = SCORE_CATEGORIES.reduce(
        (sum, category) => sum + SCORE_V1_RULES[category].maximumDeduction,
        0,
      );

      expect(capTotal).toBe(100);
    });
  });

  describe('total and reconciliation', () => {
    const countsToCheck = [0, 1, 2, 3, 7, 8, 9, 10, 11, 50, 1000];

    test('total stays between 0 and 100 and matches the breakdown for valid inputs', () => {
      for (const speeding of countsToCheck) {
        for (const braking of countsToCheck) {
          for (const acceleration of countsToCheck) {
            const result = expectScored(
              calculateTripScore(
                completedAnalysis(speeding, braking, acceleration),
              ),
            );

            const deductionSum = result.categories.reduce(
              (sum, item) => sum + item.deduction,
              0,
            );

            expect(result.totalScore).toBeGreaterThanOrEqual(0);
            expect(result.totalScore).toBeLessThanOrEqual(100);
            expect(Number.isInteger(result.totalScore)).toBe(true);
            expect(result.totalDeduction).toBe(deductionSum);
            expect(result.totalScore).toBe(result.startingScore - deductionSum);
          }
        }
      }
    });

    test('successful results include the score-v1 rule version', () => {
      const result = expectScored(
        calculateTripScore(completedAnalysis(1, 1, 1)),
      );

      expect(SCORE_RULES_VERSION).toBe('score-v1');
      expect(result.rulesVersion).toBe('score-v1');
      expect(result.startingScore).toBe(100);
    });
  });

  describe('consistency', () => {
    test('repeated calculations with unchanged input produce identical results', () => {
      const analysis = completedAnalysis(4, 2, 5);

      const first = calculateTripScore(analysis);
      const second = calculateTripScore(analysis);

      expect(second).toEqual(first);
    });

    test('calculation does not change the input', () => {
      const analysis = completedAnalysis(4, 2, 5);
      const snapshot = JSON.parse(JSON.stringify(analysis));

      calculateTripScore(analysis);

      expect(analysis).toEqual(snapshot);
    });

    test('calculation works with frozen input', () => {
      const analysis = Object.freeze({
        speeding: Object.freeze(completed(1)),
        harshBraking: Object.freeze(completed(0)),
        rapidAcceleration: Object.freeze(completed(0)),
      });

      expect(expectScored(calculateTripScore(analysis)).totalScore).toBe(95);
    });
  });

  describe('invalid event counts', () => {
    test.each([
      ['a negative', -1],
      ['a fractional', 1.5],
      ['a NaN', NaN],
      ['an infinite', Infinity],
      ['a negative infinite', -Infinity],
      ['a text', '2'],
      ['a null', null],
    ])('%s speeding count is rejected', (_description, badCount) => {
      const analysis = {
        ...completedAnalysis(0, 0, 0),
        speeding: { status: 'completed', eventCount: badCount },
      } as unknown as TripEventAnalysis;

      const result = calculateTripScore(analysis);

      expect(result.status).toBe('failed');
      expect(result).not.toHaveProperty('totalScore');

      if (result.status === 'failed') {
        expect(result.reason).toBe('invalidAnalysis');
        expect(result.categoryStates.speeding).toBe('invalid');
      }
    });

    test('a completed result without an event count is rejected, not treated as zero', () => {
      const analysis = {
        ...completedAnalysis(0, 0, 0),
        harshBraking: { status: 'completed' },
      } as unknown as TripEventAnalysis;

      const result = calculateTripScore(analysis);

      expect(result.status).toBe('failed');
      expect(result).not.toHaveProperty('totalScore');
    });

    test('an unknown category status is rejected', () => {
      const analysis = {
        ...completedAnalysis(0, 0, 0),
        rapidAcceleration: { status: 'done', eventCount: 0 },
      } as unknown as TripEventAnalysis;

      const result = calculateTripScore(analysis);

      expect(result.status).toBe('failed');

      if (result.status === 'failed') {
        expect(result.categoryStates.rapidAcceleration).toBe('invalid');
      }
    });

    test('analysis that is not an object is rejected', () => {
      const result = calculateTripScore(
        'completed' as unknown as TripEventAnalysis,
      );

      expect(result.status).toBe('failed');

      if (result.status === 'failed') {
        expect(result.reason).toBe('invalidAnalysis');
      }
    });
  });

  describe('incomplete analysis states', () => {
    test('pending analysis in every category gives a pending result', () => {
      const result = calculateTripScore({
        speeding: { status: 'pending' },
        harshBraking: { status: 'pending' },
        rapidAcceleration: { status: 'pending' },
      });

      expect(result.status).toBe('pending');
      expect(result).not.toHaveProperty('totalScore');
    });

    test('one pending category gives a pending result', () => {
      const result = calculateTripScore({
        ...completedAnalysis(0, 0, 0),
        speeding: { status: 'pending' },
      });

      expect(result.status).toBe('pending');
      expect(result).not.toHaveProperty('totalScore');
    });

    test('failed analysis gives a failed result', () => {
      const result = calculateTripScore({
        ...completedAnalysis(0, 0, 0),
        harshBraking: { status: 'failed' },
      });

      expect(result.status).toBe('failed');
      expect(result).not.toHaveProperty('totalScore');

      if (result.status === 'failed') {
        expect(result.reason).toBe('analysisFailed');
      }
    });

    test('insufficient data gives an unavailable result', () => {
      const result = calculateTripScore({
        ...completedAnalysis(0, 0, 0),
        rapidAcceleration: { status: 'insufficientData' },
      });

      expect(result.status).toBe('unavailable');
      expect(result).not.toHaveProperty('totalScore');

      if (result.status === 'unavailable') {
        expect(result.reason).toBe('insufficientData');
      }
    });

    test('a missing speeding result is not treated as zero speeding events', () => {
      const result = calculateTripScore({
        harshBraking: completed(0),
        rapidAcceleration: completed(0),
      });

      expect(result.status).toBe('unavailable');
      expect(result).not.toHaveProperty('totalScore');

      if (result.status === 'unavailable') {
        expect(result.reason).toBe('missingAnalysis');
        expect(result.categoryStates.speeding).toBe('missing');
      }
    });

    test('unknown speed limit reported as insufficient data does not score', () => {
      // Speeding cannot be judged without a speed limit.
      const result = calculateTripScore({
        ...completedAnalysis(0, 0, 0),
        speeding: { status: 'insufficientData' },
      });

      expect(result.status).toBe('unavailable');
    });

    test.each([null, undefined])(
      '%s analysis gives an unavailable result',
      missing => {
        const result = calculateTripScore(missing);

        expect(result.status).toBe('unavailable');

        if (result.status === 'unavailable') {
          expect(result.reason).toBe('missingAnalysis');
        }
      },
    );

    test('completed categories do not hide an incomplete category', () => {
      // Two clean categories must not produce a score while one is pending.
      const result = calculateTripScore({
        speeding: completed(0),
        harshBraking: completed(0),
        rapidAcceleration: { status: 'pending' },
      });

      expect(result.status).not.toBe('scored');
      expect(result).not.toHaveProperty('totalScore');
      expect(result).not.toHaveProperty('categories');
    });

    test('non-scored results keep the rule version and each category state', () => {
      const result = calculateTripScore({
        speeding: completed(2),
        harshBraking: { status: 'pending' },
        rapidAcceleration: { status: 'insufficientData' },
      });

      expect(result.rulesVersion).toBe('score-v1');

      if (result.status !== 'scored') {
        expect(result.categoryStates).toEqual({
          speeding: 'completed',
          harshBraking: 'pending',
          rapidAcceleration: 'insufficientData',
        });
      }
    });
  });

  describe('mixed analysis states (failed, then unavailable, then pending)', () => {
    test('failure in one category wins over pending in another', () => {
      const result = calculateTripScore({
        speeding: { status: 'failed' },
        harshBraking: { status: 'pending' },
        rapidAcceleration: completed(0),
      });

      expect(result.status).toBe('failed');
    });

    test('failure wins over insufficient data', () => {
      const result = calculateTripScore({
        speeding: { status: 'insufficientData' },
        harshBraking: { status: 'failed' },
        rapidAcceleration: completed(0),
      });

      expect(result.status).toBe('failed');
    });

    test('invalid data wins over a normal analysis failure', () => {
      const result = calculateTripScore({
        speeding: { status: 'failed' },
        harshBraking: completed(-3),
        rapidAcceleration: completed(0),
      });

      expect(result.status).toBe('failed');

      if (result.status === 'failed') {
        expect(result.reason).toBe('invalidAnalysis');
      }
    });

    test('insufficient data wins over pending', () => {
      const result = calculateTripScore({
        speeding: { status: 'pending' },
        harshBraking: { status: 'insufficientData' },
        rapidAcceleration: completed(0),
      });

      expect(result.status).toBe('unavailable');
    });

    test('missing analysis wins over pending', () => {
      const result = calculateTripScore({
        speeding: { status: 'pending' },
        rapidAcceleration: completed(0),
      });

      expect(result.status).toBe('unavailable');

      if (result.status === 'unavailable') {
        expect(result.reason).toBe('missingAnalysis');
      }
    });
  });
});
