/* Appended to a temporary standalone science build for research only.
 * Do not change the production historical date guard. Match the teacher's
 * numerical JDs (UT-like in SkyMap, TT in teacher); clock conversion omitted.
 */
import {readFileSync} from 'node:fs';
const inRows=JSON.parse(readFileSync(process.argv[2],'utf8')).rows;
const o2=createEarthObserver({body:'earth',latitudeDeg:0,longitudeEastDeg:0});
function eqToJ2000Ecliptic(v,jd){
  const m=precMatrix(jd),x=m[0]*v[0]+m[3]*v[1]+m[6]*v[2],y=m[1]*v[0]+m[4]*v[1]+m[7]*v[2],z=m[2]*v[0]+m[5]*v[1]+m[8]*v[2];
  const ob=23.439291111*D2R;
  return [x,y*Math.cos(ob)+z*Math.sin(ob),-y*Math.sin(ob)+z*Math.cos(ob)];
}
function earthFixed(jd){
  const d=jd-2451543.5,E=earthHelio(d),ob=(23.4393-3.563e-7*d)*D2R;
  return eqToJ2000Ecliptic([E.x,E.y*Math.cos(ob),E.y*Math.sin(ob)],jd);
}
const rows2=inRows.map(({day,jdTT})=>{
  const d=jdTT-2451543.5,p=planetPos(PLANETS[PLANET_IDS.indexOf('uranus')],d,o2),a=p.ra*15*D2R,de=p.dec*D2R,c=Math.cos(de);
  const h=.01,R=earthFixed(jdTT),before=earthFixed(jdTT-h),after=earthFixed(jdTT+h);
  return {day,jdTT,earthAU:R,earthAUPerYear:after.map((x,i)=>(x-before[i])*365.25/(2*h)),direction:eqToJ2000Ecliptic([c*Math.cos(a),c*Math.sin(a),Math.sin(de)],jdTT)};
});
console.log(JSON.stringify({model:scienceModel,scope:'SkyMap fixed research fixture, numeric JD matched to Moshier TT (not a time-scale conversion)',rows:rows2},null,2));
