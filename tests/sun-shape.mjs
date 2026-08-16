/* Овальное Солнце: форма диска от дифференциальной рефракции.

   Круглое тело у горизонта видно приплюснутым — нижний край поднят
   воздухом сильнее верхнего. Стенд проверяет ТРИ разные вещи, и путать
   их нельзя:

     1) сцена считает сжатие из тех же поднятых точек, а не из своей
        формулы (числа сверены с независимым расчётом по модели);
     2) вне области применимости модели сжатия НЕТ — там прежний круг,
        а не сглаженная неправда;
     3) на холсте диск действительно вытянут поперёк вертикали, а не
        по осям экрана.

   Третье важно отдельно: локальная вертикаль на экране вертикальна не
   всегда, и мерить габаритом по осям — тихо неверно. */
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
src += `\nglobalThis.__p={state,cam,setInputViewport,rebuildFrame,deriveFrame,кадр:()=>frame,
  ofDateToCamera,createEarthObserver,createMoonObserver,drawSunLayer,drawSunMarkerLayer,рефракцияГрад,D2R};`;
new Function(src)();
const P = globalThis.__p;
const D2R = P.D2R;
P.setInputViewport({ w:1170, h:2340, cssW:390, cssH:780, dpr:3, topInset:0, botInset:0 });

let провалов = 0;
const must = (c, m) => { if (!c){ console.error("  ПРОВАЛ " + m); провалов++; } };

const окно = { w:1170, h:2340, cssW:390, cssH:780, dpr:3, topInset:0, botInset:0 };
P.state.camera.fieldOfViewDeg = 12;

/* Кадр, в котором Солнце стоит на заданной ИСТИННОЙ высоте центра.
   Миг ищется делением пополам по самой карте, а не берётся числом:
   число пришлось бы подгонять под каждую правку эфемерид. */
const наВысоте = (цель, режим) => {
  P.state.observer = P.createEarthObserver({ latitudeDeg: 55.75, longitudeEastDeg: 37.62 });
  P.cam.lat = 55.75; P.cam.longitudeEastDeg = 37.62;
  P.state.camera.mode = режим;
  const высота = (мс) => { P.state.time.instant = new Date(мс);
                           return P.deriveFrame(P.state, окно).sky.sun.alt; };
  /* закат 3 августа в Москве: между 15 и 20 UT высота проходит цель */
  let a = Date.UTC(2026,7,3,15,0), b = Date.UTC(2026,7,3,20,0);
  must(высота(a) > цель && высота(b) < цель, `вилка не годится для ${цель}°`);
  for (let i = 0; i < 60; i++){
    const c = (a + b)/2;
    if (высота(c) > цель) a = c; else b = c;
  }
  P.state.time.instant = new Date((a + b)/2);
  /* навести камеру на Солнце: внутренний азимут горизонта считается от
     юга, камерный — от севера, отсюда поворот на 180° */
  let к = P.deriveFrame(P.state, окно);
  const g = {x:0,y:0,z:0};
  к.xf.cameraToHorizontal(к.xf.ofDateToCamera(к.sky.sun.ra, к.sky.sun.dec), g);
  P.state.camera.altitudeDeg = к.sky.sun.alt;
  P.state.camera.azimuthNorthDeg = (Math.atan2(g.x, g.y)/D2R - 180 + 720) % 360;
  return P.deriveFrame(P.state, окно);
};

/* Независимая мерка: сжатие ПО МОДЕЛИ, без единой строки из сцены.
   Тождество: видимая высота каждой точки равна h + R(h), поэтому
   видимый вертикальный поперечник = истинный − [R(низ) − R(верх)]. */
const сжатиеПоМодели = (hЦентра, rГрад) => {
  const в = hЦентра + rГрад + P.рефракцияГрад(hЦентра + rГрад);
  const н = hЦентра - rГрад + P.рефракцияГрад(hЦентра - rГрад);
  return (в - н)/(2*rГрад);
};

/* 1. ЧИСТАЯ ОБЛАСТЬ: весь диск выше предела модели. Карта, а не
      Горизонт: в Горизонте Солнце с истинной высотой −0.7° сцена
      прячет целиком (правило «зашло — значит пусто» старше этой
      главы), и проверять там было бы нечего. */
{
  const к = наВысоте(-0.7, "map");
  const s = к.sky.sun, сц = к.scene.luminaries.sun;
  const ждём = сжатиеПоМодели(s.alt, s.angRadiusDeg);
  must(сц.glyph === "disc", `в Карте Солнце на ${s.alt.toFixed(3)}° дало «${сц.glyph}»`);
  must(Math.abs(сц.verticalScaleView - ждём) < 5e-4,
       `сжатие ${сц.verticalScaleView.toFixed(5)}, модель даёт ${ждём.toFixed(5)}`);
  must(сц.verticalScaleView > 0.80 && сц.verticalScaleView < 0.86,
       `сжатие вне ожидаемого около 0.83: ${сц.verticalScaleView.toFixed(5)}`);
  must(сц.centerOffsetView !== 0,
       "центр эллипса совпал с видимым центром — асимметрия краёв потеряна");
  must(Math.abs(сц.centerOffsetView) < 0.05,
       `смещение центра ${сц.centerOffsetView} — это уже не асимметрия, а ошибка`);
  console.log(`  чистая область: h=${s.alt.toFixed(3)}° → сжатие ${сц.verticalScaleView.toFixed(4)}`
              + ` (модель ${ждём.toFixed(4)}), смещение ${сц.centerOffsetView.toExponential(2)}`);
}

/* 2. ВЫШЕ — СЛАБЕЕ. Не абсолютное число, а порядок: рефракция убывает
      с высотой, и форма обязана идти следом. */
{
  const низко = наВысоте(-0.7, "map").scene.luminaries.sun.verticalScaleView;
  const выше  = наВысоте(1, "map").scene.luminaries.sun.verticalScaleView;
  const высоко= наВысоте(10, "map").scene.luminaries.sun.verticalScaleView;
  must(низко < выше && выше < высоко && высоко <= 1,
       `сжатие не убывает с высотой: ${низко}, ${выше}, ${высоко}`);
  must(выше > 0.88 && выше < 0.92, `на +1° ждали около 0.90, вышло ${выше.toFixed(4)}`);
  console.log(`  выше — слабее: −0.7° ${низко.toFixed(4)}, +1° ${выше.toFixed(4)}, +10° ${высоко.toFixed(4)}`);
}

/* 3. ВНЕ ОБЛАСТИ МОДЕЛИ — ПРЕЖНИЙ КРУГ. Это главная проверка главы.
      При стандартном восходе (центр −0.8333°) нижний край диска ниже
      −1°, там поправка живёт продолжением показа, и продолжение даёт
      качественно неверную форму. Ложных 17% быть не должно: ровно
      единица, а не «почти». */
{
  const к = наВысоте(-0.8333, "map");
  const s = к.sky.sun, сц = к.scene.luminaries.sun;
  must(s.alt - s.angRadiusDeg < -1,
       `проба не годится: нижний край ${(s.alt - s.angRadiusDeg).toFixed(3)}° ещё в области`);
  must(сц.verticalScaleView === 1 && сц.centerOffsetView === 0 && сц.upScreenRad === 0,
       `вне области модели сцена всё же деформировала диск: ${сц.verticalScaleView}`);
  console.log(`  вне области: центр ${s.alt.toFixed(4)}°, низ ${(s.alt - s.angRadiusDeg).toFixed(4)}° → круг`);
}

/* 4. ПОКАЗ ВЫКЛЮЧЕН — КРУГ. Атмосфера на месте, но карта показывает
      геометрию; формы быть не должно. */
{
  P.state.display.refraction = false;
  const сц = наВысоте(-0.7, "map").scene.luminaries.sun;
  must(сц.verticalScaleView === 1 && сц.centerOffsetView === 0 && сц.upScreenRad === 0,
       `ГЕО, а диск деформирован: ${сц.verticalScaleView}`);
  P.state.display.refraction = true;
  console.log("  показ выключен: круг");
}

/* 5. БЕЗ ВОЗДУХА — КРУГ. На Луне сжимать нечем. */
{
  P.state.observer = P.createMoonObserver({ latitudeDeg: 8.5, longitudeEastDeg: 31.4 });
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const к = P.deriveFrame(P.state, окно);
  must(к.flat.refract === false, "на Луне кадр считает воздух");
  const сц = к.scene.luminaries.sun;
  must(сц.verticalScaleView === 1 && сц.centerOffsetView === 0,
       `без воздуха диск деформирован: ${сц.verticalScaleView}`);
  console.log("  без воздуха: круг");
}

/* 6. ХОЛСТ. Меряем не габарит по осям экрана, а размер ВДОЛЬ локальной
      вертикали и поперёк неё — габарит при наклонённой вертикали лжёт
      тихо. Полуось эллипса вдоль направления d равна
      hypot(rx·(e1·d), ry·(e2·d)), где e1 — ось поворота. */
{
  const журнал = () => { const о = []; return { о,
    save(){}, restore(){}, beginPath(){}, fill(){}, stroke(){},
    arc(x,y,r){ о.push({вид:"arc", x, y, rx:r, ry:r, rot:0}); },
    ellipse(x,y,rx,ry,rot){ о.push({вид:"ellipse", x, y, rx, ry, rot}); },
    set globalAlpha(v){}, get globalAlpha(){ return 1; },
    fillStyle:'', strokeStyle:'', lineWidth:0 }; };
  const полуось = (ф, d) => {
    const e1 = [Math.cos(ф.rot), Math.sin(ф.rot)], e2 = [-e1[1], e1[0]];
    return Math.hypot(ф.rx*(e1[0]*d[0] + e1[1]*d[1]), ф.ry*(e2[0]*d[0] + e2[1]*d[1]));
  };
  P.state.observer = P.createEarthObserver({ latitudeDeg: 55.75, longitudeEastDeg: 37.62 });
  const к = наВысоте(-0.7, "map");
  const сц = к.scene.luminaries.sun;
  /* С SUN-SCALE слой Солнца рисует ТЕЛО и только тело: знак ушёл в свой
     слой поверх земли. Поэтому команда здесь одна. */
  const ж = журнал(); P.drawSunLayer(ж, сц, P.state.display);
  must(ж.о.length === 1 && ж.о[0].вид === "ellipse",
       `в ВИД нарисовано ${ж.о.map(ф=>ф.вид).join(",") || "ничего"}, а ждали один овал`);
  const диск = ж.о[0];
  const вверх = [Math.cos(сц.upScreenRad), Math.sin(сц.upScreenRad)];
  const поперёк = [-вверх[1], вверх[0]];
  const вдоль = полуось(диск, вверх), вбок = полуось(диск, поперёк);
  must(Math.abs(вдоль/вбок - сц.verticalScaleView) < 1e-9,
       `на холсте отношение ${(вдоль/вбок).toFixed(5)}, а сцена обещала ${сц.verticalScaleView.toFixed(5)}`);
  must(вдоль < вбок - 1, `диск не сплющен: вдоль ${вдоль.toFixed(2)}px, поперёк ${вбок.toFixed(2)}px`);
  must(Math.abs(вбок - сц.bodyRadiusPx) < 1e-9,
       `поперечник тела ${вбок.toFixed(3)} вместо обещанных ${сц.bodyRadiusPx.toFixed(3)}`);
  /* знак: круглый, отдельной командой, вокруг видимого центра */
  const жЗ = журнал(); P.drawSunMarkerLayer(жЗ, сц, P.state.display);
  if (сц.markerAlpha > 0.004){
    must(жЗ.о.length === 1 && жЗ.о[0].вид === "arc",
         `знак нарисован как ${жЗ.о.map(ф=>ф.вид).join(",") || "ничего"}`);
    must(жЗ.о[0].x === сц.screen.x && жЗ.о[0].y === сц.screen.y,
         "знак уехал от места сцены");
  } else must(жЗ.о.length === 0, "погасший знак всё же нарисован");
  const сдвиг = Math.hypot(диск.x - сц.screen.x, диск.y - сц.screen.y);
  must(сдвиг > 0 && сдвиг < сц.bodyRadiusPx*0.05,
       `центр эллипса сдвинут на ${сдвиг.toFixed(3)}px — это не асимметрия краёв`);
  console.log(`  холст ВИД: вдоль вертикали ${вдоль.toFixed(2)}px, поперёк ${вбок.toFixed(2)}px,`
              + ` отношение ${(вдоль/вбок).toFixed(4)}`);

  /* тот же миг в ГЕО: круг, и команды прежние — arc, не овал */
  P.state.display.refraction = false;
  const кГ = наВысоте(-0.7, "map");
  const сцГ = кГ.scene.luminaries.sun;
  const жГ = журнал(); P.drawSunLayer(жГ, сцГ, P.state.display);
  P.state.display.refraction = true;
  must(жГ.о.length === 1 && жГ.о[0].вид === "arc",
       `в ГЕО нарисовано ${жГ.о.map(ф=>ф.вид).join(",")}, а ждали одну дугу`);
  const дГ = жГ.о[0];
  must(полуось(дГ, вверх) === полуось(дГ, поперёк),
       "в ГЕО диск не круглый");
  must(дГ.x === сцГ.screen.x && дГ.y === сцГ.screen.y,
       "в ГЕО центр диска уехал от места сцены");
  console.log(`  холст ГЕО: круг радиусом ${дГ.rx.toFixed(2)}px в точке сцены`);
}


/* 7. ГОРИЗОНТ: ВИДНА ЧАСТЬ — ЗНАЧИТ РИСУЕМ. REFRACTION-HORIZON-CULL.
      Прежде Горизонт прятал Солнце по ИСТИННОЙ высоте центра, и от
      объявленного восхода до появления диска проходило семь минут в
      Москве и восемнадцать в Мурманске. Теперь участие в рисовании
      решает видимый ВЕРХНИЙ КРАЙ диска. */
{
  const порогПоМодели = (r) => {
    /* при какой истинной высоте центра видимый верхний край на нуле */
    let a = -1.5, b = 0;
    for (let i = 0; i < 60; i++){
      const c = (a+b)/2, h = c + r;
      if (h + P.рефракцияГрад(h) < 0) a = c; else b = c;
    }
    return (a+b)/2;
  };
  const к0 = наВысоте(-0.6, "horizon");
  const r = к0.sky.sun.angRadiusDeg;
  const порог = порогПоМодели(r);
  must(порог < -0.83 && порог > -0.85,
       `порог видимости по модели ${порог.toFixed(4)}° — ждали около −0.84°`);

  /* центр под горизонтом, край поднят — Солнце обязано быть на сцене */
  const к = наВысоте(-0.6, "horizon");
  const s = к.sky.sun, сц = к.scene.luminaries.sun;
  must(s.up === false && s.alt < 0, `проба не годится: Солнце уже взошло (${s.alt}°)`);
  must(сц.glyph === "disc" && сц.screen,
       `центр на ${s.alt.toFixed(3)}°, край видим, а сцена дала «${сц.glyph}»`);
  /* и оно нарисовано ВЫШЕ линии горизонта: верхний край знака над ней */
  const о = {x:0,y:0,z:0}, p = {x:0,y:0}, g = {x:0,y:0,z:0};
  к.xf.cameraToHorizontal(к.xf.ofDateToCamera(s.ra, s.dec), g);
  const ρ = Math.hypot(g.x, g.y);
  к.xf.horizontalToCamera({x: g.x/ρ, y: g.y/ρ, z: 0}, о); к.xf.project(о, p);
  const yГоризонта = p.y;
  /* без screen мерить нечего — это уже сказано выше; стенд обязан
     доложить, а не упасть с TypeError на красной пробе */
  const верхЗнака = сц.screen ? сц.screen.y - сц.glyphRadiusPx*сц.verticalScaleView : null;
  must(верхЗнака !== null && верхЗнака < yГоризонта,
       `знак Солнца не поднялся над линией горизонта: ${верхЗнака} против ${yГоризонта.toFixed(1)}`);

  /* глубже порога — по-прежнему пусто, и причина названа */
  const глубоко = наВысоте(-1.2, "horizon").scene.luminaries.sun;
  must(глубоко.glyph === "hidden" && глубоко.hiddenReason === "below-horizon",
       `на −1.2° сцена дала «${глубоко.glyph}»`);

  /* Луна НЕ мигрирует: у неё прежнее правило по истинной высоте */
  const лун = наВысоте(-0.6, "horizon");
  const мЛуна = лун.sky.moon;
  const сцЛуна = лун.scene.luminaries.moon;
  must(мЛуна.up === (сцЛуна.glyph !== "hidden"),
       `Луна поехала за Солнцем: up=${мЛуна.up}, glyph=${сцЛуна.glyph}`);
  console.log(`  горизонт: порог по модели ${порог.toFixed(4)}°, на −0.6° центр под горизонтом`
            + ` (up=${s.up}), а диск нарисован; на −1.2° пусто; Луна по прежнему правилу`);
}

if (провалов){ console.error(`\nПРОВАЛОВ: ${провалов}`); process.exit(1); }
console.log("sun-shape: ok");
