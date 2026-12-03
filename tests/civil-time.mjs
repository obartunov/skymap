/* ══════════════════════════════════════════════════════════════════════
   Гражданское время в астрономию не попадает.

   Договор, записанный @yoda одной строкой:

     астрономия НИКОГДА не получает гражданское время — только один
     абсолютный миг;
     часовой пояс — дело ввода и показа;
     ДОЛГОТА превращает гринвичскую ориентацию в местную.

   Стенд проверяет обе половины и сторожит их от возврата:

     1. один и тот же миг под РАЗНЫМИ поясами устройства даёт побитно
        одинаковую астрономию — включая ночь перевода стрелок и пояса с
        нецелым смещением (+8:45, +12:45);
     2. долгота — та ручка, которая ориентацию МЕНЯЕТ: +15° это ровно
        +1 час звёздного времени и на час более ранняя местная полночь;
     3. в исходниках астрономии нет ни пояса, ни местных методов Date.

   Первое доказывает, что пояс не течёт внутрь; второе — что местность
   всё-таки учитывается, и не поясом, а долготой. Без второго стенд
   проходил бы и на карте, которая вообще не знает, где стоит человек. */
import fs from 'fs';
const корень = new URL('../', import.meta.url);
const h = fs.readFileSync(new URL('dist/skymap.html', корень), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

/* Пояс подменяется НАСТОЯЩИЙ, до подъёма карты: подделка вроде «прибавим
   три часа» доказывала бы только саму себя. */
function поднять(пояс){
  process.env.TZ = пояс;
  const L = {};
  class FakeCtx {
    constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
    get fillStyle(){return this._f} set fillStyle(v){this._f=v}
    get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
    get font(){return this._font} set font(v){this._font=v}
    measureText(t){ return {width:String(t).length*7}; }
    createRadialGradient(){ return {addColorStop(){}}; }
  }
  FakeCtx.prototype.strokeText = function(){};
  for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse",
                   "rect","fill","stroke","fillRect","fillText","clip","translate","rotate",
                   "drawImage","clearRect","setLineDash","roundRect","setTransform","scale"])
    FakeCtx.prototype[m] = function(){};
  const main = new FakeCtx();
  const mkEl = (id) => ({ id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
    textContent:'', innerHTML:'', children:[], hidden:false,
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    clientWidth:1000, clientHeight:700, width:0, height:0, disabled:false,
    addEventListener(ev,f){(L[id]||={})[ev]=f;}, removeEventListener(){},
    setAttribute(){}, removeAttribute(){}, getAttribute(){return null},
    getContext:()=>new FakeCtx(), setPointerCapture(){}, blur(){}, focus(){},
    closest(){return null}, appendChild(){}, querySelectorAll(){return[]},
    getBoundingClientRect(){return {left:0,top:0,width:0,height:0,right:0,bottom:0}} });
  const els = {}; const cvs = mkEl('sky'); cvs.getContext = () => main;
  global.document = { getElementById: id => id==='sky' ? cvs : (els[id] ||= mkEl(id)),
    createElement: () => mkEl('x'), body: mkEl('b'), addEventListener(){},
    querySelectorAll: () => [], createRange: () => ({selectNodeContents(){}, getClientRects:()=>[{}]}) };
  global.window = { devicePixelRatio:2, DeviceOrientationEvent:null };
  Object.defineProperty(global, "navigator", { value:{geolocation:null}, configurable:true });
  Object.defineProperty(global, "isSecureContext", { value:true, configurable:true });
  global.location = { hash: "", search: "", href: "http://x/" };
  global.addEventListener = () => {}; global.removeEventListener = () => {};
  global.matchMedia = () => ({ matches:false, addEventListener(){} });
  global.atob = s => Buffer.from(s,'base64').toString('binary');
  global.setTimeout = () => 0; global.clearTimeout = () => {};
  global.setInterval = () => 0; global.clearInterval = () => {};
  global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
  let src = (blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'')
            .replace('window.SKYDATA','globalThis.SKYDATA')
            .replace('window.BSCDATA','globalThis.BSCDATA');
  src += `\nglobalThis.__p={state,cam,deriveSkyContext,horizontalIn,sunSeen,sunPos,julianDay,lst,
                  путиОписания,solarLon,computeObserverFrame,moonSeen};`;
  new Function(src)();
  return globalThis.__p;
}

/* Один и тот же абсолютный миг и один и тот же наблюдатель. Ночь
   перевода стрелок взята нарочно: у гражданского календаря в этот день
   23 или 25 часов, и если пояс где-то течёт внутрь — разойдётся именно
   здесь. */
const МИГ = Date.UTC(2026, 7, 11, 1, 57);
const ПЕРЕВОД = Date.UTC(2026, 9, 25, 0, 30);       // ночь перевода в Европе
const МЕСТО = { latitudeDeg: 55.75, longitudeEastDeg: 37.6 };

/* Снимок астрономии берётся ТЕМ ЖЕ путём, каким её берёт карта: описание
   явления → материализация → траектория. Прежде здесь звалась deriveSolarDay
   — отдельная машина суточной выборки, которой в production не пользуется
   никто: инвариант сторожился на двери, через которую карта уже не ходит.

   sun.day считает суточный путь Солнца от восхода до захода и потому даёт
   ровно то же, что давала прежняя машина: границы дня, местную полночь и
   вершину дуги — только на живом пути. */
function суткиЯвлением(P, наблюдатель, d){
  const пути = P.путиОписания("sun.day", { observer: наблюдатель, instant: d });
  const в = пути[0].trace.samples;
  const видимые = в.filter(с => с.status === "visible");
  const вершина = видимые.reduce((a, b) => b.position.altitude > a.position.altitude ? b : a,
                                 видимые[0] || в[0]);
  return {
    начало: в[0].parameter,                                   // местная полночь
    восход: видимые.length ? видимые[0].parameter : null,
    заход:  видимые.length ? видимые[видимые.length-1].parameter : null,
    вершина: вершина.parameter, высшая: вершина.position.altitude,
    выборок: в.length, видимых: видимые.length,
  };
}
function снимок(P, мс, место = МЕСТО){
  const наблюдатель = { ...P.state.observer, ...место };
  const d = new Date(мс);
  const ctx = P.deriveSkyContext(d, наблюдатель);
  const с = P.sunSeen(P.julianDay(d), наблюдатель);
  const г = P.horizontalIn(ctx, с.ra, с.dec, true);
  const сутки = суткиЯвлением(P, наблюдатель, d);
  return {
    lst: P.lst(d, -наблюдатель.longitudeEastDeg),
    alt: г.alt, az: г.az, ra: с.ra, dec: с.dec,
    долгота: P.solarLon(d),
    ...сутки,
  };
}

/* ── 1. Пояс устройства на астрономию не влияет ──────────────────────── */
const ПОЯСА = ["UTC", "Europe/Moscow", "America/Los_Angeles",
               "Australia/Eucla",        // +8:45 — нецелое смещение
               "Pacific/Chatham",        // +12:45 и свой перевод стрелок
               "Asia/Kathmandu"];        // +5:45
{
  const образец = снимок(поднять("UTC"), МИГ);
  const образецП = снимок(поднять("UTC"), ПЕРЕВОД);
  for (const пояс of ПОЯСА.slice(1)){
    const P = поднять(пояс);
    for (const [что, мс, эт] of [["обычный миг", МИГ, образец], ["ночь перевода", ПЕРЕВОД, образецП]]){
      const с = снимок(P, мс);
      for (const ключ of Object.keys(эт))
        must(с[ключ] === эт[ключ],
             `${пояс}, ${что}: ${ключ} = ${с[ключ]} вместо ${эт[ключ]}`);
    }
  }
  console.log(`  пояс устройства ничего не меняет: ${ПОЯСА.length} поясов, включая +8:45, +12:45 и ночь перевода`);
}

/* ── 2. Долгота — та ручка, которая ориентацию меняет ────────────────── */
{
  const P = поднять("UTC");
  const a = снимок(P, МИГ, { latitudeDeg: 55.75, longitudeEastDeg: 0 });
  const b = снимок(P, МИГ, { latitudeDeg: 55.75, longitudeEastDeg: 15 });
  const δ = ((b.lst - a.lst) % 24 + 24) % 24;
  must(Math.abs(δ - 1) < 1e-9, `+15° долготы дали ${δ.toFixed(6)} ч звёздного времени вместо часа`);
  /* И местные сутки у восточного наблюдателя начинаются раньше примерно на
     час: они считаются от долготы, а не от гражданского пояса. Именно
     ПРИМЕРНО: явление ведёт день от восхода, а за этот час Солнце сместилось
     по эклиптике, и восход сдвигается не ровно на 3600 с. Требовать здесь
     точного часа значило бы требовать неверной физики; требовать «примерно» с
     широким допуском — не поймать подмену долготы поясом (она дала бы либо
     ноль, либо целые часы пояса). Поэтому: около часа с точностью до минуты,
     и не ровно час. */
  const δп = (a.начало - b.начало)/3600000;
  must(Math.abs(δп - 1) < 1/60, `сутки сдвинулись на ${δп.toFixed(4)} ч вместо часа`);
  must(δп !== 1, "сдвиг вышел ровно часовым — похоже на пояс, а не на долготу");
  /* Экватор в равноденствие — независимая опора: Солнце всходит на
     востоке, и это не зависит ни от какого пояса. */
  const равноденствие = снимок(P, Date.UTC(2026, 2, 20, 12, 0),
                               { latitudeDeg: 0, longitudeEastDeg: 0 });
  must(Math.abs(равноденствие.вершина - Date.UTC(2026, 2, 20, 12, 8, 30)) < 20*60000,
       `вершина дуги на нулевом меридиане ${new Date(равноденствие.вершина).toISOString()}`);
  console.log(`  долгота меняет ориентацию: +15° = +1 ч звёздного времени и полночь на час раньше`);
}

/* ── 3. В исходниках астрономии пояса нет вовсе ──────────────────────── */
{
  /* Поведение доказывает сегодняшний день, сторож — завтрашний: одна
     строка `new Date(y, mo, dd)` или `.getHours()` в этих файлах вернёт
     гражданское время внутрь незаметно для любой числовой проверки. */
  const АСТРОНОМИЯ = ["lib/astro.js", "lib/sunmoon.js", "lib/planets.js", "lib/precess.js",
                      "lib/geom.js", "lib/civil_time.js", "lib/trail.js", "lib/sample.js", "app/find.js", "app/phenomena.js",
                      "app/search.js", "app/showers.js"];
  const ПОЯС = /displayOffsetMin|getTimezoneOffset|показания\s*\(|началоДатыПоказа|фиксированныйСдвиг|сДатой|сВременем|toLocale|Intl\.DateTimeFormat|process\.env\.TZ/;
  const МЕСТНЫЕ = /\.get(FullYear|Month|Date|Day|Hours|Minutes|Seconds|Milliseconds)\s*\(/;
  for (const файл of АСТРОНОМИЯ){
    const текст = fs.readFileSync(new URL(файл, корень), 'utf8');
    const п = ПОЯС.exec(текст), м = МЕСТНЫЕ.exec(текст);
    must(!п, `${файл}: пояс попал в астрономию — «${п && п[0]}»`);
    must(!м, `${файл}: местное время Date — «${м && м[0]}», нужен UTC-вариант`);
  }
  /* И обратное: файл показаний обязан этим заниматься — иначе сторож
     сторожит пустоту, потому что таких вызовов в дереве нет вовсе. */
  const показ = fs.readFileSync(new URL('app/time.js', корень), 'utf8');
  must(ПОЯС.test(показ) || МЕСТНЫЕ.test(показ),
       "в слое показаний нет ни пояса, ни местного времени — сторож проверяет пустоту");
  console.log(`  сторож: ${АСТРОНОМИЯ.length} файлов астрономии без пояса и местных методов Date`);
}

console.log(`\nгражданское время: ${fails ? "ПРОВАЛОВ " + fails : "в астрономию не попадает"}`);
process.exit(fails ? 1 : 0);
