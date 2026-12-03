"""Estimator process. Receives only a training file, never the truth or holdout file."""
import argparse,json,sys,itertools
from pathlib import Path
import numpy as np
from orbit import Problem, elements, gauss, predict, separation

def run(data):
    if set(data)!= {'schema','frame','observations'} or data['schema']!='skycraft.orbit-angular/1' or data['frame']!='mean ecliptic J2000; geometric geocentric; JD TT; AU, Julian year': raise ValueError('unsupported request')
    rows=data['observations']; allowed={'day','jdTT','earthAU','earthAUPerYear','direction','sigmaArcsec'}
    for row in rows:
        if set(row)!=allowed: raise ValueError('unexpected observation fields')
        if any(np.shape(row[k])!=(3,) for k in ('earthAU','earthAUPerYear','direction')) or not all(np.all(np.isfinite(row[k])) for k in allowed): raise ValueError('invalid data')
    p=Problem(rows); out={'schema':'skycraft.orbit-fit/1','epochJDTT':rows[0]['jdTT'],'days':[r['day'] for r in rows],'sigmaArcsec':rows[0]['sigmaArcsec'],'fits':{}}
    for model in ['circular','parabolic','free']:
        p.failures=0;z,info=p.fit(model)
        if z is None:out['fits'][model]={'status':'no-converged-solution','search':info};continue
        r,v=p.state(z.x,model); sep=separation(predict(r,v,rows[0]['jdTT'],rows),p.u)
        # Jacobian rank is numerical and scaled by parameter units; report it as such.
        ss=np.linalg.svd(z.jac,compute_uv=False)
        entry={'status':'converged','rAU':r.tolist(),'vAUPerYear':v.tolist(),'parameters':z.x.tolist(),'elements':elements(r,v),'rangeAU':float(np.linalg.norm(r-p.R[0])),'rangeRateAUPerYear':float((v-p.V)@((r-p.R[0])/np.linalg.norm(r-p.R[0]))),'chi2':float(2*z.cost),'dof':2*len(rows)-len(z.x),'trainRmsArcsec':float(np.sqrt(np.mean(sep**2))),'search':info,'activeMask':z.active_mask.tolist(),'jacobianSingularValues':ss.tolist()}
        if model=='free':
            # Local covariance using known measurement variance, not reduced chi2;
            # use full rank only. Poor conditioning is itself a result.
            _,s,vt=np.linalg.svd(z.jac,full_matrices=False)
            if s[-1]>s[0]*1e-12:
                cov=(vt.T/s**2)@vt
                entry['localLogRangeRateCovariance']=cov[:2,:2].tolist()
        out['fits'][model]=entry
    # Gauss is a preliminary approximation. Test the original early
    # triplet plus up to 24 deterministically chosen, well-separated
    # triplets ranked by geometry determinant (not target truth). Include
    # a full-arc triplet as an explicitly approximate diagnostic.
    a=[r for r in rows if r['day']<=34]; early=[0,len(a)//2,len(a)-1]
    triples=[]
    for i,j,k in itertools.combinations(range(len(rows)),3):
        if rows[k]['day']-rows[i]['day']<=70 and min(rows[j]['day']-rows[i]['day'],rows[k]['day']-rows[j]['day'])>=2:
            det=abs(p.u[i]@np.cross(p.u[j],p.u[k])); triples.append((det,(i,j,k)))
    ids=list(dict.fromkeys([tuple(early),(0,len(rows)//2,len(rows)-1)]+[idx for _,idx in sorted(triples,reverse=True)[:24]]))
    candidates=[]; diagnostics=[]
    for idx in ids:
        triplet=[rows[i] for i in idx]; cands,d0=gauss(triplet); days=[r['day'] for r in triplet]
        diagnostics.append({'days':days,'D0':d0,'positiveRangeCandidates':len(cands)})
        for c in cands:
            c['days']=days
            try:
                q=predict(np.array(c['rAU']),np.array(c['vAUPerYear']),c['epochJDTT'],rows)
                c['trainRmsArcsec']=float(np.sqrt(np.mean(separation(q,p.u)**2)))
            except (ValueError,FloatingPointError):c['trainRmsArcsec']=None
            candidates.append(c)
    candidates.sort(key=lambda c:float('inf') if c['trainRmsArcsec'] is None else c['trainRmsArcsec'])
    out['gauss']={'selection':'best training angular RMS among sampled preliminary candidates; not refined','triplets':diagnostics,'candidates':candidates}
    return out

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('input',type=Path);args=p.parse_args()
    print(json.dumps(run(json.loads(args.input.read_text())),indent=2,allow_nan=False))
