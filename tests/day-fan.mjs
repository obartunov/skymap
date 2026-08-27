/* ── Соседние суточные дуги: почему «солнцестояние» ───────────────────
 *
 * Семь дней рядом: около равноденствия дуги расходятся, около
 * солнцестояния почти сливаются. Слово берётся из картинки, а не из
 * объяснения.
 *
 * Это не след и не история действий: дуги выводятся из ОДНОЙ выбранной
 * даты той же общей дверью `sun.day`, с тем же порогом восхода.
 */
import fs from 'fs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: 7 });
    return () => {}; }, set: () => true });
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], hidden:true,
  classList:{ add(){}, remove(){}, toggle(){}, contains(){return false} },
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false,
  addEventListener(){}, removeEventListener(){}, setAttribute(){}, removeAttribute(){},
  getAttribute(){return null}, getContext:()=>ctx, setPointerCapture(){}, closest(){return null},
  appendChild(){}, querySelectorAll(){return[]},
  getBoundingClientRect(){ return {x:0,y:0,left:0,top:0,right:0,bottom:0,width:0,height:0}; } }; }
const els = {};
global.document = { getElementById: id => (els[id] ||= mkEl(id)), createElement: () => mkEl('x'),
  body: mkEl('b'), addEventListener(){}, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, "navigator", { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.getComputedStyle = () => ({ display: "none", visibility: "hidden", opacity: "1" });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
            .replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,opt,rebuildFrame,setInputViewport,соседниеДуги,СОСЕДНИХ_ДНЕЙ,
        сутки,путиОписания,createEarthObserver,показания,trailEngine,SUN_RISE_ALT_DEG,
        setLayer,звёздныйПрофильПереключить,EVENTS:window.EVENTS,showEvent,опВыйти,
        закрытьЯвление,жцЧеловекТронул,кОпорнойДате};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };

P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });
const место = (φ) => P.state.observer = P.createEarthObserver({ latitudeDeg: φ, longitudeEastDeg: 37.6167 });
const дуга = (t) => P.путиОписания("sun.day", { observer: P.state.observer, instant: new Date(t) })[0].trace;
const полдень = (t) => Math.max(...дуга(t).samples.map(x => x.position.altitude));
const длинаДня = (t) => P.сутки(P.state.observer, new Date(t)).daylightSeconds/3600;

/* ── D1: концы дуги — это восход и заход тех же суток ───────────────── */
console.log('D1. дуга и сутки говорят об одном событии:');
{
  место(55.8333);
  const t = Date.UTC(2026, 7, 26, 12, 0);
  const с = P.сутки(P.state.observer, new Date(t));
  const s = дуга(t).samples;
  must(Math.abs(+s[0].parameter - +с.sunrise)/1000 < 1, "начало дуги не совпало с восходом");
  must(Math.abs(+s[s.length-1].parameter - +с.sunset)/1000 < 1, "конец дуги не совпал с заходом");
  console.log(`  расхождение мгновений меньше секунды, порог общий (${P.SUN_RISE_ALT_DEG}°)`);
}

/* ── D2: дуги идут за ДАТОЙ и ни за чем больше ──────────────────────── */
console.log('\nD2. соседние дуги пересчитываются от даты:');
{
  место(55.8333);
  P.state.daynight = { active: true, compare: true };
  P.cam.date = new Date(Date.UTC(2026, 2, 20, 12, 0)); P.rebuildFrame();
  const весна = P.соседниеДуги(P.state.observer, P.cam.date);
  must(весна.length === 2*P.СОСЕДНИХ_ДНЕЙ, `соседей ${весна.length}, ждали ${2*P.СОСЕДНИХ_ДНЕЙ}`);
  const первый = +весна[0].trace.samples[0].parameter;
  P.cam.date = new Date(Date.UTC(2026, 5, 21, 12, 0)); P.rebuildFrame();
  const лето = P.соседниеДуги(P.state.observer, P.cam.date);
  must(Math.abs(+лето[0].trace.samples[0].parameter - первый) > 80*86400e3,
       "смена даты не пересчитала соседей");
  /* Час дня их не касается — но час должен остаться В ТЕХ ЖЕ МЕСТНЫХ
     сутках: на долготе 37.6° полночь наступает в 21:30 UTC, и 23:00 UTC
     — это уже следующий местный день. Соседи тогда сместятся законно,
     и проба ловила бы не дефект, а собственную небрежность. */
  const было = лето[0].trace.samples[0].parameter;
  P.cam.date = new Date(Date.UTC(2026, 5, 21, 18, 0)); P.rebuildFrame();
  must(P.соседниеДуги(P.state.observer, P.cam.date)[0].trace.samples[0].parameter === было,
       "движение времени внутри суток пересчитало соседние дуги");
  console.log(`  ${весна.length} соседей, дата их двигает, час суток — нет`);
}

/* ── D3: это не след ────────────────────────────────────────────────── */
console.log('\nD3. соседние дуги — не след и не история:');
{
  const доСледа = P.trailEngine.snapshot().length;
  P.cam.date = new Date(Date.UTC(2026, 5, 24, 12, 0)); P.rebuildFrame();
  P.соседниеДуги(P.state.observer, P.cam.date);
  must(P.trailEngine.snapshot().length === доСледа,
       "показ соседних дуг что-то положил в след");
  /* И выключение сравнения убирает их целиком, а не «оставляет прошлые». */
  P.state.daynight = { active: true, compare: false };
  must(P.соседниеДуги(P.state.observer, P.cam.date).length === 0,
       "выключенное сравнение оставило дуги");
  P.state.daynight = { active: true, compare: true };
  console.log(`  след не тронут (${доСледа} точек), выключение убирает дуги разом`);
}

/* ── D4: «Солнце стоит» — числом ────────────────────────────────────── */
console.log('\nD4. около солнцестояния соседи почти сливаются:');
{
  место(55.8333);
  const разброс = (t) => {
    const вы = [], аз = [];
    for (let d = -P.СОСЕДНИХ_ДНЕЙ; d <= P.СОСЕДНИХ_ДНЕЙ; d++) вы.push(полдень(t + d*86400e3));
    return { высота: Math.max(...вы) - Math.min(...вы),
             день: Math.abs(длинаДня(t + 3*86400e3) - длинаДня(t - 3*86400e3)) };
  };
  const сол = разброс(Date.UTC(2026, 5, 21, 12, 0));
  const рав = разброс(Date.UTC(2026, 2, 20, 12, 0));
  /* Числа берутся ИЗ МОДЕЛИ, а не вписаны: проба сравнивает две даты. */
  must(сол.высота < рав.высота/10,
       `высота: солнцестояние ${сол.высота.toFixed(2)}°, равноденствие ${рав.высота.toFixed(2)}°`);
  must(сол.день < рав.день/10,
       `длина дня: солнцестояние ${сол.день.toFixed(3)} ч, равноденствие ${рав.день.toFixed(3)} ч`);
  console.log(`  за семь дней полуденная высота гуляет на ${сол.высота.toFixed(2)}° против`
            + ` ${рав.высота.toFixed(2)}°, длина дня на ${сол.день.toFixed(3)} ч против`
            + ` ${рав.день.toFixed(3)} ч`);
}

/* ── D5, D6: полярные сутки и их соседи ─────────────────────────────── */
console.log('\nD5, D6. полярный день и ночь: выдуманных восходов нет:');
{
  for (const [имя, мес, дн, знак] of [["полярный день", 5, 21, +1], ["полярная ночь", 11, 21, -1]]){
    место(70);
    const t = Date.UTC(2026, мес, дн, 12, 0);
    const с = P.сутки(P.state.observer, new Date(t));
    must(!с.sunrise && !с.sunset, `${имя}: нашлись восход или заход`);
    P.cam.date = new Date(t); P.rebuildFrame();
    const соседи = P.соседниеДуги(P.state.observer, P.cam.date);
    must(соседи.length === 2*P.СОСЕДНИХ_ДНЕЙ, `${имя}: соседей ${соседи.length}`);
    for (const { trace } of соседи){
      const alt = trace.samples.map(x => x.position.altitude);
      must(знак > 0 ? Math.min(...alt) > P.SUN_RISE_ALT_DEG
                    : Math.max(...alt) < P.SUN_RISE_ALT_DEG,
           `${имя}: соседняя дуга пересекла порог (${Math.min(...alt).toFixed(1)}…${Math.max(...alt).toFixed(1)}°)`);
    }
    console.log(`  ${имя}: ${соседи.length} соседей, все целиком`
              + ` ${знак > 0 ? "над" : "под"} порогом`);
  }
}

/* ── D7: переход через полярный круг без выдуманного события ────────── */
console.log('\nD7. переход широты в один и тот же летний день:');
{
  const t = Date.UTC(2026, 5, 21, 12, 0);
  const ряд = [60, 64, 66, 66.6, 67, 70].map(φ => {
    место(φ);
    const с = P.сутки(P.state.observer, new Date(t));
    return { φ, род: с.kind, день: +(с.daylightSeconds/3600).toFixed(2) };
  });
  const обычные = ряд.filter(з => з.род === "normal");
  const полярные = ряд.filter(з => з.род === "polar-day");
  must(обычные.length > 0 && полярные.length > 0, "проба вакуумна: род суток не сменился");
  /* Длина дня растёт к северу и упирается в сутки — без скачка назад. */
  for (let i = 1; i < ряд.length; i++)
    must(ряд[i].день >= ряд[i-1].день - 0.01,
         `на ${ряд[i].φ}° день ${ряд[i].день} короче, чем на ${ряд[i-1].φ}° (${ряд[i-1].день})`);
  for (const з of полярные)
    must(з.день === 24, `${з.φ}°: полярный день длиной ${з.день} ч`);
  console.log(`  ${ряд.map(з => `${з.φ}° ${з.день}ч`).join("  ")}`);
}

/* ── D8: явление владеет своим, а чужое остаётся человеку ───────────── */
console.log('\nD8. вход и выход из явления «День и ночь»:');
{
  место(55.8333);
  /* Чужое: слои и способ показа звёзд, к явлению не относящиеся. */
  P.setLayer("fig", false, "человек"); P.setLayer("figNam", true, "человек");
  P.звёздныйПрофильПереключить("learning");
  /* Своё: до входа полосы и веера нет. */
  P.state.daynight = { active: false, compare: false };
  const ev = (P.EVENTS || []).find(e => e.id === "day-and-night");
  must(!!ev, "рецепта «День и ночь» нет — проверять нечего");
  P.showEvent(ev);
  must(P.state.daynight.active && P.state.daynight.compare,
       "явление не включило полосу суток и соседние дуги");
  must(P.opt.fig === false && P.opt.figNam === true,
       `явление тронуло чужие слои: fig ${P.opt.fig}, figNam ${P.opt.figNam}`);
  must(P.state.display.starProfile === "learning",
       "явление сменило способ показа звёзд");
  /* Человек трогает ещё один чужой слой уже внутри явления. */
  P.setLayer("mw", false, "человек");
  P.опВыйти ? P.опВыйти() : P.закрытьЯвление();
  must(P.state.daynight.active === false && P.state.daynight.compare === false,
       "своё явление не вернуло: полоса или веер остались");
  must(P.opt.fig === false && P.opt.figNam === true && P.opt.mw === false,
       "закрытие откатило чужое, взятое человеком");
  must(P.state.display.starProfile === "learning",
       "закрытие сменило способ показа звёзд");
  console.log(`  своё вернулось, чужое (fig/figNam/mw и способ показа) осталось человеку`);
  /* А если человек сам погасил полосу внутри явления — она его. */
  P.state.daynight = { active: false, compare: false };
  P.showEvent(ev);
  P.жцЧеловекТронул("сутки");
  P.state.daynight = { ...P.state.daynight, compare: false };
  (P.опВыйти || P.закрытьЯвление)();
  must(P.state.daynight.compare === false,
       "взятые человеком сутки откатили при закрытии");
  console.log(`  взятое человеком закрытие не отнимает`);
}

/* ── D9: опорная дата — выбор ЧЕЛОВЕКА, а не рассказа ───────────────── */
console.log('\nD9. нажатая опорная дата переживает закрытие явления:');
{
  место(55.8333);
  const X = Date.UTC(2026, 7, 27, 20, 17);
  P.cam.date = new Date(X);
  const ev = (P.EVENTS || []).find(e => e.id === "day-and-night");
  P.showEvent(ev);
  /* Человек сам пришёл к июньскому солнцестоянию — это его дата. */
  P.кОпорнойДате(5, 21);
  const п = P.показания(P.cam.date);
  must(п.mo === 5 && п.dd === 21, `опорная дата дала ${п.mo+1}-${п.dd}`);
  (P.опВыйти || P.закрытьЯвление)();
  const после = P.показания(P.cam.date);
  must(после.mo === 5 && после.dd === 21,
       `закрытие отняло выбранную человеком дату: ${после.mo+1}-${после.dd}`);
  /* А если человек даты не трогал — работает прежний договор. */
  P.cam.date = new Date(X);
  P.showEvent(ev);
  (P.опВыйти || P.закрытьЯвление)();
  const без = P.показания(P.cam.date);
  must(без.mo === 7 && без.dd === 27,
       `без действий человека дата не вернулась: ${без.mo+1}-${без.dd}`);
  console.log(`  нажатая 21 июня осталась; нетронутая вернулась к 27 августа`);
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nсоседние дуги: сравнение, а не след');
if (провалов) process.exit(1);
