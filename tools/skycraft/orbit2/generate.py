"""Teacher only: generate geometric synthetic angular observations and separate truth."""
import argparse, json, math
from pathlib import Path
import numpy as np
import swisseph as swe

ARC = 180 * 3600 / np.pi
FLAGS = swe.FLG_MOSEPH | swe.FLG_TRUEPOS | swe.FLG_NONUT | swe.FLG_J2000 | swe.FLG_XYZ | swe.FLG_HELCTR | swe.FLG_SPEED

def unit(v):
    return v / np.linalg.norm(v)

def eph(jd, obj):
    a, flags = swe.calc(jd, obj, FLAGS)
    if flags & FLAGS != FLAGS:
        raise RuntimeError(f'wrong flags {flags}, requested {FLAGS}')
    return np.array(a)

def generate(out):
    out.mkdir(parents=True, exist_ok=True)
    start = swe.julday(1781, 3, 13, 22 + 40/60, swe.GREG_CAL)
    days = sorted(set([0,2,4,7,11,16,17,19,20,24,34,182,365] + list(range(42, 631, 7))))
    rng = np.random.default_rng(1781)
    rows = []
    truth = []
    for d in days:
        earth = eph(start+d, swe.EARTH)
        target = eph(start+d, swe.URANUS)
        u = unit(target[:3]-earth[:3]); sun=unit(-earth[:3])
        elong = float(np.degrees(np.arccos(np.clip(u @ sun,-1,1))))
        if elong < 45: continue
        # orthonormal local east/north in fixed mean ecliptic J2000.
        e = unit(np.cross([0,0,1],u)); n=np.cross(u,e)
        noise = rng.normal(size=2)
        base={'day':d,'jdTT':start+d,'earthAU':earth[:3].tolist(),'earthAUPerYear':(earth[3:]*365.25).tolist()}
        rows.append((base,u,e,n,noise))
        truth.append({**base,'direction':u.tolist(),'heliocentricAU':target[:3].tolist(),'heliocentricAUPerYear':(target[3:]*365.25).tolist(),'elongationDeg':elong})
    for sigma in [1,10,60]:
        obs=[]
        for base,u,e,n,noise in rows:
            v=unit(u+sigma/ARC*(noise[0]*e+noise[1]*n))
            obs.append({**base,'direction':v.tolist(),'sigmaArcsec':sigma})
        data={'schema':'skycraft.orbit-angular/1','frame':'mean ecliptic J2000; geometric geocentric; JD TT; AU, Julian year','observations':obs}
        (out/f'obs-{sigma}.json').write_text(json.dumps(data,indent=2)+'\n')
    (out/'teacher.json').write_text(json.dumps({'source':'Swiss Ephemeris '+swe.version+' Moshier; geometric heliocentric XYZ; TT','flags':FLAGS,'seed':1781,'selection':'elongation >=45 deg, synthetic sampling only','rows':truth},indent=2)+'\n')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('out',type=Path);generate(p.parse_args().out)
