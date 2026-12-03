# Stage 2 adversarial review

Candidate `3a8a6785cb4a2d5473568fc7422d75dfe0cf93c4`, parent `c8fb55350e57347ebaf53da3462cc9a1b5eb4635`. Reproduce from this tree using `python3 build.py`, `node tests/find-context.mjs`, `node tests/find-headless.mjs`, and trace command in STATE. Roles simulated in developer context (not real Teodor, not independent human/model). Evidence and developer replies recorded together; neither role grants acceptance.

## Teodor role — systems review

1. **Blocking overall acceptance:** `lib/geom.js:computePrecession` memoizes with a one-day tolerance but returns the requested JD as if exact. Cache order changes results. Raw counterexample in evidence. Developer: leave RED, investigate as next critical gate; do not weaken determinism invariant.
2. **Blocking broad API promise:** `createFindContext` owns a shallow observer snapshot and lunar pole but callbacks and resolver remain trusted synchronous dependencies, and registry shared internally. Developer: actual headless tests establish explicit context, not arbitrary concurrency, serialization or sandboxing; no public stable API claim. Strict object identities and non-mutating resolver contracts open.
3. **Browser gate unavailable:** prior browser local navigation blocked by administrator; Node VM does not substitute for actual browser. Developer: HOLD retained, no merge to master; return when authorized browser/dependencies work, run full browser acceptance.
4. **Optional:** exact-body duplicate scan reports no duplicates; static unused candidates include app/search.js wrappers ofDateToHorizontal/j2000ToHorizontal. Developer: don't remove on one reachability scan; investigate callers and external contracts, defer to cleanup checkpoint.

## Astronomy reviewer role

1. **Blocking full accuracy claim:** independent comparison covers 32 Sun/Moon topocentric Earth geometric altitude points in 2000–2035, not all epochs or event times. Swiss Ephemeris Moshier, mean equinox of date, true positions, UT approximates UTC. Developer: sample budgets pass, full historical validity and independent event comparisons open.
2. **Important:** distinguish Earth geocentric orbit quantities from local altitude and disk geometry. Lunar observer frame approximates pole/rotation; geocentric horizon/own-body Moon position not a meaningful general horizon contract. Developer: tested existing semantic recipes and headless cases, defer explicit validity constraints. `сутки` represents an Earth mean solar day; no claim of lunar-day calculation.
3. **Important:** minimum sampling and visibility step may miss events or boundary cases beyond tested workloads. Developer: keep solver oracle and event completeness YELLOW; no unrelated numerical hardening before main gate.

Verdict: scoped observer-isolation experiment SUCCESS. Broad architecture, scientific and UI acceptance INCONCLUSIVE, with witnessed RED F6. Independent human review not performed.
