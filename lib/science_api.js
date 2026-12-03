/* SkyCraft science protocol v1. This file is packaged in a separate ES module
 * with the same calculation sources and catalogs as the HTML, not the UI.
 * The build supplies SCIENCE_MODEL and SCIENCE_PROVENANCE as lexical values.
 * JSON text is the boundary: no callbacks, Dates, UI state or live aliases. */
const scienceSchema = 'skymap.science/1';
const scienceModel = SCIENCE_MODEL;

function scienceFields(o, fields, label){
  if (!o || typeof o !== 'object' || Array.isArray(o) ||
      Object.keys(o).length !== fields.length || !fields.every(k=>Object.hasOwn(o,k)))
    throw new TypeError(`invalid ${label} fields`);
}
function scienceNumber(x, lo, hi, label){
  if (typeof x !== 'number' || !Number.isFinite(x) || x<lo || x>hi)
    throw new RangeError(`invalid ${label}`);
  return x===0 ? 0 : x;
}
function scienceInstant(s){
  if (typeof s !== 'string') throw new TypeError('instant must be canonical ISO UTC');
  const d=new Date(s);
  if (!Number.isFinite(+d) || d.toISOString()!==s || d.getUTCFullYear() < -10000 || d.getUTCFullYear() > 10000)
    throw new RangeError('invalid instant (canonical ISO with milliseconds, years -10000..10000)');
  return d;
}
function scienceModern(d){
  if (d.getUTCFullYear()<1800 || d.getUTCFullYear()>2200)
    throw new RangeError('solar-system or lunar-observer computation limited to years 1800..2200 in v1');
}
function scienceTarget(id, observer){
  if (typeof id !== 'string') throw new TypeError('target must be a stable ID');
  if (/^hr:[1-9][0-9]{0,3}$/.test(id)){
    stellarIndexByHR(Number(id.slice(3))); // validate before any evaluation/search
    return {kind:'star',name:id};
  }
  if (id==='body:sun' || (id==='body:moon' && observer.body==='earth'))
    return {kind:'body',name:id.slice(5)};
  if (id.startsWith('planet:') && PLANET_IDS.includes(id.slice(7)))
    return {kind:'planet',name:id.slice(7)};
  throw new RangeError(`unsupported target ${id}`);
}
function scienceResolver(name,date){
  return stellarOfDateAt(stellarIndexByHR(Number(name.slice(3))),julianDay(date));
}
const scienceUnits = Object.freeze({altitude:'deg','hour-angle':'h','angular-separation':'deg','solar-longitude':'deg'});
function scienceValue(v,observer){
  if (!v || typeof v !== 'object' || typeof v.op !== 'string' || !Object.hasOwn(scienceUnits,v.op)) throw new RangeError('unsupported value operation');
  if (v.op==='solar-longitude'){
    scienceFields(v,['op'],'value');
    if (observer.body!=='earth') throw new RangeError('solar longitude is Earth-only in v1');
    return {spec:{op:v.op},modern:true};
  }
  if (v.op==='angular-separation'){
    scienceFields(v,['op','a','b'],'value');
    const a=scienceTarget(v.a,observer),b=scienceTarget(v.b,observer);
    return {spec:{op:v.op,a,b},modern:a.kind!=='star'||b.kind!=='star'};
  }
  scienceFields(v,['op','target'],'value');
  const target=scienceTarget(v.target,observer);
  return {spec:{op:v.op,target},modern:target.kind!=='star'};
}
function scienceFinite(x){
  if (!Number.isFinite(x)) throw new RangeError('model returned non-finite result');
  return x===0 ? 0 : x;
}
function runScience(json){
  if (typeof json!=='string') throw new TypeError('runScience expects JSON text');
  const r=JSON.parse(json);
  scienceFields(r,['schema','model','observer','instant','query'],'request');
  if (r.schema!==scienceSchema || r.model!==scienceModel) throw new RangeError('schema or model fingerprint mismatch');
  scienceFields(r.observer,['body','latitudeDeg','longitudeEastDeg'],'observer');
  const site={body:r.observer.body,
    latitudeDeg:scienceNumber(r.observer.latitudeDeg,-90,90,'latitude'),
    longitudeEastDeg:scienceNumber(r.observer.longitudeEastDeg,-180,180,'longitude')};
  if (!['earth','moon'].includes(site.body)) throw new RangeError('unsupported observer body');
  const observer=site.body==='earth'?createEarthObserver(site):createMoonObserver(site);
  const d=scienceInstant(r.instant),t=+d, jd=julianDay(d);
  if (site.body==='moon') scienceModern(d);
  const ctx=createFindContext(observer,scienceResolver),q=r.query;
  if (!q || typeof q!=='object') throw new TypeError('invalid query');
  let result;
  if (q.op==='observe'){
    scienceFields(q,['op','target'],'query');
    const target=scienceTarget(q.target,observer);
    if (target.kind!=='star') scienceModern(d);
    const eq=локальныеКоординаты(target,t,ctx),h=horizontalIn(computeObserverFrame(observer,d),eq.ra,eq.dec,true);
    result={target:q.target,jdUtcLike:jd,equatorialOfDate:{raHours:scienceFinite(eq.ra),decDeg:scienceFinite(eq.dec)},
      horizontalGeometric:{altDeg:scienceFinite(h.alt),azNorthDeg:scienceFinite(h.az)}};
    if (target.kind==='star'){
      const p=stellarJ2000At(stellarIndexByHR(Number(q.target.slice(3))),jd);
      result.stellarJ2000={raHours:scienceFinite(p.ra),decDeg:scienceFinite(p.dec)};
    }
  } else if (q.op==='value' || q.op==='crossing'){
    scienceFields(q,q.op==='value'?['op','value']:['op','value','threshold','direction','search'],'query');
    const {spec,modern}=scienceValue(q.value,observer);
    if (modern) scienceModern(d);
    if (q.op==='value') result={value:scienceFinite(evalValueIn(spec,t,ctx)),unit:scienceUnits[spec.op]};
    else {
      scienceFields(q.search,['maxDays','stepSec','direction'],'search');
      const maxDays=scienceNumber(q.search.maxDays,1/86400,400,'maxDays');
      const stepSec=scienceNumber(q.search.stepSec,1,86400,'stepSec');
      if (stepSec>maxDays*86400 || Math.ceil(maxDays*86400/stepSec)>150000) throw new RangeError('search step/window budget exceeded');
      if (!['past','future'].includes(q.search.direction) || !['increasing','decreasing'].includes(q.direction)) throw new RangeError('invalid crossing direction');
      const range=spec.op==='hour-angle'?[-12,12]:spec.op==='altitude'?[-90,90]:spec.op==='solar-longitude'?[0,360]:[0,180];
      const threshold=scienceNumber(q.threshold,...range,'threshold');
      const end=new Date(t+(q.search.direction==='past'?-1:1)*maxDays*86400000);
      scienceInstant(end.toISOString());
      if (modern || site.body==='moon') scienceModern(end);
      const event=findEventIn({op:'crossing',value:spec,target:threshold,direction:q.direction,
        search:{maxDays,stepSec,direction:q.search.direction}},t,ctx);
      result=event===null?{status:'not-found-in-sampled-window',instant:null}:{status:'found',instant:event.toISOString(),value:scienceFinite(evalValueIn(spec,+event,ctx)),unit:scienceUnits[spec.op]};
    }
  } else throw new RangeError('unsupported query operation');
  // Fresh values only. Keep the original JSON data, not a mutable internal object.
  return {schema:scienceSchema,model:scienceModel,request:r,
    provenance:JSON.parse(SCIENCE_PROVENANCE),result};
}

export { scienceSchema, scienceModel, runScience };
