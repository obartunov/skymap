"""Independent analytic and numerical controls for the research estimator."""
import json,sys
import numpy as np
from scipy.integrate import solve_ivp
from orbit import MU,ARC,propagate,elements,gauss,unit,separation,Problem,predict

def main():
    report={}
    t=np.array([-1.,-.3,0.,.2,1.3]); r=np.array([19.,0,0]); v=np.array([0,np.sqrt(MU/19),0]); w=np.sqrt(MU/19**3)
    ref=19*np.column_stack((np.cos(w*t),np.sin(w*t),np.zeros_like(t))); err=np.max(np.linalg.norm(propagate(r,v,t)-ref,axis=1)); assert err<2e-8;report['circularMaxAU']=float(err)
    q=4.;r=np.array([q,0.,0.]);v=np.array([0.,np.sqrt(2*MU/q),0.]); # Barker equation, exact at perihelion.
    D=2*np.sinh(np.arcsinh(1.5*t/np.sqrt(2*q**3/MU))/3);ref=q*np.column_stack((1-D**2,2*D,np.zeros_like(D)));err=np.max(np.linalg.norm(propagate(r,v,t)-ref,axis=1));assert err<2e-8;report['parabolicMaxAU']=float(err)
    cases=[]
    for r,v in [(np.array([3.,.3,.7]),np.array([-.3,3.8,.4])),(np.array([2.,-.3,.2]),np.array([1.,8.,.3])),(np.array([18.95,.2,.04]),np.array([.15,1.4,.02])),(np.array([1.3,1.4,-.7]),np.array([2.,-.5,1.]))]:
        def ode(_,x):return np.r_[x[3:],-MU*x[:3]/np.linalg.norm(x[:3])**3]
        ref=np.array([solve_ivp(ode,[0,float(dt)],np.r_[r,v],method='DOP853',rtol=2e-13,atol=2e-14).y[:3,-1] if dt else r for dt in t]); err=np.max(np.linalg.norm(propagate(r,v,t)-ref,axis=1));assert err<2e-8;cases.append({'elements':elements(r,v),'maxAU':float(err)})
    report['DOP853']=cases
    # An inclined exact orbit and independent circular Earth trajectory.
    r=np.array([3.,2.,1.]);v=np.cross([0.,0.,1.],r);v=unit(v)*np.sqrt(MU/np.linalg.norm(r));epoch=2451545.;tt=np.array([0.,.003,.009]);earth=np.column_stack((np.cos(np.sqrt(MU)*tt),np.sin(np.sqrt(MU)*tt),np.zeros_like(tt))); target=propagate(r,v,tt); obs=unit(target-earth)
    rows=[{'day':float(t*365.25),'jdTT':epoch+float(t*365.25),'earthAU':e.tolist(),'direction':u.tolist()} for t,e,u in zip(tt,earth,obs)]
    cands,d=gauss(rows);assert cands; errors=[np.linalg.norm(np.array(c['rAU'])-target[1]) for c in cands];assert min(errors)<.005,errors
    report['gaussExactInclined']={'D0':d,'candidatePositionErrorsAU':[float(x) for x in errors]}
    # Coplanar directions are singular; must not invent a solution.
    cop=[{**a,'direction':unit(np.array([a['direction'][0],a['direction'][1],0.])).tolist()} for a in rows];assert not gauss(cop)[0];report['gaussCoplanarRejected']=True
    # Exact data for the real target: diagnostics using teacher solely here.
    if len(sys.argv)>1:
        truth=json.load(open(sys.argv[1]))['rows'];trip=[truth[i] for i in [0,5,10]];cand,d=gauss(trip);assert cand;err=[np.linalg.norm(np.array(c['rAU'])-trip[1]['heliocentricAU']) for c in cand];assert min(err)<.05;report['gaussExactHistoricalGeometry']={'D0':d,'errorsAU':[float(x) for x in err]}
    print(json.dumps(report,indent=2,allow_nan=False))
if __name__=='__main__':main()
