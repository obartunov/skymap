/* ── Аналемма: годовой навигатор обычной карты ────────────────────────
 *
 * Здесь сторожится ВЛАДЕНИЕ, а не астрономия: восьмёрка, её проекция,
 * обратный выбор по отрезкам и непрерывность на перекрестье проверены
 * в tests/moon-analemma.mjs и не переписывались.
 *
 * ЧЕГО ЗДЕСЬ НЕТ НАРОЧНО: проверок РАСПОЛОЖЕНИЯ. Поддельный DOM отдаёт
 * нулевые прямоугольники, и всякое «не перекрывается» или «стоит в
 * безопасной области», доказанное здесь, было бы зелёным враньём. Место
 * и перекрытия проверяет только браузерный гейт с настоящими rect.
 */
import fs from 'fs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const счёт = { arcs: 0, texts: [], strokes: 0 };
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'arc') return () => { счёт.arcs++; };
    if (k === 'stroke') return () => { счёт.strokes++; };
    if (k === 'fillText') return (s) => { счёт.texts.push(String(s)); };
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: String(s).length*7 });
    return () => {}; }, set: () => true });
const слушатели = {};
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], hidden: false,
  classList:{ __с:new Set(), add(c){this.__с.add(c)}, remove(c){this.__с.delete(c)},
              toggle(c,on){ on?this.add(c):this.remove(c) }, contains(c){return this.__с.has(c)} },
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false,
  addEventListener(ev,f){ (слушатели[id] ||= {})[ev] = f; }, removeEventListener(){},
  setAttribute(k,v){ (this.__attr ||= {})[k]=v; }, removeAttribute(){},
  getAttribute(k){ return (this.__attr||{})[k] ?? null }, getContext:()=>ctx,
  setPointerCapture(){}, closest(){return null}, appendChild(){}, querySelectorAll(){return[]},
  getBoundingClientRect(){ return { x:0,y:0,left:0,top:0,right:0,bottom:0,width:0,height:0 }; } }; }
const els = {};
global.document = { getElementById: id => (els[id] ||= mkEl(id)), createElement: () => mkEl('x'),
  body: mkEl('b'), addEventListener(){}, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, "navigator", { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.getComputedStyle = () => ({ display: "block", visibility: "visible", opacity: "1" });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
            .replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,opt,LAYER_KEYS,rebuildFrame,кадр:()=>frame,setInputViewport,
        draw,показания,createEarthObserver,аналеммаПереключить,аналеммаВрезка,аналеммаВыборки,
        аналеммаПрямоугольник,аналеммаНажатие,аналеммаВедение,аналеммаОтпускание,
        аналеммаВидна:()=>аналеммаВидна(),horizontalIn,sunSeen,julianDay,setZoom,
        SUN_RISE_ALT_DEG,deriveSkyContext};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };
const панель = () => els["panel"] || document.getElementById("panel");

P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });
P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
P.cam.date = new Date(Date.UTC(2026, 7, 25, 17, 37));
панель().hidden = true;                    // меню закрыто: орган виден
P.rebuildFrame();

const дата = () => { const п = P.показания(P.cam.date);
  return `${п.y}-${String(п.mo+1).padStart(2,"0")}-${String(п.dd).padStart(2,"0")}`; };
const часы = () => { const п = P.показания(P.cam.date);
  return `${String(п.h).padStart(2,"0")}:${String(п.mi).padStart(2,"0")}`; };
const кадрСчёт = () => { счёт.arcs = 0; счёт.strokes = 0; счёт.texts = [];
  P.draw(); return { arcs: счёт.arcs, strokes: счёт.strokes, texts: счёт.texts.join("|") }; };
/* Стенд говорит на языке ПАЛЬЦА: события несут CSS-пиксели страницы, а
   кривая живёт в пикселях холста. Перевод здесь такой же, как у
   настоящего браузера, и смешивать две системы нельзя даже в стенде. */
const ДПР = 2;
const вЭкран = (т) => ({ x: т.x/ДПР, y: т.y/ДПР });
const тычок = (x, y, id = 1) => {
  const e = { clientX: x/ДПР, clientY: y/ДПР, pointerId: id };
  const взял = P.аналеммаНажатие(e); P.аналеммаОтпускание(e); return взял;
};
/* Точка на кривой: берём саму ломаную органа. */
const точки = () => P.аналеммаВрезка(P.кадр()).точки;

/* ── A1: переключение показа, дата не трогается ─────────────────────── */
console.log('A1. включение и выключение показа не трогают дату:');
{
  const д0 = дата(), ч0 = часы();
  const без = кадрСчёт();
  P.аналеммаПереключить(true);
  const с = кадрСчёт();
  must(P.аналеммаВидна(), "не показывается после включения");
  must(с.arcs !== без.arcs || с.strokes !== без.strokes || с.texts !== без.texts,
       "включение ничего не нарисовало");
  must(дата() === д0 && часы() === ч0, `включение сдвинуло время: ${д0} ${ч0} → ${дата()} ${часы()}`);
  /* Выбор ПЕРЕД выключением: иначе «дата не тронута» доказывалось бы на
     дате, которую никто не менял, и модальный откат прошёл бы мимо. */
  P.аналеммаПереключить(true);
  { const т = P.аналеммаВрезка(P.кадр()).точки;
    const ц = т[Math.floor(т.length*0.6)];
    P.аналеммаНажатие({ clientX: ц.x/2, clientY: ц.y/2, pointerId: 3 });
    P.аналеммаОтпускание({ pointerId: 3 }); }
  const выбрана = дата(), чВыбора = часы();
  const сВыбором = кадрСчёт();
  P.аналеммаПереключить(false);
  const снова = кадрСчёт();
  must(!P.аналеммаВидна(), "не спряталась после выключения");
  must(дата() === выбрана && часы() === чВыбора,
       `выключение откатило дату: ${выбрана} ${чВыбора} → ${дата()} ${часы()}`);
  must(снова.arcs !== сВыбором.arcs || снова.strokes !== сВыбором.strokes,
       "выключение ничего не убрало с холста");
  console.log(`  кадр без органа ${без.arcs} дуг, с органом ${с.arcs}; дата ${д0} ${ч0} неизменна`);
}

/* ── A2, A3: хозяин даты один, и меняется только дата ───────────────── */
console.log('\nA2, A3. навигатор отдаёт ДАТУ и только её:');
{
  P.аналеммаПереключить(true);
  const ч0 = часы();
  const т = точки();
  const цель = т[Math.floor(т.length*0.2)];
  тычок(цель.x, цель.y);
  const п = P.показания(new Date(цель.parameter));
  must(дата() === `${п.y}-${String(п.mo+1).padStart(2,"0")}-${String(п.dd).padStart(2,"0")}`,
       `выбранный день ${дата()} не совпал с точкой ${п.y}-${п.mo+1}-${п.dd}`);
  must(часы() === ч0, `час карты уехал: ${ч0} → ${часы()} (мгновение выборки — полдень)`);
  must(P.state.analemma.selectedDayMs === undefined && P.state.analemma.дата === undefined,
       "у навигатора завелась своя дата");
  console.log(`  выбор дал ${дата()}, час остался ${часы()}`);
}

/* ── Граница года: выбор через 31 декабря ───────────────────────────── */
console.log('\nA3b. годовая граница: час переживает переход через Новый год:');
{
  P.cam.date = new Date(Date.UTC(2026, 11, 31, 20, 30));
  P.rebuildFrame();
  const ч0 = часы(), год0 = P.показания(P.cam.date).y;
  const т = точки();
  const янв = т.find(п => { const s = P.показания(new Date(п.parameter));
                            return s.mo === 0 && s.dd === 2; });
  must(!!янв, "в выборках нет 2 января");
  if (янв){
    тычок(янв.x, янв.y);
    must(часы() === ч0, `час уехал на границе года: ${ч0} → ${часы()}`);
    const п = P.показания(P.cam.date);
    must(п.mo === 0 && п.dd === 2, `выбрано ${дата()}, а не 2 января`);
    console.log(`  ${год0}-12-31 ${ч0} → ${дата()} ${часы()}`);
  }
  P.cam.date = new Date(Date.UTC(2026, 7, 25, 17, 37));
  P.rebuildFrame();
}

/* ── A4, A5: камера и место не трогаются ────────────────────────────── */
console.log('\nA4, A5. камера, увеличение и место при выборе не трогаются:');
{
  P.cam.azimuthNorthDeg = 137; P.cam.altitudeDeg = 42; P.setZoom(1.4);
  const до = { az: P.state.camera.azimuthNorthDeg, alt: P.state.camera.altitudeDeg,
               zoom: P.state.camera.zoom, mode: P.state.camera.mode,
               ш: P.state.observer.latitudeDeg, д: P.state.observer.longitudeEastDeg };
  const т = точки();
  тычок(т[10].x, т[10].y);
  P.аналеммаПереключить(false); P.аналеммаПереключить(true);
  const после = { az: P.state.camera.azimuthNorthDeg, alt: P.state.camera.altitudeDeg,
                  zoom: P.state.camera.zoom, mode: P.state.camera.mode,
                  ш: P.state.observer.latitudeDeg, д: P.state.observer.longitudeEastDeg };
  must(JSON.stringify(до) === JSON.stringify(после),
       `тронуто: ${JSON.stringify(до)} → ${JSON.stringify(после)}`);
  console.log(`  аз ${после.az}, выс ${после.alt}, ×${после.zoom}, место ${после.ш}/${после.д}`);
}

/* ── A6: слои неба не трогаются ─────────────────────────────────────── */
console.log('\nA6. слои человека навигатор не трогает:');
{
  const до = P.LAYER_KEYS.map(k => !!P.opt[k]).join("");
  P.аналеммаПереключить(false); P.аналеммаПереключить(true);
  const т = точки(); тычок(т[40].x, т[40].y);
  must(P.LAYER_KEYS.map(k => !!P.opt[k]).join("") === до, "слои изменились");
  must(P.opt.analemma === undefined, "навигатор завёл себе ключ в слоях");
  console.log(`  ${P.LAYER_KEYS.length} слоёв неизменны, ключа в opt нет`);
}

/* ── A7: круговая ошибка через ПРОИЗВОДСТВЕННЫЙ путь ────────────────── */
console.log('\nA7. дата → точка → выбор → дата:');
{
  let худ = 0, проверено = 0;
  const т = точки();
  for (let i = 1; i < т.length - 1; i += 7){
    const было = т[i].parameter;
    тычок(т[i].x, т[i].y);
    const п = P.показания(P.cam.date), s = P.показания(new Date(было));
    const расх = Math.abs(Date.UTC(п.y,п.mo,п.dd) - Date.UTC(s.y,s.mo,s.dd))/86400e3;
    худ = Math.max(худ, расх); проверено++;
  }
  must(проверено > 40, `проверено всего ${проверено} точек`);
  must(худ === 0, `круговая ошибка ${худ} сут`);
  console.log(`  ${проверено} точек, расхождение ${худ} сут`);
}

/* ── A8: узловые дни — и знаки, и цели ──────────────────────────────── */
console.log('\nA8. равноденствия и солнцестояния выбираются нажатием:');
{
  const узлы = точки().filter(п => п.знак);
  must(узлы.length === 4, `узловых точек ${узлы.length}, а не четыре`);
  const имена = [];
  for (const у of узлы){
    тычок(у.x, у.y);
    const п = P.показания(P.cam.date), s = П(у.parameter);
    must(п.mo === s.mo && п.dd === s.dd, `узел ${у.знак}: выбрано ${дата()}, а ждали ${s.mo+1}-${s.dd}`);
    имена.push(`${у.знак} ${дата()}`);
  }
  console.log(`  ${имена.join(", ")}`);
}
function П(t){ return P.показания(new Date(t)); }

/* ── A9, A10: перекрестье проходится ПО ПРОИЗВОДСТВЕННОМУ пути ──────── */
console.log('\nA9, A10. перекрестье восьмёрки: ведение не прыгает через полгода:');
{
  const т = точки();
  /* ищем пару точек с разных ветвей, сошедшихся на экране */
  let пара = null, лучшее = 1e9;
  for (let i = 0; i < т.length; i++) for (let j = i + 30; j < т.length; j++){
    const d = Math.hypot(т[i].x - т[j].x, т[i].y - т[j].y);
    if (d < лучшее){ лучшее = d; пара = [i, j]; }
  }
  must(пара && лучшее < 3, `ветви не сошлись ближе ${лучшее.toFixed(1)} px — проверять нечего`);
  const дней = (a, b) => Math.abs(a - b)/86400e3;
  for (const [откуда, куда] of [[пара[0], пара[1]], [пара[1], пара[0]]]){
    /* заходим на перекрестье СВОЕЙ ветвью, ведя палец по ней */
    const путь = [];
    for (let k = 6; k >= 0; k--) путь.push(т[Math.max(0, откуда - k*2)]);
    const e = { clientX: путь[0].x/ДПР, clientY: путь[0].y/ДПР, pointerId: 7 };
    P.аналеммаНажатие(e);
    let прыжок = 0, прежняя = +P.cam.date;
    for (const п of путь.slice(1)){
      P.аналеммаВедение({ clientX: п.x/ДПР, clientY: п.y/ДПР, pointerId: 7 });
      прыжок = Math.max(прыжок, дней(+P.cam.date, прежняя));
      прежняя = +P.cam.date;
    }
    P.аналеммаОтпускание({ pointerId: 7 });
    const своя = дней(+P.cam.date, т[откуда].parameter);
    const чужая = дней(+P.cam.date, т[куда].parameter);
    must(прыжок < 30, `ведение прыгнуло на ${прыжок.toFixed(0)} сут за один шаг`);
    must(своя < чужая, `на перекрестье ушли на чужую ветвь (своя ${своя.toFixed(0)} сут, чужая ${чужая.toFixed(0)})`);
  }
  console.log(`  ветви сходятся до ${лучшее.toFixed(1)} px; обе пройдены своей ветвью`);
}

/* ── A11: пересчёт кадра — форма та же, экран другой ────────────────── */
console.log('\nA11. смена размера: дата та же, геометрия пересчитана:');
{
  const до = точки().map(п => ({ x: п.x, y: п.y }));
  const д0 = дата();
  P.setInputViewport({ w: 900, h: 1600, dpr: 2, cssW: 450, cssH: 800, topInset: 112, botInset: 254 });
  P.rebuildFrame();
  const после = точки().map(п => ({ x: п.x, y: п.y }));
  must(дата() === д0, "смена размера сдвинула дату");
  must(после.length === до.length, "число точек изменилось");
  const сдвиг = Math.max(...после.map((п, i) => Math.hypot(п.x - до[i].x, п.y - до[i].y)));
  must(сдвиг > 5, "экранные места не пересчитались");
  console.log(`  дата ${д0} та же, точки переехали на ${сдвиг.toFixed(0)} px`);
  P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });
  P.rebuildFrame();
}

/* ── A12 (частично): при открытом меню жеста нет ────────────────────── */
console.log('\nA12. меню закрывает навигатор — и вместе с ним жест:');
{
  const т = точки();
  const место = т[30];
  панель().hidden = false;                      // меню открыто
  must(!P.аналеммаВидна(), "навигатор виден сквозь открытое меню");
  const д0 = дата();
  const взял = тычок(место.x, место.y);
  must(!взял, "жест достался невидимому навигатору — призрак владеет указателем");
  must(дата() === д0, "невидимый навигатор всё же сменил дату");
  панель().hidden = true;
  must(P.аналеммаВидна(), "после закрытия меню навигатор не вернулся");
  const т2 = точки();
  must(Math.hypot(т2[30].x - место.x, т2[30].y - место.y) < 1e-9,
       "после закрытия меню навигатор встал в другое место");
  console.log(`  при открытом меню жест не берётся; после закрытия точка та же`);
}

/* ── Кэш выборок: что его сбрасывает, а что нет ─────────────────────── */
console.log('\nA13. выборки пересчитываются от года и места, но не от камеры:');
{
  P.cam.date = new Date(Date.UTC(2026, 5, 10, 17, 37));   // середина года: +3 суток её не покидают
  P.rebuildFrame();
  const было = P.аналеммаВыборки();
  P.cam.azimuthNorthDeg = 20; P.setZoom(2); P.rebuildFrame();
  must(P.аналеммаВыборки() === было, "камера пересчитала календарь");
  P.cam.date = new Date(+P.cam.date + 3*86400e3); P.rebuildFrame();
  must(P.аналеммаВыборки() === было, "смена дня внутри года пересчитала календарь");
  P.cam.date = new Date(Date.UTC(2027, 3, 1, 12, 0)); P.rebuildFrame();
  const другойГод = P.аналеммаВыборки();
  must(другойГод !== было, "смена года НЕ пересчитала календарь");
  P.state.observer = P.createEarthObserver({ latitudeDeg: 10, longitudeEastDeg: 37.6167 });
  P.rebuildFrame();
  const другаяШирота = P.аналеммаВыборки();
  must(другаяШирота !== другойГод, "смена широты НЕ пересчитала календарь");
  P.state.observer = P.createEarthObserver({ latitudeDeg: 10, longitudeEastDeg: -70 });
  P.rebuildFrame();
  must(P.аналеммаВыборки() !== другаяШирота, "смена долготы НЕ пересчитала календарь");
  console.log(`  год и место — пересчёт; камера, зум и день внутри года — нет`);
  P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
  P.cam.date = new Date(Date.UTC(2026, 7, 25, 17, 37)); P.rebuildFrame();
}

/* ── S2, S3: солнцестояние и равноденствие видны обычной картой ─────── */
console.log('\nS2, S3. смысл слов «солнцестояние» и «равноденствие» — числом:');
{
  const полдень = (день) => {
    const наб = P.state.observer;
    const сдвиг = наб.longitudeEastDeg/15;
    const t = new Date(день + (12 - сдвиг)*3600e3);
    const c = P.кадр();
    const s = P.sunSeen(P.julianDay(t), наб);
    const st = { ...P.state, time: { ...P.state.time, instant: t } };
    return { t, s };
  };
  const высотаПолудня = (день) => {
    const наб = P.state.observer;
    P.cam.date = новыйМиг(день, 12);
    P.rebuildFrame();
    const к = P.кадр(), s = P.sunSeen(P.julianDay(к.time.instant), наб);
    return P.horizontalIn(к.flat, s.ra, s.dec, true).alt;
  };
  function новыйМиг(деньUTC, час){
    const сдвиг = P.state.observer.longitudeEastDeg/15;
    return new Date(деньUTC + (час - сдвиг)*3600e3);
  }
  const день = (м, д) => Date.UTC(2026, м, д);
  const уСолнцестояния = [-6,-3,0,3,6].map(k => высотаПолудня(день(5, 21+k)));
  const уРавноденствия = [-6,-3,0,3,6].map(k => высотаПолудня(день(2, 20+k)));
  const размах = (а) => Math.max(...а) - Math.min(...а);
  must(размах(уСолнцестояния) < размах(уРавноденствия)/5,
       `у солнцестояния высота гуляет на ${размах(уСолнцестояния).toFixed(2)}°,`
     + ` у равноденствия на ${размах(уРавноденствия).toFixed(2)}° — разница не видна`);
  const п = уСолнцестояния;
  must(п[2] >= Math.max(п[0], п[4]) - 1e-6, "в солнцестояние высота не наибольшая");
  console.log(`  ±6 суток: у солнцестояния полуденная высота меняется на`
            + ` ${размах(уСолнцестояния).toFixed(2)}°, у равноденствия — на`
            + ` ${размах(уРавноденствия).toFixed(2)}°`);
  P.cam.date = new Date(Date.UTC(2026, 7, 25, 17, 37)); P.rebuildFrame();
}

/* ── S1, S3, S4: чем видно смысл слов ───────────────────────────────── */
console.log('\nS1, S3, S4. равноденствие, солнцестояние и полушария:');
{
  const восходЗаход = (φ, деньUTC) => {
    const наб = P.createEarthObserver({ latitudeDeg: φ, longitudeEastDeg: 37.6167 });
    const сдвиг = наб.longitudeEastDeg/15;
    const выс = (t) => { const c = P.deriveSkyContext(t, наб);
      const s = P.sunSeen(P.julianDay(t), наб);
      const г = P.horizontalIn(c, s.ra, s.dec, true);
      return { alt: г.alt, az: г.az }; };
    const порог = P.SUN_RISE_ALT_DEG;
    const край = (от, до) => {                    /* дихотомия по порогу восхода */
      let lo = от, hi = до;
      for (let i = 0; i < 40; i++){
        const mid = new Date((+lo + +hi)/2);
        if ((выс(mid).alt >= порог) === (выс(от).alt >= порог)) lo = mid; else hi = mid;
      }
      return hi;
    };
    const час = (ч) => new Date(деньUTC + (ч - сдвиг)*3600e3);
    let восход = null, заход = null, пред = выс(час(0));
    for (let ч = 0.25; ч <= 24; ч += 0.25){
      const t = час(ч), н = выс(t);
      if (пред.alt < порог && н.alt >= порог) восход = край(час(ч-0.25), t);
      if (пред.alt >= порог && н.alt < порог) заход = край(час(ч-0.25), t);
      пред = н;
    }
    return { восход, заход,
             длина: (восход && заход) ? (+заход - +восход)/3600e3 : null,
             азВосхода: восход ? выс(восход).az : null,
             азЗахода: заход ? выс(заход).az : null };
  };
  const день = (м, д) => Date.UTC(2026, м, д);
  /* S1: равноденствие — день и ночь ПРИМЕРНО равны */
  const р = восходЗаход(55.8333, день(2, 20));
  must(р.длина !== null, "в равноденствие не нашлось ни восхода, ни захода");
  must(Math.abs(р.длина - 12) < 0.35,
       `длина дня в равноденствие ${р.длина.toFixed(2)} ч — это не «примерно 12»`);
  must(р.длина > 12,
       `день короче двенадцати (${р.длина.toFixed(2)} ч): у восхода есть договор о рефракции и диске`);
  console.log(`  S1 равноденствие 20.03, φ=55.8: день ${р.длина.toFixed(2)} ч`
            + ` (не ровно 12 — воздух и диск Солнца поднимают восход)`);
  /* S3: около солнцестояния точки восхода почти стоят */
  const азы = (м, д) => [-6,-3,0,3,6].map(k => восходЗаход(55.8333, день(м, д+k)).азВосхода);
  const размах = (а) => Math.max(...а) - Math.min(...а);
  const сС = размах(азы(5, 21)), сР = размах(азы(2, 20));
  must(сС < сР/5, `около солнцестояния точка восхода гуляет на ${сС.toFixed(2)}°,`
                + ` у равноденствия на ${сР.toFixed(2)}° — «Солнце стоит» не видно`);
  console.log(`  S3 ±6 суток: точка восхода гуляет на ${сС.toFixed(2)}° у солнцестояния`
            + ` и на ${сР.toFixed(2)}° у равноденствия`);
  /* S4: июнь — не всегда лето */
  const сев = восходЗаход(55.8333, день(5, 21)), юг = восходЗаход(-33, день(5, 21));
  must(сев.длина > 15 && юг.длина < 10,
       `июнь: север ${сев.длина.toFixed(1)} ч, юг ${юг.длина.toFixed(1)} ч — полушария не разошлись`);
  const югДек = восходЗаход(-33, день(11, 21));
  must(югДек.длина > юг.длина + 4,
       `на юге декабрь (${югДек.длина.toFixed(1)} ч) не длиннее июня (${юг.длина.toFixed(1)} ч)`);
  console.log(`  S4 21 июня: φ=+55.8 день ${сев.длина.toFixed(1)} ч, φ=−33 день`
            + ` ${юг.длина.toFixed(1)} ч; на юге 21 декабря ${югДек.длина.toFixed(1)} ч`);
}

/* ── A14: врезка не зеркальна небу ──────────────────────────────────── */
console.log('\nA14. порядок узлов во врезке и на небе совпадает:');
{
  /* Врезка строит свою касательную плоскость, а небо — свою матрицу
     кадра. Пока источников направления два, знак «вправо» у них может
     разойтись, и восьмёрка окажется зеркальной: замерено на кадре
     24 февраля 2027 — во врезке ♈ правее всех (x 216), а на небе левее
     всех (x 598). Сторож сравнивает ПОРЯДОК, а не координаты: система
     отсчёта у них разная, общее — только кто левее кого. */
  P.cam.date = new Date(Date.UTC(2027, 1, 24, 9, 29));
  P.cam.dome = true; P.state.camera.mode = "horizon";
  P.cam.azimuthNorthDeg = 178; P.cam.altitudeDeg = 34;
  P.rebuildFrame();
  const в = P.аналеммаВрезка(P.кадр());
  const узлы = в.точки.filter(т => т.знак);
  must(узлы.length === 4, `узловых точек ${узлы.length}`);
  const выборки = P.state.analemma.выборки;
  const наНебе = (у) => {
    const в0 = выборки.find(x => +x.parameter === +у.parameter);
    const a = (в0.position.azimuth + 180)*Math.PI/180;
    const h = в0.position.altitude*Math.PI/180, c = Math.cos(h);
    const v = { x: 0, y: 0, z: 0 }, p = { x: 0, y: 0 };
    P.кадр().xf.horizontalToCamera({ x: Math.sin(a)*c, y: Math.cos(a)*c, z: Math.sin(h) }, v);
    P.кадр().xf.project(v, p);
    return p.x;
  };
  const пары = узлы.map(у => ({ знак: у.знак, врезка: у.x, небо: наНебе(у) }));
  /* Проба вакуумна, если узлы стоят по горизонтали почти в одной точке. */
  const размахВрезки = Math.max(...пары.map(п => п.врезка)) - Math.min(...пары.map(п => п.врезка));
  const размахНеба = Math.max(...пары.map(п => п.небо)) - Math.min(...пары.map(п => п.небо));
  must(размахВрезки > 20 && размахНеба > 20,
       `узлы почти совпали по горизонтали: врезка ${размахВрезки.toFixed(0)}, небо ${размахНеба.toFixed(0)}`);
  for (let i = 0; i < пары.length; i++)
    for (let j = i + 1; j < пары.length; j++){
      const а = пары[i], б = пары[j];
      must(Math.sign(а.врезка - б.врезка) === Math.sign(а.небо - б.небо),
           `${а.знак} и ${б.знак} стоят зеркально: во врезке ${а.врезка.toFixed(0)}/${б.врезка.toFixed(0)},`
         + ` на небе ${а.небо.toFixed(0)}/${б.небо.toFixed(0)}`);
    }
  console.log(`  ${пары.map(п => `${п.знак} ${п.врезка.toFixed(0)}/${п.небо.toFixed(0)}`).join(", ")}`
            + " — порядок один");
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nаналемма: все договоры соблюдены');
if (провалов) process.exit(1);
