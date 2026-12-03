/* Scoped research prototype. Appended to the existing science module by the
 * offline builder; NOT an expansion of runScience's historical date guard. */
const uranusSchema = 'skycraft.uranus-discovery/1';
const uranusExperiment = URANUS_EXPERIMENT_HASH;
const uranusSite = Object.freeze({body:'earth',latitudeDeg:51.38,longitudeEastDeg:-2.36});
const uranusDates = Object.freeze(['1781-03-13','1781-03-17','1781-03-24','1781-03-29','1781-03-30','1781-04-01','1781-04-02','1781-04-06','1781-04-16'].map(s=>s+'T22:40:00.000Z'));
const uranusField = Object.freeze({raHours:5.6,decDeg:23.5,radiusDeg:3.5,limitingMag:6.5});
function uranusRequest(){return {schema:uranusSchema,model:scienceModel,experiment:uranusExperiment,observer:{...uranusSite},instants:[...uranusDates],field:{...uranusField}};}
function uranusVec(ra,dec){const a=ra*15*D2R,d=dec*D2R,c=Math.cos(d);return [c*Math.cos(a),c*Math.sin(a),Math.sin(d)];}
function uranusDot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function uranusMV(m,v){return [m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]];}
function uranusMTV(m,v){return [m[0]*v[0]+m[3]*v[1]+m[6]*v[2],m[1]*v[0]+m[4]*v[1]+m[7]*v[2],m[2]*v[0]+m[5]*v[1]+m[8]*v[2]];}
function uranusAngle(a,b){return Math.atan2(Math.hypot(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]),uranusDot(a,b))/D2R*60;}
function runUranusExperiment(json){
  if(typeof json!=='string') throw new TypeError('expected JSON text');
  const r=JSON.parse(json),expected=uranusRequest();
  // Fixed, narrow scope: no silently broadened ephemeris validity. Order of
  // object keys is immaterial, but all values and fields must be identical.
  const same=(a,b)=>a===b||!!(a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>Object.hasOwn(a,k)&&same(a[k],b[k])));
  if(!same(r,expected)) throw new RangeError('request does not match scoped Uranus experiment/model');
  const refJD=julianDay(new Date(r.instants[0])),refP=precMatrix(refJD),f=r.field,o=createEarthObserver(r.observer);
  const a=f.raHours*15*D2R,d=f.decDeg*D2R;
  const centre=uranusVec(f.raHours,f.decDeg),east=[-Math.sin(a),Math.cos(a),0],north=[-Math.sin(d)*Math.cos(a),-Math.sin(d)*Math.sin(a),Math.cos(d)];
  function project(v){const c=uranusDot(v,centre);return {xArcmin:Math.atan2(uranusDot(v,east),c)/D2R*60,yArcmin:Math.atan2(uranusDot(v,north),c)/D2R*60};}
  // Select all bright catalogue entries within the first-epoch circle;
  // keep membership constant so a changing display filter cannot fake motion.
  const stars=[];for(let i=0;i<STARS.n;i++){
    const p=stellarJ2000At(i,refJD),v=uranusMV(refP,uranusVec(p.ra,p.dec));
    if(STARS.mag[i]<=f.limitingMag&&uranusAngle(v,centre)<=f.radiusDeg*60)stars.push({i,hr:BSC.hr[i],mag:STARS.mag[i],v});
  }
  const first=planetPos(PLANETS[PLANET_IDS.indexOf('uranus')],refJD-2451543.5,o),firstV=uranusVec(first.ra,first.dec);
  const objects=[...stars.map(s=>({kind:'star',...s})),{kind:'planet',mag:first.mag,v:firstV}];
  objects.sort((a,b)=>project(a.v).xArcmin-project(b.v).xArcmin); // neutral IDs, no object type in student points
  objects.forEach((s,i)=>s.id='O'+String(i+1).padStart(2,'0'));
  const target=objects.find(s=>s.kind==='planet');
  const frames=r.instants.map(instant=>{
    const date=new Date(instant),jd=julianDay(date),p=planetPos(PLANETS[PLANET_IDS.indexOf('uranus')],jd-2451543.5,o),pV=uranusMV(refP,uranusMTV(precMatrix(jd),uranusVec(p.ra,p.dec)));
    const obs=computeObserverFrame(o,date),h=horizontalIn(obs,p.ra,p.dec,true);
    const points=objects.map(s=>{let v=pV;if(s.kind==='star'){const q=stellarJ2000At(s.i,jd);v=uranusMV(refP,uranusVec(q.ra,q.dec));}return {id:s.id,...project(v),magnitude:s.kind==='star'?s.mag:p.mag,displacementArcmin:uranusAngle(v,s.v)};});
    return {instant,jdUtcLike:jd,points,targetTruth:{raHours:p.ra,decDeg:p.dec,altDeg:h.alt,azDeg:h.az,distanceAU:p.dist,meanDiameterArcsec:2*Math.asin(PLANET_RADIUS_KM[5]/(p.dist*AU_KM))/D2R*3600}};
  });
  return {schema:uranusSchema,model:scienceModel,experiment:uranusExperiment,request:r,provenance:JSON.parse(SCIENCE_PROVENANCE),frame:'fixed mean equator/equinox of first sample; angular tangent coordinates east/north, arcminutes',scope:'educational wide field, not a reconstruction of eyepiece or historical measured positions; this fixed recipe is a separate exploratory evaluation outside v1 solar-system input limits, not an extension of those limits',objects:objects.map(s=>({id:s.id,source:s.kind==='star'?'hr:'+s.hr:'planet:uranus'})),targetId:target.id,frames};
}
export {uranusRequest,runUranusExperiment};
