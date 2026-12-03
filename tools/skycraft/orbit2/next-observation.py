"""Illustrative observation planner: finite profile sample and Earth-only schedule.
No target truth, no horizon/weather constraints. Not an optimal experiment design.
"""
import argparse,json
from pathlib import Path
import numpy as np
import swisseph as swe
from orbit import predict,unit
from generate import eph

def run(profile):
    start=profile['epochJDTT'];last=profile['days'][-1];days=list(range(last+7,last+181,7));rows=[{'day':d,'jdTT':start+d,'earthAU':eph(start+d,swe.EARTH)[:3].tolist()} for d in days]
    models=[s for s in profile['samples'] if s['deltaChi2']<=profile['thresholdDeltaChi2']]
    pred=np.array([predict(np.array(s['rAU']),np.array(s['vAUPerYear']),start,rows) for s in models]);report=[]
    for i,row in enumerate(rows):
        u=pred[:,i,:];sun=unit(-np.array(row['earthAU']));elo=np.degrees(np.arccos(np.clip(u@sun,-1,1)));spread=np.degrees(np.arccos(np.clip(np.min(u@u.T),-1,1)))
        report.append({'day':row['day'],'daysAfterLast':row['day']-last,'minSolarElongationDeg':float(min(elo)),'maxPairwiseAngularSpreadDeg':float(spread),'eligible':bool(min(elo)>=45)})
    eligible=[r for r in report if r['eligible']];best=max(eligible,key=lambda x:x['maxPairwiseAngularSpreadDeg']) if eligible else None
    return {'scope':'sampled candidate orbits only; maximize spread over next 180 days with minimum predicted solar elongation >=45 deg; no horizon, instrument or observing logistics; not an entropy optimum','nModels':len(models),'firstEligible':eligible[0] if eligible else None,'maxSpreadEligible':best,'rows':report}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('profile',type=Path);print(json.dumps(run(json.loads(p.parse_args().profile.read_text())),indent=2,allow_nan=False))
