#!/usr/bin/env python3
"""Independent exploratory science probes. No package/runtime dependency.
Swiss Ephemeris Moshier and published Hipparcos astrometry via SIMBAD.
Do not treat input range or these sparse samples as an accuracy guarantee.
Run after make science. Requires locally installed pyswisseph and scipy.
"""
import datetime as dt,json,math,pathlib,subprocess
import swisseph as swe
from scipy.optimize import brentq
ROOT=pathlib.Path(__file__).resolve().parents[2]
# Budgets declared before execution. These are exploratory sample budgets.
BUDGET={'planet_deg':0.5,'sunrise_seconds':120,'sirius_arcsec':60}
DATES=['2000-01-01T12:00:00.000Z','2026-06-21T12:00:00.000Z','2026-08-12T17:48:00.000Z','2035-12-21T00:00:00.000Z']
PLANETS=dict(zip(['mercury','venus','mars','jupiter','saturn','uranus','neptune'],[swe.MERCURY,swe.VENUS,swe.MARS,swe.JUPITER,swe.SATURN,swe.URANUS,swe.NEPTUNE]))
SITE={'body':'earth','latitudeDeg':55.75,'longitudeEastDeg':37.6}
req=[]
def add(instant,q,site=SITE):req.append({'observer':site,'instant':instant,'query':q})
for date in DATES:
    for p in PLANETS:add(date,{'op':'observe','target':'planet:'+p})
for date in DATES:
    add(date,{'op':'crossing','value':{'op':'altitude','target':'body:sun'},'threshold':-.833,'direction':'increasing','search':{'maxDays':1,'stepSec':600,'direction':'future'}})
for date in ['2000-01-01T12:00:00.000Z','2026-08-12T23:00:00.000Z','2100-01-01T12:00:00.000Z']:
    add(date,{'op':'observe','target':'hr:2491'})
js='''import fs from 'node:fs'; import {runScience,scienceModel,scienceSchema} from %s;
const input=JSON.parse(fs.readFileSync(0,'utf8')); console.log(JSON.stringify(input.map(x=>runScience(JSON.stringify({schema:scienceSchema,model:scienceModel,...x})).result)));'''%json.dumps((ROOT/'dist/skymap-science.mjs').as_uri())
res=json.loads(subprocess.run(['node','--input-type=module','-e',js],input=json.dumps(req),text=True,capture_output=True,check=True).stdout)
def jd(s):return dt.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()/86400+2440587.5
def unit(ra,dec):
    a,d=map(math.radians,(ra,dec));return [math.cos(d)*math.cos(a),math.cos(d)*math.sin(a),math.sin(d)]
def angle(a,b):
    x=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
    return math.degrees(math.atan2(math.hypot(*x),sum(i*j for i,j in zip(a,b))))
# Geocentric geometric mean-of-date; no light-time, nutation, aberration.
flags=swe.FLG_MOSEPH|swe.FLG_EQUATORIAL|swe.FLG_NONUT|swe.FLG_TRUEPOS
rows=[]
for r,p in zip(req,res):
    q=r['query'];j=jd(r['instant']);site=r['observer'];lat,lon=site['latitudeDeg'],site['longitudeEastDeg']
    if q.get('target','').startswith('planet:'):
        name=q['target'].split(':')[1];v,f=swe.calc_ut(j,PLANETS[name],flags);assert f&swe.FLG_MOSEPH and f&swe.FLG_NONUT and f&swe.FLG_TRUEPOS
        c=p['equatorialOfDate'];err=angle(unit(c['raHours']*15,c['decDeg']),unit(v[0],v[1]));rows.append({'kind':'planet_deg','target':name,'date':r['instant'],'error':err,'oracleRaDeg':v[0],'oracleDecDeg':v[1],'flags':f,'result':c})
    elif q['op']=='crossing':
        swe.set_topo(lon,lat,0)
        def f(t):
            v,fl=swe.calc_ut(t,swe.SUN,flags|swe.FLG_TOPOCTR);assert fl&swe.FLG_TOPOCTR and fl&swe.FLG_MOSEPH
            ecl,_=swe.calc_ut(t,swe.ECL_NUT,swe.FLG_MOSEPH)
            H=math.radians(swe.sidtime0(t,ecl[1],0)*15+lon-v[0]);phi,d=map(math.radians,(lat,v[1]))
            return math.degrees(math.asin(math.sin(phi)*math.sin(d)+math.cos(phi)*math.cos(d)*math.cos(H)))+.833
        a=j;root=None
        for k in range(1,145):
            b=j+k/144
            if f(a)<0 and f(b)>=0:root=brentq(f,a,b,xtol=1e-10);break
            a=b
        assert root is not None and p['status']=='found'
        rows.append({'kind':'sunrise_seconds','date':r['instant'],'error':abs(jd(p['instant'])-root)*86400,'oracleJd':root,'result':p,'latitudeDeg':lat,'longitudeEastDeg':lon})
    else:
        # SIMBAD HIP 32349, ICRS J2000: 06 45 08.91728, -16 42 58.0171;
        # mu_alpha*cos(dec)=-546.01, mu_delta=-1223.07 mas/yr;
        # parallax 379.21 mas, radial velocity -5.50 km/s.
        # https://simbad.cds.unistra.fr/simbad/sim-basic?Ident=HIP+32349&submit=SIMBAD+search
        # Astrometry bibcode 2007A&A...474..653V, RV 2006AstL...32..759G.
        # Independent propagation in pc, with radial component (not assumed zero).
        a=(6+45/60+8.91728/3600)*15;d=-(16+42/60+58.0171/3600);ar,dr=map(math.radians,(a,d));u=unit(a,d)
        ea=[-math.sin(ar),math.cos(ar),0];ed=[-math.sin(dr)*math.cos(ar),-math.sin(dr)*math.sin(ar),math.cos(dr)]
        dist=1000/379.21;ma,md=[math.radians(v/3600000) for v in [-546.01,-1223.07]];vr=-5.50*31557600/3.0856775814913673e13
        years=(j-2451545)/365.25;v=[dist*u[i]+years*(dist*(ma*ea[i]+md*ed[i])+vr*u[i]) for i in range(3)];norm=math.hypot(*v);v=[x/norm for x in v]
        c=p['stellarJ2000'];err=angle(unit(c['raHours']*15,c['decDeg']),v)*3600
        rows.append({'kind':'sirius_arcsec','date':r['instant'],'error':err,'oracleUnit':v,'result':c})
summary={k:{'n':sum(x['kind']==k for x in rows),'max_abs_error':max(x['error'] for x in rows if x['kind']==k),'budget':b,'within_budget':all(x['error']<=b for x in rows if x['kind']==k)} for k,b in BUDGET.items()}
print(json.dumps({'swisseph':swe.version,'flags':flags,'summary':summary,'rows':rows},indent=2))
