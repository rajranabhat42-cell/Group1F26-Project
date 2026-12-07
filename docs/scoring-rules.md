# Trip Scoring Rules (score-v1)

**User Story:** US09 / AB#51 - View a Trip Score and Breakdown
**Task:** AB#52 - Implement Trip Scoring and Category Breakdown
**Code:** `src/services/TripScoreCalculator.ts`
**Tests:** `__tests__/TripScoreCalculator.test.ts`

## Status

These are **provisional project rules** proposed for our course project. They are not a formula supplied by the professor and not an established driving-safety standard. The team still needs to agree on them. If the numbers change, the rule version changes too (for example `score-v2`).

## Deductions

Every trip starts at **100 points**. Points are taken away for each detected event, up to a maximum for each category.

| Category | Points per event | Maximum deduction (cap) |
|---|---|---|
| Speeding | 5 | 40 |
| Harsh braking | 4 | 30 |
| Rapid acceleration | 3 | 30 |

Category deduction = the smaller of (event count x points per event) and the cap.

## Total

```
Total score = 100 - speeding deduction - harsh braking deduction - rapid acceleration deduction
```

The three caps add up to exactly 100, so the total can never go below 0. With zero events it is 100, so it always stays between 0 and 100.

## Whole numbers

Event counts, points per event, caps and deductions are all whole numbers. Because of that, **no fractional rounding is needed under score-v1**. The category deductions shown to the driver always add up exactly to 100 minus the total.

Event counts must be whole numbers of 0 or more. Negative, fractional, NaN, infinite, text or missing counts are rejected. They are never turned into 0.

## Worked examples

These match the tests.

| Speeding | Harsh braking | Rapid acceleration | Deductions | Total |
|---|---|---|---|---|
| 0 | 0 | 0 | 0 + 0 + 0 | **100** |
| 2 | 1 | 3 | 10 + 4 + 9 | **77** |
| 9 | 0 | 0 | 45, capped at 40 + 0 + 0 | **60** |
| 12 | 10 | 15 | 40 (cap) + 30 (cap) + 30 (cap) | **0** |

## When a trip gets a score

The calculator uses the **results of event analysis**. It does not look at raw GPS data and does not detect events itself.

A numeric score is only produced when **all three categories finished successfully** with valid event counts. A missing speeding result is not the same as zero speeding events. If a speed limit was unknown, the speeding analysis must report `insufficientData`, not a completed result with 0 events.

Each category result has one of these statuses:

| Category status | Meaning |
|---|---|
| `completed` (with `eventCount`) | Analysis finished. The count may be 0. |
| `pending` | Analysis has not finished yet. |
| `failed` | Analysis ran and hit an error. |
| `insufficientData` | Not enough data to judge this category. |

The calculator returns one of four results. Only `scored` contains a number.

| Result | When | Contains |
|---|---|---|
| `scored` | All three categories completed with valid counts | Total, total deduction, starting score, breakdown per category, rule version |
| `failed` (reason `invalidAnalysis`) | A category result is malformed (bad count, unknown status, wrong shape) | Rule version, state of each category |
| `failed` (reason `analysisFailed`) | A category analysis failed | Rule version, state of each category |
| `unavailable` (reason `insufficientData`) | A category reported insufficient data | Rule version, state of each category |
| `unavailable` (reason `missingAnalysis`) | A category result is missing (or no analysis was given) | Rule version, state of each category |
| `pending` | At least one category is still pending and none of the above apply | Rule version, state of each category |

Each scored category in the breakdown shows its label, event count, points per event, cap, applied deduction and whether the cap was reached.

### Mixed states

If categories are in different states, **the most serious state wins**, in this order:

1. Invalid data (failed, `invalidAnalysis`)
2. Analysis failure (failed, `analysisFailed`)
3. Insufficient data (unavailable, `insufficientData`)
4. Missing result (unavailable, `missingAnalysis`)
5. Pending

Reason: a single category that cannot complete already rules out a score. For example, if speeding **failed** while braking is still **pending**, the result is `failed`. Waiting for braking to finish would not make a score possible, and the driver should see the problem now.

## Deterministic calculation

The calculator is a plain function. It does not use React Native, Supabase, network calls, device sensors or the current date and time. It does not change the input it is given. The same input with the same rules always gives the same result. Every result includes the rule version `score-v1`, so a saved score can be understood later even if the rules change.

## Not covered yet

These are outside this checkpoint and still need team decisions or later work:

- **Event detection:** how speeding, harsh braking and rapid acceleration events are found in the trip data, including any thresholds.
- **Speed-limit source:** now OpenStreetMap, matched through the FOSSGIS Valhalla server after a trip is saved (`SpeedLimitLookupService.ts`). Only confident matches with a tagged numeric limit are saved to `trip_samples` with source `openstreetmap`. Missing, ambiguous or failed lookups stay unavailable. The app must show the OpenStreetMap credit (on the Trip Score card).
- **Sufficiency thresholds:** what counts as "not enough data" (for example a minimum trip length or number of GPS samples). The calculator only accepts an explicit `insufficientData` result.
- **Saved-trip integration:** saving and loading scores with the trip in Supabase, and recalculating when analysis changes.
- **Ownership enforcement:** making sure a driver can only see their own trip score. This calculator does **not** enforce ownership. That will be done with database access rules and verified later.
