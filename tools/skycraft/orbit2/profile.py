"""Finite local profile-likelihood scan, not a posterior or exhaustive admissible region."""
import argparse,json
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares
from orbit import Problem,elements,predict,separation

def profile(req,fit):
    p=Problem(req['observations']); f=fit['fits']['free']; x=np.array(f['parameters']); cov=np.array(f['localLogRangeRateCovariance']); lo,hi,scale=p.bounds('free')
    sd=np.sqrt(cov[0,0]); slope=cov[0,1]/cov[0,0]; conditional=np.sqrt(max(0,cov[1,1]-cov[0,1]**2/cov[0,0])); assert conditional>0
    low,high=max(lo[0],x[0]-3.5*sd),min(hi[0],x[0]+3.5*sd)
    range_grid=sorted(set(np.linspace(low,high,31).tolist()+[x[0]])); samples=[]; failed=0; base=f['chi2']; threshold=5.991464547
    for lr in range_grid:
        start=x[1:].copy();start[0]+=slope*(lr-x[0]);start=np.clip(start,lo[1:]+1e-10,hi[1:]-1e-10)
        z=least_squares(lambda y:p.residual(np.r_[lr,y],'free'),start,bounds=(lo[1:],hi[1:]),x_scale=scale[1:],max_nfev=100,ftol=1e-9,xtol=1e-9)
        if not z.success:failed+=1;continue
        optimum=z.x[0]; rates=sorted(set(np.linspace(max(lo[1],optimum-3.5*conditional),min(hi[1],optimum+3.5*conditional),17).tolist()+[optimum])); start=np.r_[lr,z.x]
        for rd in rates:
            y=p.profile(start,lr,rd)
            if y is None:failed+=1;continue
            v,c=y; state=p.state(v,'free'); el=elements(*state)
            samples.append({'rangeAU':float(np.exp(lr)),'rangeRateAUPerYear':float(rd),'chi2':c,'deltaChi2':c-base,'elements':el,'rAU':state[0].tolist(),'vAUPerYear':state[1].tolist()})
    assert samples and min(z['deltaChi2'] for z in samples)>-0.01, 'profile found a materially better minimum'
    accepted=[s for s in samples if s['deltaChi2']<=threshold];assert accepted
    def extent(key):return [min(s[key] for s in accepted),max(s[key] for s in accepted)]
    return {'days':fit['days'],'sigmaArcsec':fit['sigmaArcsec'],'epochJDTT':fit['epochJDTT'],'thresholdDeltaChi2':threshold,'samples':samples,'acceptedCount':len(accepted),'acceptedRangeAU':extent('rangeAU'),'acceptedRangeRateAUPerYear':extent('rangeRateAUPerYear'),'boundOrbits':sum(s['elements']['e']<1 for s in accepted),'failedGridFits':failed,'finiteDomain':{'rangeAU':[.3,100],'rangeRateAUPerYear':[-30,30]},'logRangeGrid':[low,high],'conditionalStepAUPerYear':conditional,'scope':'adaptive local finite grid; nuisance parameters refit; 2-d asymptotic threshold; not exhaustive or posterior; boundary and nonlinearity limit coverage'}

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('root',type=Path);ap.add_argument('arc',type=int);a=ap.parse_args();f=json.loads((a.root/f'fit-{a.arc}-10.json').read_text());req=json.loads((a.root/f'train-{a.arc}-10.json').read_text());print(json.dumps(profile(req,f),indent=2,allow_nan=False))
