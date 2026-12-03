"""Acceptance of actual fit/replay paths; no claim about historical astrometry."""
import json,sys,tempfile,shutil,subprocess,hashlib,os,pstats
from pathlib import Path
import numpy as np
from scipy.integrate import solve_ivp
from orbit import MU,ARC,Problem,unit,separation,predict,elements
HERE=Path(__file__).resolve().parent

def main(root):
    report={};truth=json.loads((root/'teacher.json').read_text())['rows'];summ=json.loads((root/'summary.json').read_text())
    # Independent reference propagation for actual best states and held-out positions.
    checked=[]
    for run in summ['runs']:
        a,s=run['nominalArcDays'],run['sigmaArcsec'];fit=json.loads((root/f'fit-{a}-{s}.json').read_text());obs=json.loads((root/f'train-{a}-{s}.json').read_text())['observations'];hold=[next(r for r in truth if r['day']==d) for d in run['holdoutDays']]
        for model,f in fit['fits'].items():
            assert f['status']=='converged'
            r=np.array(f['rAU']);v=np.array(f['vAUPerYear']);epoch=fit['epochJDTT'];ts=np.array([(z['jdTT']-epoch)/365.25 for z in obs+hold]);R=np.array([z['earthAU'] for z in obs+hold]);u=np.array([z['direction'] for z in obs+hold]);uniq,indices=np.unique(ts,return_inverse=True)
            def ode(t,x):return np.r_[x[3:],-MU*x[:3]/np.linalg.norm(x[:3])**3]
            z=solve_ivp(ode,[0,float(max(uniq))],np.r_[r,v],t_eval=uniq,method='DOP853',rtol=2e-13,atol=2e-14);assert z.success
            q=unit(z.y[:3,indices].T-R);err=separation(q,predict(r,v,epoch,obs+hold));assert max(err)<.001,(a,s,model,max(err));res=separation(q,u);n=len(obs)
            assert abs(float(np.sqrt(np.mean(res[:n]**2)))-f['trainRmsArcsec'])<.001
            assert np.max(np.abs(res[n:]-run['models'][model]['holdoutErrorArcsec']))<.001
            if model=='circular':assert abs(elements(r,v)['e'])<1e-10
            if model=='parabolic':assert abs(elements(r,v)['e']-1)<1e-10
            checked.append({'arc':a,'sigma':s,'model':model,'maxIndependentPredictionDifferenceArcsec':float(max(err))})
    report['independentActualFitChecks']=checked
    # Distinct process in a directory containing only estimator source and training data.
    with tempfile.TemporaryDirectory() as tmp:
        p=Path(tmp)
        for f in ['fit.py','orbit.py']:shutil.copyfile(HERE/f,p/f)
        req=root/'train-34-10.json';shutil.copyfile(req,p/'request.json')
        def execute(args):return subprocess.check_output([sys.executable,*args],cwd=p)
        base=execute(['fit.py','request.json']);assert base==(root/'fit-34-10.json').read_bytes()
        traced=execute(['-m','cProfile','-o','profile.pstats','fit.py','request.json']);assert traced==base
        stats=pstats.Stats(str(p/'profile.pstats'));calls=[]
        for (file,line,name),(cc,nc,tt,ct,callers) in stats.stats.items():
            if Path(file).name in ['orbit.py','fit.py']:
                for (src,l,nm),counts in callers.items():
                    if Path(src).name in ['orbit.py','fit.py']:
                        calls.append({'caller':f'{Path(src).name}:{l}:{nm}','callee':f'{Path(file).name}:{line}:{name}','calls':counts[1] if isinstance(counts,tuple) else counts})
        report['trace']={'profileTotalCalls':stats.total_calls,'internalEdges':sorted(calls,key=lambda x:(x['caller'],x['callee'])),'traceResultSha256':hashlib.sha256(traced).hexdigest(),'scope':'Python cProfile caller/callee aggregate, not timing or full event order'}
        neg=[];d=json.loads(req.read_text())
        for label,mutation in [('teacher_field',lambda a:a.update({'target':'known'})),('teacher_distance',lambda a:a['observations'][0].update({'distanceAU':19})),('zero_sigma',lambda a:a['observations'][0].update({'sigmaArcsec':0})),('repeat_time',lambda a:a['observations'][1].update({'jdTT':a['observations'][0]['jdTT']}))]:
            a=json.loads(req.read_text());mutation(a);(p/'bad.json').write_text(json.dumps(a));z=subprocess.run([sys.executable,'fit.py','bad.json'],cwd=p,capture_output=True);assert z.returncode!=0 and not z.stdout;neg.append(label)
        report['negativeControls']=neg
    # Check every profiled sample's recorded membership is recomputable and scope retained.
    for a in [34,182,365]:
        z=json.loads((root/f'profile-{a}.json').read_text());accepted=[s for s in z['samples'] if s['deltaChi2']<=z['thresholdDeltaChi2']];assert len(accepted)==z['acceptedCount'];assert min(s['rangeAU'] for s in accepted)==z['acceptedRangeAU'][0];assert max(s['rangeAU'] for s in accepted)==z['acceptedRangeAU'][1]
    print(json.dumps(report,indent=2,allow_nan=False))
if __name__=='__main__':main(Path(sys.argv[1]).resolve())
