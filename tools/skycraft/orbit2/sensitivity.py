"""Matched noise, compare SkyMap source generator to Moshier generator.
Teacher data read only in generator/evaluator, not fit.py.
"""
import argparse,json,subprocess,sys,tempfile
from pathlib import Path
import numpy as np
from orbit import ARC,basis,unit,separation,predict
from evaluate import eval_fit
HERE=Path(__file__).resolve().parent; ROOT=HERE.parents[2]
def run(out):
    with tempfile.TemporaryDirectory() as tmp:
        m=Path(tmp)/'samples.mjs';subprocess.run([sys.executable,str(ROOT/'tools/build-science.py'),str(m)],check=True,stdout=subprocess.DEVNULL)
        with m.open('a') as f:f.write('\n'+(HERE/'skymap-samples.mjs').read_text())
        samples=json.loads(subprocess.check_output(['node',str(m),str(out/'teacher.json')],text=True))
    (out/'skymap-samples.json').write_text(json.dumps(samples,indent=2)+'\n')
    teacher=json.loads((out/'teacher.json').read_text());tr=teacher['rows'];sr=samples['rows'];assert [r['day'] for r in tr]==[r['day'] for r in sr]
    dif=separation(np.array([r['direction'] for r in sr]),np.array([r['direction'] for r in tr])); de=np.linalg.norm(np.array([r['earthAU'] for r in sr])-np.array([r['earthAU'] for r in tr]),axis=1)
    results=[]
    for sig in [1,10]:
        rng=np.random.default_rng(1781);rows=[]
        for r in sr:
            u=unit(np.array(r['direction']));e,n=basis(u);z=rng.normal(size=2);v=unit(u+sig/ARC*(z[0]*e+z[1]*n));rows.append({**r,'direction':v.tolist(),'sigmaArcsec':sig})
        for arc in ([365] if sig==1 else [34,182,365]):
            req={'schema':'skycraft.orbit-angular/1','frame':'mean ecliptic J2000; geometric geocentric; JD TT; AU, Julian year','observations':[r for r in rows if r['day']<=arc]}
            # JD field is numerically matched TT; actual source limitations in provenance.
            q=out/f'skymap-train-{arc}-{sig}.json';q.write_text(json.dumps(req,indent=2)+'\n');f=json.loads(subprocess.check_output([sys.executable,str(HERE/'fit.py'),str(q)],text=True));(out/f'skymap-fit-{arc}-{sig}.json').write_text(json.dumps(f,indent=2)+'\n')
            s=eval_fit(f,teacher);s['nominalArcDays']=arc
            same=eval_fit(f,{'rows':sr});s['withinSkyMapHoldout']={m:v.get('holdoutErrorArcsec') for m,v in same['models'].items()}
            results.append(s);print('DONE SkyMap',arc,sig,flush=True)
    (out/'sensitivity.json').write_text(json.dumps({'model':samples['model'],'scope':samples['scope'],'maxDirectionErrorArcsec':float(max(dif)),'maxEarthDifferenceAU':float(max(de)),'directionErrors':[{'day':r['day'],'arcsec':float(x)} for r,x in zip(sr,dif)],'runs':results},indent=2,allow_nan=False)+'\n')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('out',type=Path);run(p.parse_args().out)
