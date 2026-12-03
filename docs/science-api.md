# SkyMap Science API — v1 research contract

Status: ARCH-AUDIT-8 feasibility API, not a fully validated ephemeris service. The standalone ECMAScript module uses the actual SkyMap source and packed catalogs. No DOM, Canvas, window, application state or `app/` source is loaded. Some legacy UI-dependent definitions remain in mixed `lib/` files but are not exported or reached by the tested calls. The HTML continues to use the same common stellar and FIND sources.

## Build and replay

```sh
make science
node tools/science-query.mjs --model
node tools/science-query.mjs < docs/research/evidence/stage8/example-request.json
```

The builder emits `dist/skymap-science.mjs`, one self-contained ES module. Node 22.16.0 was tested; a module-capable browser has not been tested (existing browser HOLD). No npm or astronomical package is needed at runtime.

```js
import { scienceSchema, scienceModel, runScience } from './dist/skymap-science.mjs';
const request = {
  schema: scienceSchema,
  model: scienceModel,
  observer: { body: 'earth', latitudeDeg: 55.75, longitudeEastDeg: 37.6 },
  instant: '2026-08-12T23:00:00.000Z',
  query: {
    op: 'crossing', value: { op: 'altitude', target: 'body:sun' },
    threshold: -0.833, direction: 'increasing',
    search: { maxDays: 1, stepSec: 600, direction: 'future' }
  }
};
const response = runScience(JSON.stringify(request));
console.log(response.result);
// {status:'found', instant:'2026-08-13T01:57:16.816Z', value:..., unit:'deg'}
```

`runScience` takes JSON text and returns a fresh JSON-compatible object. The caller supplies the schema and model explicitly; an unknown fingerprint is an error, never a silent upgrade. The response echoes the parsed request and has `schema`, `model`, `provenance`, `result`. Preserve the exact request and module (or all source bytes in the manifest) for replay. `scienceModel` is SHA-256 over a canonical JSON manifest of source file hashes, including builder and catalogs. It is a conservative implementation identity, not a signature/authentication mechanism or numerical model-selection language; even comments can change it. The API does not include Git commit metadata in the model hash; that is recorded in STATE. Same-process and same-runtime independent-process exact results were verified. Bit-identical cross-JS-engine evaluation is not promised.

Input fields are closed, numeric fields must be finite JSON numbers, UTC timestamps must use canonical `Date.toISOString()` format with milliseconds. JSON object keys should be unique; this prototype uses standard `JSON.parse` (duplicate names are not independently detected). Coordinates use north latitude and east longitude, degrees, ranges [-90,90], [-180,180]. The `body` value is `earth` or `moon`. Site elevation, atmospheric conditions, custom rotation models, arbitrary JS callbacks, and UI controls are not part of this contract. Moon observer is explicitly experimental; observing the Moon from its own centre/surface is rejected. Earth centre is not an exposed observer type.

## Queries and identity

| Query | Parameters | Result |
|---|---|---|
| `observe` | `target` | Equatorial model coordinates of date (RA hours, Dec degrees); geometric altitude and north-through-east azimuth (degrees); UTC-like JD; for stars, position at requested instant in fixed J2000 frame (`stellarJ2000`) |
| `value` | `value` | Value with `unit` |
| `crossing` | `value`, `threshold`, `direction`, `search` | `found` + instant/value/unit, or `not-found-in-sampled-window` + null instant |

Value specifications: `{op:'altitude',target}`, `{op:'hour-angle',target}`, `{op:'angular-separation',a,b}`, `{op:'solar-longitude'}` (Earth only). Threshold is in the value's unit: altitude [-90,90], hour angle [-12,12], separation [0,180], solar longitude [0,360]. Search directions are `past`/`future`, while crossing direction `increasing`/`decreasing` describes chronological evolution, not traversal order. Maximum window 400 days, step 1–86400 seconds, at most 150000 coarse steps; no claim that a sampled search finds every crossing or a tangency. The numerical bisection tolerance is one second, not ephemeris accuracy. Search bounds must also remain in the allowed date range.

Targets: `hr:<positive HR number>` (BSC5 V/50, matched to AstroNet packed catalog), `body:sun`, `body:moon` (Earth only), `planet:mercury`, `planet:venus`, `planet:mars`, `planet:jupiter`, `planet:saturn`, `planet:uranus`, `planet:neptune`. Unknown, ambiguous HR or localized names are rejected. Only the existing model, not arbitrary supplied orbits, is exposed. Constellations, deep-sky objects, comets, eclipses with acceptance/classification, minimum search, series/trace and multi-stage experiment DSL are not part of v1.

The UI name crossmatch now associates 68/80 unique-coordinate names with their catalog entry and propagates the same proper motion in FIND and target positioning. Twelve names have multiple candidates inside the historical 0.06-degree radius; their old UI lookup and nearest-card association remain as compatibility behavior. They must not be silently promoted to stable HR identities; SkyCraft uses explicit HR. Crossmatch uniqueness is a property of the packed catalog/cutoff, not independent identification of all 68 stars.

## Physical and temporal qualifications

Proleptic Gregorian astronomical years, ISO/POSIX-like milliseconds, UT≈UTC; no leap seconds, explicit UT1/TT conversion, historical ΔT or precision Earth orientation. Input guard Earth star years -10000..10000, solar-system/Moon observer years 1800..2200. These are engineering guards, not calibrated accuracy intervals. Coordinate frame is the existing model's mean-of-date convention; no atmospheric refraction; terrestrial Moon parallax included, Sun and planets centre-based. Stellar positions use quantized J2000 coordinates, proper motion with unknown radial velocity set to zero, no full six-parameter stellar astrometry. Lunar rotation/frame is simplified and not independently accepted. A mathematical result for ancient dates is not evidence that local sky/time was physically accurate. Horizontal azimuth at exact zenith/nadir is a convention, not a defined physical direction. See SOURCES.md and research/evidence/stage8/science-oracle.json for tested independent comparisons only.

For SkyCraft, store a versioned request and model rather than a localized screen label or a UI screenshot. Results and any visualization are derived artifacts. Follow-up gates: independent physical acceptance, catalog identity for ambiguous named components, bounded time-series API and reproducible first educational experiment. No network service, framework or new UI required at this stage.
