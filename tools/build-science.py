#!/usr/bin/env python3
"""Build self-contained headless ES module from actual SkyMap source files."""
import hashlib,json,pathlib,sys
root=pathlib.Path(__file__).resolve().parents[1]
files=['data/embedded.js','data/bsc.js','data/catalog.js','data/comets.js',
       'lib/civil_time.js','lib/sample.js','lib/event_search.js','lib/astro.js',
       'lib/geom.js','lib/precess.js','lib/stellar.js','lib/sunmoon.js',
       'lib/planets.js','lib/find_engine.js','lib/science_api.js','tools/build-science.py']
manifest={f:hashlib.sha256((root/f).read_bytes()).hexdigest() for f in files}
model='sha256:'+hashlib.sha256(json.dumps(manifest,sort_keys=True,separators=(',',':')).encode()).hexdigest()
provenance={'sourcesSha256':manifest,'catalog':'BSC5 V/50; AstroNet quantized J2000 positions; BSC proper motions',
 'time':'ECMAScript ISO proleptic Gregorian / POSIX-like milliseconds; UT≈UTC; no leap seconds or TT/ΔT correction',
 'coordinates':'model equatorial mean of date; geometric horizontal, azimuth north through east; lunar parallax on Earth only, solar/planet positions centre-based; zenith azimuth convention not physical',
 'models':'SkyMap Meeus/Schlyter approximations; Vondrak long-term precession; linear stellar motion with zero unknown radial velocity; simplified lunar rotation',
 'validity':'v1 input limits: star Earth years -10000..10000; solar-system or Moon observer 1800..2200. Input limits are not accuracy guarantees. Ancient Earth rotation and lunar observer accuracy unvalidated.'}
parts=['// Generated from SkyMap; do not edit.\n','const SCIENCE_MODEL='+json.dumps(model)+';\n',
       'const SCIENCE_PROVENANCE='+json.dumps(json.dumps(provenance,ensure_ascii=False),ensure_ascii=False)+';\n']
for f in files[:-1]:
    s=(root/f).read_text()
    # Catalog producers retain their existing browser transport; the module
    # binds the exact same literal data locally, with no synthetic window.
    if f in ('data/embedded.js','data/bsc.js'):
        name='SKYDATA' if f=='data/embedded.js' else 'BSCDATA'
        old='window.'+name+' = '
        assert s.count(old)==1, f
        s=s.replace(old,'const '+name+' = ',1)
    parts.extend(['\n// '+f+'\n',s,'\n'])
out=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else root/'dist/skymap-science.mjs'
out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(''.join(parts));print(model,out)
