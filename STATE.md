# SkyMap — canonical research state

2026-12-03 · ARCH-AUDIT-2 · checkpoint documentation follows tested code commit. This document supersedes the audit continuation instructions in chat, not historical product decisions in HANDOFF.md.

## GOAL

Recover, verify and simplify the existing SkyMap implementation so that deterministic astronomical calculations, event/trace/frame engines, and SkyMap UI/UX have explicit contracts. SkyCraft should be able to use the science without a GUI. Preserve the mission «Вернём детям небо», catalog/model provenance, functionality and autonomous single-HTML delivery.

## NON-GOALS

No rewrite, new framework, new educational features, automatic UX redesign, master merge, external developer code import or blanket acceptance of physical models. No reopening settled experiments without changed assumptions. Historical UI composition and comet-photo STOP decisions remain in HANDOFF.md.

## TARGET / TESTED BASELINE

- Branch `research/architecture-audit`; resolve exact checkpoint HEAD using Git. Original master `816c37a73d95d0ad79a02e28b65b34c637624c40` unchanged.
- Patch order: `816c37a` → `c8fb55350e57347ebaf53da3462cc9a1b5eb4635` (stage 1) → `3a8a6785cb4a2d5473568fc7422d75dfe0cf93c4` (stage 2 tested code) → documentation/evidence checkpoint. No product-source edits after stage 2 tested revision.
- Verified source bundle `skymap-c8fb553-full.gitbundle` (Git verification and fsck); Node v22.16.0, Python 3.13.5, local Swiss Ephemeris 2.10.03 with Moshier. Browser blocked in prior checkpoint (below).
- Methodology: [adapted R0–R8](docs/research/protocols/SKYMAP-RESEARCH-PROTOCOL-v6.md), [unchanged RCP v1](docs/research/protocols/RESEARCH-CONTINUITY-PROTOCOL-v1.md), exact originals preserved. [Obligation graph](docs/research/obligations.md), [adversarial review](docs/research/review-stage2.md). Adaptation is a project working decision, not independent human approval.

## EVIDENCE / decisions

- FIND previously used global UI observer and temporary mutation; active latitude experiment could produce a 24-hour day for an explicitly supplied southern observer. Ten targeted probes, 9 red on baseline, 10 green on candidate. `lib/find_engine.js` uses explicit context, owns observer value/pole snapshot, separates event engine from `app/find.js`. `lib/daycycle.js` calls engine without changing app state. Local lunar altitude now uses topocentric disk geometry. Lunar Sun uses lunar-observer model. No claim of complete API/thread safety.
- `tests/find-headless.mjs` loads actual science libraries without app/state/DOM. Trace of all 183 top-level declarations and indirect dispatch observed 66 vertices/103 edges, trace-on/off equal. Coverage limited to fixture. Historical anchor `dce7381` (display observer), `280ad4c` (precession/frame extraction); see evidence/history.log.
- Readable and release each passed every one of 82 distinct `tests/*.mjs`. Aggregate `make check` stopped after 48 passes due to tool timeout; no child processes left, remaining 34 ran separately. Release all 82 separately. Do NOT claim aggregate make/browser gate completed. Exact suite membership and exit statuses in evidence/suite-summary.json; all raw outputs in external evidence archive. No benchmark conclusion.
- Independent science probe: 32 geometric altitude values (16 Sun, 16 Moon) at 4 Earth sites × 4 dates 2000–2035, Swiss Ephemeris Moshier, topocentric true position, mean equinox/date, UT≈UTC. Max error 0.003857633° Sun, 0.021845909° Moon; exploratory budgets .05°/.5° both pass. Not an independent event-time or historical-epoch verification.
- RED F6/I2: `computePrecession` reuses previous epoch's matrix if within one day, returns requested JD. Same epoch can yield different matrices. Original observation delta 3.0613949705653176e-7, altitude delta 2.533661347e-6° (~0.0091 arcsec); standalone reproduction `tools/architecture/precession-order-probe.mjs`. Retain red; do not hide with tolerance. Need contract for deterministic cache keys, accuracy and returned epoch metadata.
- Static inventory no exact duplicate function bodies (scope parser scan); two possibly unused horizontal wrappers in app/search.js remain candidates, not proven unreachable in every consumer. Do not remove without checks.
- Simulated Teodor/astronomer reviews same context; no independent reviewer approval. Scoped observer-isolation experiment SUCCESS; whole refactor and scientific/UI acceptance INCONCLUSIVE. F6 RED.

## ARTIFACTS / reproduce

Raw evidence in `docs/research/evidence/`; external archive contains full per-test logs, sources patch and builds. Build SHA256 for the tested artifact snapshots (assembled before code commit; embedded build timestamp and then-current HEAD are metadata, not source provenance): readable `8feec0f0a4a33c1961c07f6d296480681075f5f52b1bb287ec3b74128676f2bc`; release `5c0a9fa02e046082bbe4ddf0d66830c1f16de688d7f607a80bd14ece2163c49f`. Builds embed time and Git HEAD, so bit-for-bit reproducibility is not yet a contract. Compare payload after excluding the build label and retain raw artifact hashes separately. Bundle checksum supplied externally, avoid self-referential hash. Rebuild with `python3 build.py` or `python3 build.py release`; test with `node tests/find-context.mjs`, `node tests/find-headless.mjs`, `node --expose-internals tests/find-headless.mjs --trace`. Full per-file runner: `mkdir -p ../skymap-stage2-logs`, `python3 tools/architecture/run-suite.py readable 0 82` on readable build (split into smaller ranges if needed), then release build and same command with `release`. Inspect logs/exit status, not just runner exit. Independent oracle: `python3 tools/architecture/ephemeris-audit.py` (requires installed swisseph). Negative control `node tools/architecture/precession-order-probe.mjs`.

## HOLD / RCP

- Browser acceptance: inherited `net::ERR_BLOCKED_BY_ADMINISTRATOR` on local navigation, historical log evidence/browser-check-prior.log; missing npm offline dependency also recorded previously. No fresh browser execution in stage 2. Return condition: ordinary authorized browser runtime and required dependencies available and verified; then full offline/interaction/mobile/UX gate. Do not attempt to relax controls. This does not block independent Node science experiments.
- Interrupted aggregate test: tool timeout, 48 complete stands and partial log, no active process observed afterward. StreamingExecNotEnabledContainerError: streaming unavailable; supported synchronous commands used for independent groups. CONTINUE per-file verification; evidence records completion separately. No pending process or conflicting writes from these runs observed. No claim that interrupted make completed.
- Historical HOLD: photo observation P1 requires actual photo (HANDOFF.md); UI composition 1A awaits product decision per prior handoff. Unchanged.

## NEXT

R0 on exact checkpoint. F6 precession deterministic-cache critical gate: inspect history, establish declared epoch/approximation contract, add negative controls for interleaved epochs and independent reference, minimal candidate and tests; measure computational cost separately in comparable builds. Then extend graph of semantic frame/event boundaries; independently verify star and planet coordinate transforms and event times/validity, before additional broad UI decomposition. Maintain HOLDs. Update STATE and review each candidate before external recommendation. Do not merge master while critical gates remain open.
