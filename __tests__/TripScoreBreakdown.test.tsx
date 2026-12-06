/**
 * File Name: TripScoreBreakdown.test.tsx
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Tests the trip score card for scored, zero event, pending,
 * unavailable, failed, loading and error states.
 * User Story: US09 / AB#51
 * Task: AB#53
 *
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';

import TripScoreBreakdown, {
  formatScoreSummary,
} from '../src/components/TripScoreBreakdown';
import type { TripScoreState } from '../src/hooks/useTripScore';
import {
  calculateTripScore,
  type CategoryAnalysisResult,
  type TripEventAnalysis,
} from '../src/services/TripScoreCalculator';

function completed(eventCount: number): CategoryAnalysisResult {
  return { status: 'completed', eventCount };
}

function loadedState(analysis: TripEventAnalysis | null): TripScoreState {
  return { status: 'loaded', result: calculateTripScore(analysis) };
}

describe('TripScoreBreakdown', () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;

  function renderCard(state: TripScoreState, onRetry?: () => void) {
    act(() => {
      renderer = ReactTestRenderer.create(
        <TripScoreBreakdown state={state} onRetry={onRetry} />,
      );
    });

    return renderer.root;
  }

  function textOf(testID: string): string {
    // The first match is the component; its host copy shares the testID.
    const node = renderer.root.findAllByProps({ testID })[0];
    return node
      .findAllByType(Text)
      .map(text => {
        const children = text.props.children;
        return Array.isArray(children) ? children.join('') : String(children);
      })
      .join(' ');
  }

  function hasTestID(testID: string): boolean {
    return renderer.root.findAllByProps({ testID }).length > 0;
  }

  afterEach(() => {
    if (renderer) {
      act(() => {
        renderer.unmount();
      });
    }
  });

  test('shows the score, each category and a plain summary', () => {
    renderCard(
      loadedState({
        speeding: completed(2),
        harshBraking: completed(1),
        rapidAcceleration: completed(3),
      }),
    );

    expect(textOf('trip-score-value')).toBe('77');
    expect(textOf('trip-score-category-speeding')).toContain('Speeding');
    expect(textOf('trip-score-category-speeding')).toContain('2 events');
    expect(textOf('trip-score-category-speeding')).toContain(
      '10 points deducted',
    );
    expect(textOf('trip-score-category-harshBraking')).toContain('1 event');
    expect(textOf('trip-score-category-harshBraking')).toContain(
      '4 points deducted',
    );
    expect(textOf('trip-score-category-rapidAcceleration')).toContain(
      '3 events',
    );
    expect(textOf('trip-score-category-rapidAcceleration')).toContain(
      '9 points deducted',
    );
    expect(textOf('trip-score-summary')).toBe(
      '100 starting points, 23 points deducted, 77 out of 100.',
    );
  });

  test('shows 100 when every category was checked and found no events', () => {
    renderCard(
      loadedState({
        speeding: completed(0),
        harshBraking: completed(0),
        rapidAcceleration: completed(0),
      }),
    );

    expect(textOf('trip-score-value')).toBe('100');
    expect(textOf('trip-score-category-speeding')).toContain('0 events');
    expect(textOf('trip-score-summary')).toBe(
      '100 starting points, 0 points deducted, 100 out of 100.',
    );
  });

  test('notes when a category reaches its maximum deduction', () => {
    renderCard(
      loadedState({
        speeding: completed(9),
        harshBraking: completed(0),
        rapidAcceleration: completed(0),
      }),
    );

    expect(textOf('trip-score-value')).toBe('60');
    expect(textOf('trip-score-category-speeding')).toContain(
      'Maximum of 40 points reached',
    );
  });

  test('missing speed limit data never shows a score of 100', () => {
    renderCard(
      loadedState({
        speeding: { status: 'insufficientData' },
        harshBraking: completed(0),
        rapidAcceleration: completed(0),
      }),
    );

    expect(hasTestID('trip-score-value')).toBe(false);
    expect(textOf('trip-score-unavailable')).toContain(
      'speed limit data was missing',
    );
  });

  test('a missing speeding result is not treated as zero events', () => {
    renderCard(
      loadedState({
        harshBraking: completed(0),
        rapidAcceleration: completed(0),
      }),
    );

    expect(hasTestID('trip-score-value')).toBe(false);
    expect(textOf('trip-score-unavailable')).toContain(
      'not been fully analyzed',
    );
  });

  test('no analysis at all shows the unavailable state', () => {
    renderCard(loadedState(null));

    expect(hasTestID('trip-score-value')).toBe(false);
    expect(hasTestID('trip-score-unavailable')).toBe(true);
  });

  test('shows the pending state while analysis is unfinished', () => {
    renderCard(
      loadedState({
        speeding: { status: 'pending' },
        harshBraking: completed(1),
        rapidAcceleration: completed(0),
      }),
    );

    expect(hasTestID('trip-score-value')).toBe(false);
    expect(textOf('trip-score-pending')).toContain(
      'when the trip analysis is finished',
    );
  });

  test('shows the failed state when analysis failed', () => {
    renderCard(
      loadedState({
        speeding: { status: 'failed' },
        harshBraking: completed(1),
        rapidAcceleration: completed(0),
      }),
    );

    expect(hasTestID('trip-score-value')).toBe(false);
    expect(hasTestID('trip-score-failed')).toBe(true);
  });

  test('shows the loading state', () => {
    renderCard({ status: 'loading' });

    expect(textOf('trip-score-loading')).toBe('Loading trip score...');
    expect(hasTestID('trip-score-value')).toBe(false);
  });

  test('shows the error and calls retry when pressed', () => {
    const onRetry = jest.fn();
    renderCard(
      { status: 'error', message: 'Could not load the trip score.' },
      onRetry,
    );

    expect(textOf('trip-score-error')).toContain(
      'Could not load the trip score.',
    );

    act(() => {
      renderer.root
        .findAllByProps({ testID: 'retry-trip-score' })[0]
        .props.onPress();
    });

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test('summary uses singular wording for one point', () => {
    expect(formatScoreSummary(100, 1, 99)).toBe(
      '100 starting points, 1 point deducted, 99 out of 100.',
    );
  });
});
