"""Teacher process. Evaluate fitted states on withheld clean directions only."""
import json,sys
from pathlib import Path
import numpy as np
from orbit import predict,separation,elements
from scipy.stats import chi2

def eval_fit(fit,teacher):
    last=fit['days'][-1]; rest=teacher['rows']; hold=[next(x for x in rest if x['day']>=last+dt) for dt in [30,90]]
    truth=np.array([x['direction'] for x in hold]); result={'days':fit['days'],'sigmaArcsec':fit['sigmaArcsec'],'holdoutDays':[x['day'] for x in hold],'models':{}}
    for m,f in fit['fits'].items():
        if f['status']!='converged':result['models'][m]=f;continue
        q=predict(np.array(f['rAU']),np.array(f['vAUPerYear']),fit['epochJDTT'],hold)
        result['models'][m]={k:f[k] for k in ['status','elements','rangeAU','rangeRateAUPerYear','chi2','dof','trainRmsArcsec','activeMask']}
        result['models'][m].update({'holdoutErrorArcsec':separation(q,truth).tolist(),'gofP':float(chi2.sf(f['chi2'],f['dof'])) if f['dof']>0 else None})
    result['gauss']=[]
    for c in fit['gauss']['candidates']:
        try:
            q=predict(np.array(c['rAU']),np.array(c['vAUPerYear']),c['epochJDTT'],hold); errors=separation(q,truth).tolist()
        except (ValueError,FloatingPointError):errors=None
        result['gauss'].append({'days':c['days'],'elements':c['elements'],'trainRmsArcsec':c['trainRmsArcsec'],'holdoutErrorArcsec':errors})
    return result
if __name__=='__main__':
    root=Path(sys.argv[1]);teacher=json.loads((root/'teacher.json').read_text());runs=[]
    for arc in [7,34,182,365]:
        for sig in [1,10,60]:
            f=json.loads((root/f'fit-{arc}-{sig}.json').read_text());q=eval_fit(f,teacher);q['nominalArcDays']=arc;runs.append(q)
    t=teacher['rows'][0];print(json.dumps({'teacherElementsAtEpoch':elements(np.array(t['heliocentricAU']),np.array(t['heliocentricAUPerYear'])),'runs':runs},indent=2,allow_nan=False))
