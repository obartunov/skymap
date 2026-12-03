#!/usr/bin/env python3
"""Independent numerical check against Swiss Ephemeris/Moshier. Not JPL.
Input: serialized experiment result on stdin. All times treated as UT-like.
"""
import json,sys,math
import swisseph as swe
r=json.load(sys.stdin)
# Acceptance thresholds for the wide-field experiment, not the eyepiece.
# 5' is ~1% of the 7 degree full field; 0.3' resolves the measured drift.
# The much stricter 0.1' positional check is an explicit negative gate.
budget={'widePositionArcmin':5,'relativeDisplacementArcmin':0.3,'eyepiecePositionArcmin':0.1}
flags=swe.FLG_MOSEPH|swe.FLG_EQUATORIAL|swe.FLG_TRUEPOS|swe.FLG_NONUT

def v(a,d):
 a,d=map(math.radians,(a,d));return math.cos(a)*math.cos(d),math.sin(a)*math.cos(d),math.sin(d)
def angle(a,b):
 c=(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]);return math.degrees(math.atan2(math.hypot(*c),sum(x*y for x,y in zip(a,b))))*60
rows=[];first=None
for f in r['frames']:
 jd=f['jdUtcLike']; t=f['targetTruth']; p,fl=swe.calc_ut(jd,swe.URANUS,flags); q,fj=swe.calc_ut(jd,swe.URANUS,flags|swe.FLG_J2000)
 assert fl&flags==flags and fj&(flags|swe.FLG_J2000)==(flags|swe.FLG_J2000)
 u=v(q[0],q[1]); first=u if first is None else first; oracle_move=angle(first,u)
 move=next(p['displacementArcmin'] for p in f['points'] if p['id']==r['targetId'])
 rows.append({'instant':f['instant'],'positionErrorArcmin':angle(v(t['raHours']*15,t['decDeg']),v(p[0],p[1])),'modelDisplacementArcmin':move,'oracleDisplacementArcmin':oracle_move,'displacementErrorArcmin':abs(move-oracle_move),'oracleMeanOfDateRaDeg':p[0],'oracleMeanOfDateDecDeg':p[1],'oracleJ2000RaDeg':q[0],'oracleJ2000DecDeg':q[1],'flags':fl,'flagsJ2000':fj})
maxpos=max(x['positionErrorArcmin'] for x in rows);maxmove=max(x['displacementErrorArcmin'] for x in rows)
out={'oracle':'Swiss Ephemeris '+swe.version+' Moshier; geometric geocentric non-nutated, mean-of-date positions; J2000 relative displacement','budget':budget,'maxPositionErrorArcmin':maxpos,'maxDisplacementErrorArcmin':maxmove,'widePositionPass':maxpos<=budget['widePositionArcmin'],'displacementPass':maxmove<=budget['relativeDisplacementArcmin'],'eyepiecePositionPass':maxpos<=budget['eyepiecePositionArcmin'],'rows':rows}
print(json.dumps(out,indent=2)); assert out['widePositionPass'] and out['displacementPass'] and not out['eyepiecePositionPass']
