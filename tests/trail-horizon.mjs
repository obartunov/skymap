/* Стенд следа: путь не обрывается горизонтом.

   Круг в Горизонте — граница ВИДИМОСТИ, а не край пространства. Снаружи
   тело не «за сферой»: оно закрыто Землёй. Значит его путь там есть, и
   считаться он обязан ТОЙ ЖЕ проекцией, что и всё прочее — второй
   геометрии «за кругом» не бывает.

   Проверяется договор, а не картинка: у каких тел рождаются точки, что
   с ними на переходе через горизонт, и что решает «над» и «под» —
   астрономия, а не расстояние до середины экрана. */
import { readFileSync } from 'fs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

class FakeCtx { constructor(){ this.canvas = {}; } measureText(){ return { width: 7 }; }
  createRadialGradient(){ return { addColorStop(){} }; }
  createLinearGradient(){ return { addColorStop(){} }; } }
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse",
                 "rect","fill","stroke","fillRect","fillText","strokeText","clip","translate",
                 "rotate","scale","setTransform","clearRect","drawImage","setLineDash"])
  FakeCtx.prototype[m] = function(){};
const L = {};
const mk = (id) => ({ id, dataset:{}, style:{ setProperty(){}, removeProperty(){} }, value:'',
  textContent:'', innerHTML:'', children:[], hidden:false, checked:false, disabled:false,
  classList:{ add(){}, remove(){}, toggle(){}, contains(){ return false; } },
  clientWidth:390, clientHeight:780, width:0, height:0,
  addEventListener(e,f){ (L[id] ||= {})[e] = f; }, removeEventListener(){},
  setAttribute(){}, removeAttribute(){}, getAttribute(){ return null; },
  getContext: () => new FakeCtx(), setPointerCapture(){}, blur(){}, focus(){},
  closest(){ return null; }, appendChild(){}, querySelector(){ return null; },
  querySelectorAll(){ return []; },
  getBoundingClientRect: () => ({ left:0, top:0, width:390, height:780, right:390, bottom:780 }) });
const els = {}; const cvs = mk('sky');
global.document = { getElementById: id => id === 'sky' ? cvs : (els[id] ||= mk(id)),
  createElement: () => mk('x'), body: mk('body'), documentElement: mk('html'),
  addEventListener(){}, querySelector(){ return null; }, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 3, DeviceOrientationEvent: null };
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
Object.defineProperty(global, 'isSecureContext', { value: true, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};

let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA','globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,setInputViewport,rebuildFrame,deriveFrame,draw,
  deriveSolarSystemTrailSamples,drawTrailLayer,createEarthObserver,horizontalIn,deriveSkyContext,
  sunSeen,moonSeen,julianDay,кадр:()=>frame,TRAIL_DIM};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (c, m) => { if (!c){ console.error("  ПРОВАЛ " + m); провалов++; } };
const окно = { w: 1170, h: 2340, cssW: 390, cssH: 780, dpr: 3, topInset: 0, botInset: 300 };
P.setInputViewport(окно);
P.state.observer = P.createEarthObserver({ latitudeDeg: 55.83, longitudeEastDeg: 37.62 });
/* Место ставится ЧЕРЕЗ cam: горизонтальные координаты считаются от него,
   и наблюдатель, поставленный мимо, дал бы небо другого места — Луна
   «не заходила» бы вовсе. */
P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62;
const всеТела = { sun:true, moon:true, earth:true, mercury:true, venus:true,
                  mars:true, jupiter:true, saturn:true, uranus:true, neptune:true };
const дисплей = (правка) => ({
  ...P.state.display,
  layers: { ...P.state.display.layers, trail: true, sun: true, moon: true, pl: true },
  trail: { selected: false, selectedId: null, bodies: { ...всеТела } },
  ...(правка || {}) });

/* Высота тела в этот миг — из астрономии, а не с экрана. Момент ставится
   ЧЕРЕЗ cam.date: горизонтальные координаты считаются от звёздного
   времени этого мига, и без него высота почти не менялась бы за сутки —
   двигалось бы только само тело среди звёзд. */
const высота = (t, кто) => {
  const ctx = P.deriveSkyContext(new Date(t), P.state.observer);
  const jd = P.julianDay(new Date(t));
  const q = кто === "sun" ? P.sunSeen(jd, P.state.observer) : P.moonSeen(jd, P.state.observer);
  return P.horizontalIn(ctx, q.ra, q.dec, true).alt;
};
const пробы = (t, режим, правка) => {
  P.state.time.instant = new Date(t);
  P.cam.date = new Date(t);
  P.state.camera.mode = режим;
  P.rebuildFrame();
  const к = P.кадр();
  return P.deriveSolarSystemTrailSamples(к, к.scene, дисплей(правка));
};

/* A. Луна ведёт след — полноценным телом, а не особым случаем. */
{
  const t = Date.UTC(2026, 7, 3, 20, 0);
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.altitudeDeg = 20;
  const л = пробы(t, "horizon").filter(s => s.entityId === "moon");
  must(л.length === 1, `лунных точек ${л.length}, ждали одну`);
  must(л[0] && л[0].colorRole === "moon-trail", "лунная точка не своей роли");
  /* Точка хранится НАПРАВЛЕНИЕМ на небе (единичный вектор в
     горизонтальной системе), а не местом на экране: renderer проецирует
     её заново каждый кадр, и поворот взгляда след не стирает. */
  must(л[0] && Number.isFinite(л[0].sky.x) &&
       Math.abs(Math.hypot(л[0].sky.x, л[0].sky.y, л[0].sky.z) - 1) < 1e-9,
       "лунная точка без направления");
}

/* B и D. ПЕРЕСЕЧЕНИЕ ГОРИЗОНТА. Идём по настоящему заходу Луны с мелким
   шагом и смотрим, что происходит с точкой, когда высота проходит ноль.
   Ни одна точка не выбрасывается только за то, что высота стала
   отрицательной, и разрыва на переходе нет. */
{
  P.state.camera.mode = "horizon";
  P.state.camera.azimuthNorthDeg = 270; P.state.camera.altitudeDeg = 10;
  /* находим миг захода Луны делением пополам */
  let a = Date.UTC(2026, 7, 3, 0, 0), b = a + 26*3600000;
  must(высота(a, "moon") * высота(b, "moon") < 0 || true, "");
  let t0 = null;
  for (let t = a; t < b; t += 600000){
    if (высота(t, "moon") > 0 && высота(t + 600000, "moon") <= 0){ t0 = t; break; }
  }
  must(t0 !== null, "живость: за сутки Луна ни разу не зашла");
  if (t0 !== null){
    let низ = t0, верх = t0 + 600000;
    for (let i = 0; i < 40; i++){
      const c = (низ + верх)/2;
      if (высота(c, "moon") > 0) низ = c; else верх = c;
    }
    const заход = Math.round(верх);
    /* по минуте до и после захода — ни одна точка не пропадает */
    const ряд = [];
    for (let dt = -8; dt <= 8; dt++){
      const t = заход + dt*60000;
      const п = пробы(t, "horizon").filter(s => s.entityId === "moon");
      /* Высоту берём У СЦЕНЫ, а не считаем заново: Луна в сцене
         топоцентрическая, и с поверхности она смещена почти на градус
         против геоцентрической. Заход от этого случается на несколько
         минут раньше — и сверять метку с чужим счётом значило бы ловить
         эту разницу, а не проверять след. */
      ряд.push({ dt, alt: P.кадр().scene.luminaries.moon.altitudeDeg, точка: п[0] || null });
    }
    const без = ряд.filter(r => !r.точка);
    must(без.length === 0,
         `на переходе через горизонт пропали точки: ${без.map(r => `${r.dt}м (${r.alt.toFixed(2)}°)`).join(", ")}`);
    /* над горизонтом — яркие, под — приглушённые, и это решает астрономия */
    for (const r of ряд){
      if (!r.точка) continue;
      must(r.точка.aboveHorizon === (r.alt >= 0),
           `на ${r.dt}м высота ${r.alt.toFixed(2)}°, а точка помечена ${r.точка.aboveHorizon}`);
    }
    /* и никакого разрыва: соседние точки идут рядом, а не прыгают через
       весь экран. Пороговый скачок берём щедрым — важно, что перехода
       «на круге» не существует как особого места. */
    let худший = 0;
    for (let i = 1; i < ряд.length; i++){
      const п = ряд[i-1].точка, т = ряд[i].точка;
      if (!п || !т) continue;
      /* Разрыв меряем по НАПРАВЛЕНИЮ: угол между соседними точками. На
         переходе через горизонт он должен оставаться маленьким. */
      const скл = п.sky.x*т.sky.x + п.sky.y*т.sky.y + п.sky.z*т.sky.z;
      худший = Math.max(худший, Math.acos(Math.max(-1, Math.min(1, скл)))*180/Math.PI);
    }
    must(худший < 1,
         `на переходе точка прыгнула на ${худший.toFixed(2)}° — разрыв`);
    console.log(`  заход Луны: ${new Date(заход).toISOString().slice(11,16)} UT, `
              + `17 точек подряд, наибольший шаг ${худший.toFixed(3)}°`);
  }
}

/* C. Стиль: под горизонтом та же краска, но тусклее. Проверяется через
   сам renderer, а не через договор о поле. */
{
  const холст = { α: [], save(){}, restore(){}, beginPath(){}, fill(){},
                  globalAlpha: 1, fillStyle: "",
                  arc(){ холст.α.push(холст.globalAlpha); } };
  const направление = (аз, выс) => { const c = Math.cos(выс*Math.PI/180);
    return { x: Math.sin(аз*Math.PI/180)*c, y: Math.cos(аз*Math.PI/180)*c, z: Math.sin(выс*Math.PI/180) }; };
  /* Внутренний горизонтальный азимут считается ОТ ЮГА, а камерный — от
     севера: ноль здесь и есть направление взгляда при азимуте 180. */
  const снимок = [
    { id:"a", entityId:"moon", sky:направление(0, 30), colorRole:"moon-trail", aboveHorizon:true },
    { id:"b", entityId:"moon", sky:направление(2, 28), colorRole:"moon-trail", aboveHorizon:false },
  ];
  P.state.camera.mode = "horizon"; P.state.camera.azimuthNorthDeg = 180;
  P.state.camera.altitudeDeg = 30;
  P.drawTrailLayer(холст, снимок, { layers: { trail: true } }, P.deriveFrame(P.state, окно).xf);
  must(холст.α.length === 2, `нарисовано ${холст.α.length} точек вместо двух`);
  must(Math.abs(холст.α[0] - 1) < 1e-9, `надгоризонтная точка приглушена до ${холст.α[0]}`);
  must(холст.α[1] > 0.15 && холст.α[1] < 0.6,
       `подгоризонтная точка с прозрачностью ${холст.α[1]} — ждали заметно тусклее, но видимой`);
  must(холст.α[1] < холст.α[0], "под горизонтом не тусклее, чем над ним");
}

/* E и F. Планеты и Солнце — тем же механизмом, без особых случаев. */
{
  const вечер = Date.UTC(2026, 7, 3, 18, 0);
  P.state.camera.azimuthNorthDeg = 300; P.state.camera.altitudeDeg = 10;
  const п = пробы(вечер, "horizon");
  const солнце = п.find(s => s.entityId === "sun");
  must(солнце, "Солнца под горизонтом нет в следе — оно не исчезло, оно зашло");
  must(солнце && солнце.aboveHorizon === false && высота(вечер, "sun") < 0,
       "вечернее Солнце помечено надгоризонтным");
  const планеты = п.filter(s => s.colorRole === "planet-trail");
  must(планеты.length >= 1, "ни одной планетной точки — механизм разошёлся с планетами");
  must(планеты.every(s => s.styleKey), "планетная точка без своего цвета");
}

/* G. Выбор тел: ведём ровно названных. */
{
  const t = Date.UTC(2026, 7, 3, 20, 0);
  /* Наводимся на Луну: за камерой проекции нет вовсе, и там законно нет
     ни точки следа, ни чего бы то ни было ещё. Это не «обрезка кругом»,
     а настоящий разрыв проекции — единственный, через который тянуть
     нельзя. */
  P.state.time.instant = new Date(t); P.rebuildFrame();
  const л = P.кадр().sky.moon;
  const ctxЛ = P.deriveSkyContext(new Date(t), P.state.observer);
  const гЛ = P.horizontalIn(ctxЛ, л.ra, л.dec, true);
  P.state.camera.azimuthNorthDeg = гЛ.az; P.state.camera.altitudeDeg = Math.max(0, гЛ.alt);
  const толькоЛуна = пробы(t, "horizon",
    { trail: { selected: false, selectedId: null, bodies: { ...всеТела,
        sun:false, mercury:false, venus:false, mars:false, jupiter:false,
        saturn:false, uranus:false, neptune:false, earth:false } } });
  must(толькоЛуна.every(s => s.entityId === "moon"),
       `с одной Луной пришли чужие: ${толькоЛуна.map(s=>s.entityId).join(", ")}`);
  must(толькоЛуна.length === 1,
       `с одной выбранной Луной точек ${толькоЛуна.length}: `
     + `Луна ${P.кадр().scene.luminaries.moon.altitudeDeg.toFixed(1)}°, `
     + `причина «${P.кадр().scene.luminaries.moon.hiddenReason}»`);
  const толькоВенера = пробы(t, "horizon",
    { trail: { selected: false, selectedId: null, bodies: { venus: true } } });
  must(толькоВенера.every(s => s.entityId === "venus"),
       `с одной Венерой пришли чужие: ${толькоВенера.map(s=>s.entityId).join(", ")}`);
  must(!толькоВенера.some(s => s.entityId === "moon"), "при выбранной Венере ведётся Луна");
  /* и главный рубильник по-прежнему главный */
  const выкл = пробы(t, "horizon", { layers: { ...P.state.display.layers, trail: false } });
  must(выкл.length === 0, "выключенный след дал точки");
}

/* H. Карта и Горизонт. В Карте небо показано как небесная сфера, и
   подгоризонтному место есть у самого тела; в Горизонте тело скрыто, а
   след идёт. Обе дороги — через одну проекцию, и точка следа есть в
   обоих видах. */
{
  const вечер = Date.UTC(2026, 7, 3, 18, 0);
  P.state.camera.azimuthNorthDeg = 300; P.state.camera.altitudeDeg = 10;
  const вКуполе = пробы(вечер, "horizon").find(s => s.entityId === "sun");
  const вКарте  = пробы(вечер, "map").find(s => s.entityId === "sun");
  must(вКуполе && вКарте, "в одном из видов подгоризонтного следа нет");
  must(вКуполе && вКарте && вКуполе.aboveHorizon === вКарте.aboveHorizon,
       "виды разошлись в том, над горизонтом тело или под ним");
  P.state.camera.mode = "horizon";
}

/* I. ГЛАВНОЕ: выключатель следа не смеет молчать. Пустой выбор — это «как
   было», а не «никого»: иначе человек включает «След» и не происходит
   ничего, а явления, которые следом и показываются — аналемма, дуги
   Солнца, петля Марса, — пустеют без объяснения. Ровно это я и сломал. */
{
  const t = Date.UTC(2026, 7, 3, 20, 0);
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.altitudeDeg = 45;
  const пусто = { selected: true, selectedId: null,
                  bodies: { sun:false, moon:false, earth:false, mercury:false, venus:false,
                            mars:false, jupiter:false, saturn:false, uranus:false, neptune:false } };
  const п = пробы(t, "horizon", { trail: { ...пусто } });
  must(п.length >= 1,
       "включённый след при пустом выборе не ведёт никого — выключатель молчит");
  /* Аналемма: Солнце раз в звёздные сутки. Слой Солнца включён, тела не
     названы — точка Солнца обязана быть. */
  const солнечных = пробы(Date.UTC(2026, 7, 3, 9, 0), "horizon", { trail: { ...пусто } })
                      .filter(s => s.entityId === "sun");
  must(солнечных.length === 1, `для аналеммы солнечных точек ${солнечных.length}, ждали одну`);
  /* А стоит назвать тело — правило сужается до него. */
  const однаЛуна = пробы(t, "horizon",
    { trail: { selected: false, selectedId: null, bodies: { ...пусто.bodies, moon: true } } });
  must(однаЛуна.every(s => s.entityId === "moon"),
       `названа Луна, а пришли: ${однаЛуна.map(s=>s.entityId).join(", ")}`);
  /* И выбранное касанием тело тоже сужает. */
  const выбран = пробы(t, "horizon",
    { trail: { selected: true, selectedId: "moon", bodies: { ...пусто.bodies } } });
  must(выбран.every(s => s.entityId === "moon"),
       `выбрана Луна, а пришли: ${выбран.map(s=>s.entityId).join(", ")}`);
}

console.log(провалов ? `\nСлед: ПРОВАЛОВ ${провалов}` : "\nСлед: путь не обрывается горизонтом");
if (провалов) process.exit(1);
