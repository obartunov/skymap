#!/usr/bin/env python3
"""Exploratory external oracle for the FIND context, modern Earth sites only.
Requires locally installed pyswisseph; not a product or mandatory test dependency.
Run from any directory. No download, no network; Moshier ephemeris.
"""
import json, math, pathlib, subprocess, statistics
import swisseph as swe
ROOT=pathlib.Path(__file__).resolve().parents[2]
FILES=['data/catalog.js','lib/civil_time.js','lib/sample.js','lib/event_search.js','lib/astro.js','lib/geom.js','lib/precess.js','lib/sunmoon.js','lib/planets.js','lib/find_engine.js']
# Predeclared exploratory budgets; not accuracy guarantees outside this grid.
BUDGET={'sun':0.05,'moon':0.5} # degrees in geometric altitude
DATES=['2000-01-01T12:00:00Z','2026-06-21T12:00:00Z','2026-08-12T17:48:00Z','2035-12-21T00:00:00Z']
SITES=[(0,0),(55.75,37.6),(-33,151),(70,-20)] # lat, east lon
program='\n'.join((ROOT/x).read_text() for x in FILES)
program+='\nconst rows=[];\nfor(const date of '+json.dumps(DATES)+') for(const [lat,lon] of '+json.dumps(SITES)+'''){
 const d=new Date(date),obs=createEarthObserver({latitudeDeg:lat,longitudeEastDeg:lon}),ctx=createFindContext(obs);
 for(const name of ['sun','moon']) rows.push({date,jd:julianDay(d),lat,lon,name,alt:evalValueIn({op:'altitude',target:{kind:'body',name}},+d,ctx)});
}
console.log(JSON.stringify(rows));'''
rows=json.loads(subprocess.run(['node'],input=program,text=True,capture_output=True,check=True).stdout)
flags=swe.FLG_MOSEPH|swe.FLG_EQUATORIAL|swe.FLG_NONUT|swe.FLG_TRUEPOS|swe.FLG_TOPOCTR
# Use UT as an approximation to UTC, true/mean-of-date coordinates; rotate
# with mean sidereal time. No atmospheric refraction. Swiss computes the
# terrestrial parallax independently; SkyMap omits solar diurnal parallax.
for r in rows:
 swe.set_topo(r['lon'],r['lat'],0)
 p,used=swe.calc_ut(r['jd'],swe.SUN if r['name']=='sun' else swe.MOON,flags)
 assert used&swe.FLG_MOSEPH and used&swe.FLG_TOPOCTR and used&swe.FLG_NONUT,used
 # Use the same geometrical definition with independently calculated mean
 # sidereal time (swe.sidtime0 with zero nutation, Swiss mean obliquity).
 ecl,_=swe.calc_ut(r['jd'],swe.ECL_NUT,swe.FLG_MOSEPH)
 H=math.radians((swe.sidtime0(r['jd'],ecl[1],0)*15+r['lon']-p[0]))
 phi,dec=map(math.radians,(r['lat'],p[1]))
 alt=math.degrees(math.asin(max(-1,min(1,math.sin(phi)*math.sin(dec)+math.cos(phi)*math.cos(dec)*math.cos(H)))))
 r.update(oracle=alt,error=r['alt']-alt,flags=used)
summary={}
for name,budget in BUDGET.items():
 errors=[abs(r['error']) for r in rows if r['name']==name]
 summary[name]={'n':len(errors),'max_abs_deg':max(errors),'mean_abs_deg':statistics.mean(errors),'budget_deg':budget,'within_budget':max(errors)<=budget}
print(json.dumps({'swisseph':swe.version,'pyswisseph':swe.__version__,'flags_requested':flags,'summary':summary,'rows':rows},indent=2))
