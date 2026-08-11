/* ══════════════════════════════════════════════════════════════════════
   Одно небо, два языка — и жёсткий колпак

   I18N-0a: языковой носитель и один срез — прибор времени. Проверяется
   не «есть ли перевод», а три вещи, которые ломаются молча:

     1. язык РЕАЛЬНО применяется (иначе проверка отката вакуозна: карта,
        которая всегда по-русски, «успешно откатывается» на русский);
     2. грамматика ввода не язык интерфейса — «1y 2mo» понимается при
        русском интерфейсе, «3 дня» при английском;
     3. астрономия языка не знает вовсе — сторож той же формы, что у
        гражданского времени.

   Про сцену: язык — поле ВОССТАНОВИМОЕ. Негодное значение не отвергает
   наблюдение (небо у ru и en одно), но и не подменяется молча. */
import fs from 'fs';
const корень = new URL('../', import.meta.url);
const h = fs.readFileSync(new URL('dist/skymap.html', корень), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

function поднять(hash){
  const L = {}, els = {};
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
                   "drawImage","clearRect","setLineDash","roundRect"])
    FakeCtx.prototype[m] = function(){};
  const main = new FakeCtx();
  const mkEl = (id) => ({ id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
    textContent:'', innerHTML:'', placeholder:'', title:'', children:[], hidden:false,
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    clientWidth:1000, clientHeight:700, width:0, height:0, disabled:false,
    addEventListener(ev,f){(L[id]||={})[ev]=f;}, removeEventListener(){},
    setAttribute(n,v){ this["attr:"+n] = v; }, removeAttribute(){},
    getAttribute(n){ return this["attr:"+n] ?? null; },
    getContext:()=>new FakeCtx(), setPointerCapture(){}, blur(){}, focus(){},
    closest(){return null}, appendChild(){}, querySelectorAll(){return[]},
    getBoundingClientRect(){return {left:0,top:0,width:0,height:0,right:0,bottom:0}} });
  const cvs = mkEl('sky'); cvs.getContext = () => main;
  global.document = { getElementById: id => id==='sky' ? cvs : (els[id] ||= mkEl(id)),
    createElement: () => mkEl('x'), body: mkEl('b'), addEventListener(){},
    querySelectorAll: () => [], createRange: () => ({selectNodeContents(){}, getClientRects:()=>[{}]}) };
  global.window = { devicePixelRatio:2, DeviceOrientationEvent:null };
  Object.defineProperty(global, "navigator", { value:{geolocation:null}, configurable:true });
  Object.defineProperty(global, "isSecureContext", { value:true, configurable:true });
  global.location = { hash: hash || "", search:"", protocol:"https:",
                      href: "https://astronet.ru/db/map/skymap.html" + (hash || "") };
  global.addEventListener = () => {}; global.removeEventListener = () => {};
  global.matchMedia = () => ({ matches:false, addEventListener(){} });
  global.atob = s => Buffer.from(s,'base64').toString('binary');
  global.setTimeout = () => 0; global.clearTimeout = () => {};
  global.setInterval = () => 0; global.clearInterval = () => {};
  global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
  let src = (blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'')
            .replace('window.SKYDATA','globalThis.SKYDATA')
            .replace('window.BSCDATA','globalThis.BSCDATA');
  src += `\nglobalThis.__p={state,cam,tr,setLang,ЯЗЫКИ,formatDuration,ШАГИ,navSpanLabel,
                  setTimeScale,setTimeStep,разобратьШаг,decodeScene,currentScene,
                  currentSceneUrl,encodeScene,warningsText,syncNav};`;
  new Function(src)();
  return { P: globalThis.__p, els, L };
}

/* ── 1. Язык реально применяется, а не только записывается ──────────── */
{
  const { P, els } = поднять();
  must(P.state.ui.lang === "ru", `язык при открытии «${P.state.ui.lang}»`);
  P.setTimeScale(P.ШАГИ.find(п => п.id === "1d"));
  must(els["navSpanNow"].textContent === "сутки", `по-русски «${els["navSpanNow"].textContent}»`);
  must(els["navCustom"].textContent === "Свой…", `кнопка «${els["navCustom"].textContent}»`);

  P.setLang("en");
  must(P.state.ui.lang === "en", "язык не сменился");
  /* Подписи уже стоявших органов обязаны перерисоваться: иначе язык
     менялся бы только у того, чего человек ещё не видел. */
  must(els["navSpanNow"].textContent === "24 hours",
       `по-английски «${els["navSpanNow"].textContent}» — «сутки» это 24 hours, apparent solar day мы не вводим`);
  must(els["navCustom"].textContent === "Custom…", `кнопка «${els["navCustom"].textContent}»`);
  must(els["navFreeOk"].textContent === "Done", `«Готово» осталось «${els["navFreeOk"].textContent}»`);
  must(/back|forward/i.test(els["navPrev"].getAttribute("aria-label") || ""),
       `подпись стрелки «${els["navPrev"].getAttribute("aria-label")}»`);
  /* Собираемая строка тоже: словарём «1 г 2 мес» не решается. */
  P.setTimeStep({ years: 1, months: 2, hours: 3 });
  must(P.formatDuration(P.state.time.step) === "1 y 2 mo 3 h",
       `длительность по-английски «${P.formatDuration(P.state.time.step)}»`);
  P.setLang("ru");
  must(P.formatDuration(P.state.time.step) === "1 г 2 мес 3 ч",
       `длительность по-русски «${P.formatDuration(P.state.time.step)}»`);
  must(P.setLang("fr") === null && P.state.ui.lang === "ru", "чужой язык поставился");
  console.log(`  язык применяется: сутки → 24 hours, Свой… → Custom…, 1 г 2 мес → 1 y 2 mo`);
}

/* ── 2. Грамматика ввода — не язык интерфейса ───────────────────────── */
{
  const { P } = поднять();
  const пары = [["1y 2mo 3d", { years:1, months:2, days:3 }],
                ["3 дня 12 часов", { days:3, hours:12 }],
                ["1ч30м", { hours:1, minutes:30 }]];
  for (const язык of ["ru", "en"]){
    P.setLang(язык);
    for (const [строка, ждём] of пары){
      const ш = P.разобратьШаг(строка);
      must(ш, `при языке ${язык} «${строка}» не разобрано`);
      for (const [k, v] of Object.entries(ждём))
        must(ш && ш[k] === v, `при языке ${язык} «${строка}»: ${k} = ${ш && ш[k]}, ждали ${v}`);
    }
  }
  P.setLang("ru");
  console.log(`  грамматика ввода одна на оба языка: «1y 2mo 3d» и «3 дня 12 часов» понимаются всегда`);
}

/* ── 3. Язык в сцене: восстановимое поле ────────────────────────────── */
{
  const годная = "scene=v1;t=1786413420000;o=55.75,37.6,earth;v=h,25,75,1,150;p=catalog,0,stars";
  /* годная сцена с lang=en — принята, и английский ДЕЙСТВИТЕЛЬНО стоит */
  {
    const { P, els } = поднять(`#${годная};lang=en`);
    must(P.state.ui.lang === "en", `по ссылке язык «${P.state.ui.lang}»`);
    must(els["navCustom"].textContent === "Custom…",
         `по ссылке подписи остались русскими: «${els["navCustom"].textContent}»`);
  }
  /* годная астрономия и чужой язык — сцена принята, язык прежний,
     предупреждение видно. Отдельного списка умолчаний у языка нет:
     карта просто остаётся при своём, и это и есть ru. */
  {
    const { P, els } = поднять(`#${годная};lang=fr`);
    must(P.cam.date.getTime() === 1786413420000, "чужой язык сдвинул небо");
    must(P.state.ui.lang === "ru", `после lang=fr язык «${P.state.ui.lang}»`);
    must(/язык/i.test(els["note"].textContent),
         `о подмене языка не сказано: «${els["note"].textContent}»`);
  }
  /* три негодных восстановимых поля — предупреждения порядком СХЕМЫ,
     а не порядком строки: в ссылке они переставлены нарочно */
  {
    const { P } = поднять();
    const итог = P.decodeScene(`scene=v1;lang=fr;z=завтра;t=1786413420000;`
                             + `o=55.75,37.6,earth;v=h,25,75,1,150;p=фонарь,0,stars`);
    must(!итог.error, `три восстановимых поля отвергли сцену: ${итог.error}`);
    must(итог.warnings.map(w => w.field).join(",") === "p,z,lang",
         `порядок предупреждений ${итог.warnings.map(w => w.field).join(",")}`);
  }
  /* ссылка второго поколения: язык в ней тот, что применился, и она
     молчит */
  {
    const { P } = поднять(`#${годная};lang=fr`);
    const вторая = P.currentSceneUrl();
    must(/;lang=ru(;|$)/.test(вторая), `во второй ссылке язык: ${вторая}`);
    must(!/fr/.test(вторая), `подмена уехала во вторую ссылку: ${вторая}`);
    const C = поднять(вторая.slice(вторая.indexOf("#")));
    must(C.P.decodeScene(вторая).warnings.length === 0,
         "ссылка второго поколения снова предупреждает");
    must(!/не понято/i.test(C.els["note"].textContent),
         `второе поколение предупредило: «${C.els["note"].textContent}»`);
  }
  console.log(`  сцена: lang=en применяется, lang=fr откатывается с предупреждением, `
            + `порядок p,z,lang из схемы, вторая ссылка чистая`);
}

/* ── 4. Границы: астрономия языка не знает ──────────────────────────── */
{
  /* Сторож той же формы, что и у гражданского времени: поведение
     доказывает сегодняшний день, сторож — завтрашний. Одна ветка
     `if (lang === "ru")` в астрономии не изменит ни одного числа сегодня
     и разведёт две карты завтра. */
  const АСТРОНОМИЯ = ["lib/astro.js", "lib/sunmoon.js", "lib/planets.js", "lib/precess.js",
                      "lib/geom.js", "lib/sample.js", "app/find.js", "app/phenomena.js",
                      "app/search.js", "app/showers.js"];
  const ЯЗЫК = /\btr\s*\(|state\.ui\.lang|\blang\b|toLocale|Intl\.DateTimeFormat/;
  for (const файл of АСТРОНОМИЯ){
    const текст = fs.readFileSync(new URL(файл, корень), 'utf8');
    const м = ЯЗЫК.exec(текст);
    must(!м, `${файл}: язык попал в астрономию — «${м && м[0]}»`);
  }
  /* И обратное: в app/ язык ЕСТЬ, иначе сторож сторожит пустоту. */
  const прибор = fs.readFileSync(new URL('app/timenav.js', корень), 'utf8');
  must(/\btr\s*\(/.test(прибор), "в приборе времени нет tr() — сторож проверяет пустоту");
  /* Подписи в модели шага не зашиты: у промежутка есть id, а слова живут
     парой. Иначе перевод потребовал бы второй таблицы промежутков. */
  const { P } = поднять();
  for (const п of P.ШАГИ){
    must(typeof п.id === "string" && !/[А-Яа-я]/.test(п.id), `у промежутка подпись вместо id: ${п.id}`);
    must(п.подпись && п.подпись.ru && п.подпись.en, `у «${п.id}» нет пары ru/en`);
  }
  must(!/apparent solar/i.test(h), "в сборке появился apparent solar day — такой единицы в модели нет");
  console.log(`  границы: ${АСТРОНОМИЯ.length} файлов астрономии без языка; ` +
              `${P.ШАГИ.length} промежутков названы id, подписи парой`);
}

console.log(`\nдва языка: ${fails ? "ПРОВАЛОВ " + fails : "одно небо"}`);
process.exit(fails ? 1 : 0);
