"""Scoped two-body angular orbit determination. No ephemeris or target catalog imports.
AU, Julian years, Gaussian errors in orthogonal tangent coordinates.
"""
import numpy as np
from scipy.optimize import least_squares

ARC = 180 * 3600 / np.pi
# Gaussian gravitational constant (AU**1.5 / day), expressed per Julian year.
MU = (0.01720209895 * 365.25)**2
ROOT = np.sqrt(MU)

def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)

def basis(u):
    # Used for this fixed ecliptic field; avoid singularity near poles.
    a=np.array([0.,0.,1.]) if abs(u[2])<0.9 else np.array([1.,0.,0.])
    e=unit(np.cross(a,u)); return e,np.cross(u,e)

def stumpff(z):
    z=np.asarray(z); c=np.empty_like(z); s=np.empty_like(z)
    m=np.abs(z)<0.05; q=z[m]
    c[m]=.5+q*(-1/24+q*(1/720+q*(-1/40320+q/3628800)))
    s[m]=1/6+q*(-1/120+q*(1/5040+q*(-1/362880+q/39916800)))
    p=z>=0.05; q=np.sqrt(z[p]); c[p]=2*(np.sin(q/2)/q)**2; s[p]=(q-np.sin(q))/q**3
    p=z<=-0.05; q=np.sqrt(-z[p]); c[p]=2*(np.sinh(q/2)/q)**2; s[p]=(np.sinh(q)-q)/q**3
    return c,s

def propagate(r,v,t):
    """Universal Kepler f,g for positive/negative dt; bracket then Newton.
    Finite domain only, invalid/nonconvergent states rejected rather than clipped.
    """
    t=np.atleast_1d(np.asarray(t,dtype=float)); rn=np.linalg.norm(r); rv=np.dot(r,v)/ROOT
    alpha=2/rn-np.dot(v,v)/MU
    if not np.isfinite(alpha) or rn<.05: raise ValueError('invalid state')
    def eq(x):
        c,s=stumpff(alpha*x*x)
        f=rv*x*x*c+(1-alpha*rn)*x**3*s+rn*x-ROOT*t
        df=rv*x*(1-alpha*x*x*s)+(1-alpha*rn)*x*x*c+rn
        return f,df,c,s
    # For long hyperbolic flights avoid overflow in the initial guess.
    guess=ROOT*t/rn
    if alpha<0:
        k=np.sqrt(-alpha); guess=np.sign(t)*np.log1p(k*np.abs(guess))/k
    lo=np.where(t<0,guess,0.); hi=np.where(t>0,guess,0.)
    for _ in range(40):
        fl=eq(lo)[0]; fh=eq(hi)[0]
        if np.all(fl<=0) and np.all(fh>=0): break
        lo=np.where(fl>0,lo*2,lo); hi=np.where(fh<0,hi*2,hi)
    else: raise ValueError('cannot bracket Kepler equation')
    x=np.clip(guess,lo,hi)
    for _ in range(45):
        f,df,c,s=eq(x)
        done=np.abs(f)<=2e-12*(1+np.abs(ROOT*t))
        if np.all(done): break
        lo=np.where((f<0)&~done,x,lo); hi=np.where((f>0)&~done,x,hi)
        nx=x-f/df
        x=np.where(done,x,np.where((nx>lo)&(nx<hi),nx,(lo+hi)/2))
    else: raise ValueError('Kepler solve did not converge')
    f=1-x*x*c/rn; g=t-x**3*s/ROOT
    q=f[:,None]*r+g[:,None]*v
    if not np.all(np.isfinite(q)): raise ValueError('nonfinite propagation')
    return q

def elements(r,v):
    h=np.cross(r,v); rn=np.linalg.norm(r)
    ecc=np.linalg.norm(np.cross(v,h)/MU-r/rn)
    inva=2/rn-(v@v)/MU
    a=1/inva if abs(inva)>1e-10 else None
    return {'aAU':float(a) if a is not None else None,'e':float(ecc), 'qAU':float((h@h)/MU/(1+ecc)), 'periodYears':float(2*np.pi*np.sqrt(a**3/MU)) if a and a>0 else None}

class Problem:
    def __init__(self, rows):
        if len(rows)<3: raise ValueError('at least three observations required')
        self.rows=rows
        self.t=np.array([x['jdTT'] for x in rows]); self.t=(self.t-self.t[0])/365.25
        if np.any(np.diff(self.t)<=0): raise ValueError('dates not strictly increasing')
        self.R=np.array([x['earthAU'] for x in rows]); self.V=np.array(rows[0]['earthAUPerYear'])
        self.u=np.array([x['direction'] for x in rows]); self.sigma=np.array([x['sigmaArcsec'] for x in rows])
        if not np.all(np.isfinite(self.u)) or not np.allclose(np.linalg.norm(self.u,axis=1),1,atol=1e-10) or not np.all(self.sigma>0): raise ValueError('invalid observations')
        self.e,self.n=basis(self.u[0]); self.E=np.array([basis(u)[0] for u in self.u]); self.N=np.cross(self.u,self.E)
        # Estimate angular rate from first few dates only; initialization, not a constraint.
        z=self.u@self.u[0]; xy=np.column_stack((self.u@self.e/z,self.u@self.n/z))
        m=min(4,len(rows)); self.rate=np.polynomial.polynomial.polyfit(self.t[:m],xy[:m],1)[1]
        self.failures=0
    def state(self,x,model):
        rho=np.exp(x[0]); u=unit(self.u[0]+x[2]*self.e+x[3]*self.n); r=self.R[0]+rho*u
        e=unit(self.e-u*(u@self.e)); n=np.cross(u,e)
        if model=='free':
            v=self.V+x[1]*u+x[4]*e+x[5]*n
        else:
            h=r/np.linalg.norm(r); a,b=basis(h)
            if model=='circular':
                v=np.sqrt(MU/np.linalg.norm(r))*(np.cos(x[1])*a+np.sin(x[1])*b)
            elif model=='parabolic':
                v=np.sqrt(2*MU/np.linalg.norm(r))*(np.cos(x[1])*h+np.sin(x[1])*(np.cos(x[4])*a+np.sin(x[4])*b))
            else: raise ValueError(model)
        return r,v
    def seed(self,rho,rd,model):
        r=self.R[0]+rho*self.u[0]; v=self.V+rd*self.u[0]+rho*(self.rate[0]*self.e+self.rate[1]*self.n)
        if model=='free': return np.array([np.log(rho),rd,0,0,rho*self.rate[0],rho*self.rate[1]])
        h=unit(r); a,b=basis(h); theta=np.arctan2(v@b,v@a)
        if model=='circular': return np.array([np.log(rho),theta,0.,0.])
        gamma=np.arctan2(np.hypot(v@a,v@b),v@h)
        return np.array([np.log(rho),gamma,0.,0.,theta])
    def residual(self,x,model):
        try:
            r,v=self.state(x,model); p=unit(propagate(r,v,self.t)-self.R)
            d=np.sum(p*self.u,axis=1)
            a=np.arctan2(np.sum(p*self.E,axis=1),d); b=np.arctan2(np.sum(p*self.N,axis=1),d)
            return (np.column_stack((a,b))*ARC/self.sigma[:,None]).ravel()
        except (ValueError,FloatingPointError):
            self.failures+=1; return np.full(2*len(self.t),1e9)
    def bounds(self,model):
        lo=[np.log(.3),-30.,-.025,-.025]; hi=[np.log(100),30.,.025,.025]
        scale=[1.,2.,.001,.001]
        if model=='free': lo += [-50.,-50.]; hi += [50.,50.]; scale += [2.,2.]
        if model=='parabolic': lo += [-30.]; hi += [30.]; scale += [1.]
        return np.array(lo),np.array(hi),np.array(scale)
    def fit(self,model,seeds=None):
        lo,hi,scale=self.bounds(model)
        if seeds is None:
            seeds=[self.seed(r,d,model) for r in [2,8,16,24,40,75] for d in ([-5,0,5] if model!='circular' else [0])]
        fits=[]
        for x in seeds:
            x=np.clip(x,lo+1e-9,hi-1e-9)
            z=least_squares(self.residual,x,args=(model,),bounds=(lo,hi),x_scale=scale,max_nfev=220,ftol=1e-9,xtol=1e-9,gtol=1e-7)
            if z.success and np.isfinite(z.cost) and z.cost<1e14: fits.append(z)
        if not fits: return None, {'starts':len(seeds),'converged':0,'invalidEvaluations':self.failures}
        best=min(fits,key=lambda z:z.cost)
        return best, {'starts':len(seeds),'converged':len(fits),'invalidEvaluations':self.failures,'costs':sorted(float(2*z.cost) for z in fits)}
    def profile(self,x,logrho,rd):
        lo,hi,scale=self.bounds('free')
        def residual(y):return self.residual(np.r_[logrho,rd,y],'free')
        z=least_squares(residual,x[2:],bounds=(lo[2:],hi[2:]),x_scale=scale[2:],max_nfev=80,ftol=1e-8,xtol=1e-8)
        if not z.success or not np.isfinite(z.cost) or z.cost>1e14: return None
        q=np.r_[logrho,rd,z.x]; return q,float(2*z.cost)

def separation(pred,truth):
    return np.arctan2(np.linalg.norm(np.cross(pred,truth),axis=-1),np.sum(pred*truth,axis=-1))*ARC

def predict(r,v,epoch,rows):
    t=(np.array([x['jdTT'] for x in rows])-epoch)/365.25
    return unit(propagate(r,v,t)-np.array([x['earthAU'] for x in rows]))

def gauss(rows):
    """Classical initial f,g truncated at O(t^2/t^3). All positive real roots.
    Three observations; report preliminary candidates, not a converged orbit.
    """
    R=np.array([x['earthAU'] for x in rows]); U=np.array([x['direction'] for x in rows]); ts=np.array([x['jdTT'] for x in rows]); t1,t3=(ts[[0,2]]-ts[1])/365.25; t=t3-t1
    p=np.array([np.cross(U[1],U[2]),np.cross(U[0],U[2]),np.cross(U[0],U[1])]); D0=U[0]@p[0]; D=R@p.T
    if abs(D0)<1e-16:return [],float(D0)
    A=(-D[0,1]*t3/t+D[1,1]+D[2,1]*t1/t)/D0
    B=(D[0,1]*(t3*t3-t*t)*t3/t+D[2,1]*(t*t-t1*t1)*t1/t)/(6*D0)
    E=R[1]@U[1]; a=-(A*A+2*A*E+R[1]@R[1]); b=-2*MU*B*(A+E); c=-MU*MU*B*B
    # Scale the polynomial before finding its roots.
    scale=max(1.,np.sqrt(abs(a)),abs(b)**.2,abs(c)**.125)
    roots=np.roots([1,0,a/scale**2,0,0,b/scale**5,0,0,c/scale**8])*scale
    out=[]
    for rr in sorted(z.real for z in roots if abs(z.imag)<1e-7 and z.real>0):
        f1=1-MU*t1*t1/(2*rr**3); f3=1-MU*t3*t3/(2*rr**3)
        g1=t1-MU*t1**3/(6*rr**3); g3=t3-MU*t3**3/(6*rr**3); det=f1*g3-f3*g1
        if abs(det)<1e-15:continue
        c1,c3=g3/det,-g1/det
        try: rho=np.linalg.solve(np.column_stack((c1*U[0],-U[1],c3*U[2])),R[1]-c1*R[0]-c3*R[2])
        except np.linalg.LinAlgError: continue
        if np.any(rho<=0):continue
        r=R+rho[:,None]*U; v=(-f3*r[0]+f1*r[2])/det
        out.append({'rootAU':float(rr),'rangesAU':rho.tolist(),'epochJDTT':float(ts[1]),'rAU':r[1].tolist(),'vAUPerYear':v.tolist(),'elements':elements(r[1],v)})
    return out,float(D0)
