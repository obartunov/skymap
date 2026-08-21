/* Лаборатория поворота месяца: геометрия учебной Луны.

   Опыт про то, ПОЧЕМУ месяц повёрнут по-разному, и потому все его
   договоры — причинные, а не картиночные. Три ручки независимы: день
   года, широта, элонгация. Меняешь одну — остальные величины обязаны
   стоять; иначе человек, двигая широту, незаметно менял бы фазу и
   объяснение рассыпалось бы.

   Главный физический договор один: ОСВЕЩЁННАЯ СТОРОНА ОБРАЩЕНА К
   СОЛНЦУ. Из него уже следует, что линия рогов почти перпендикулярна
   эклиптике, — но следует, а не задаётся. Никакого экранного угла,
   взятого с потолка, в лаборатории нет, и стенд это стережёт. */
import fs from 'fs';

const html = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
class FakeCtx {
  constructor(){ this.canvas = {}; }
  measureText(){ return { width: 7 }; }
  createRadialGradient(){ return { addColorStop(){} }; }
  createLinearGradient(){ return { addColorStop(){} }; }
}
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse",
                 "rect","fill","stroke","fillRect","fillText","strokeText","clip","translate",
                 "rotate","scale","setTransform","clearRect","drawImage","setLineDash","roundRect"])
  FakeCtx.prototype[m] = function(){};
const mk = (id) => ({ id, dataset:{}, style:{ setProperty(){}, removeProperty(){} },
  value:'', textContent:'', innerHTML:'', children:[], hidden:false, checked:false,
  disabled:false, classList:{ add(){}, remove(){}, toggle(){}, contains(){ return false; } },
  clientWidth:390, clientHeight:780, width:0, height:0, offsetWidth:190, offsetHeight:90,
  addEventListener(){}, removeEventListener(){}, setAttribute(){}, removeAttribute(){},
  getAttribute(){ return null; }, getContext: () => new FakeCtx(), setPointerCapture(){},
  blur(){}, focus(){}, closest(){ return null; }, appendChild(){},
  querySelector(){ return null; }, querySelectorAll(){ return []; },
  getBoundingClientRect: () => ({ left:0, top:0, width:390, height:780, right:390, bottom:780 }) });
const els = {}, cvs = mk('sky');
global.document = { getElementById: id => id === 'sky' ? cvs : (els[id] ||= mk(id)),
  createElement: () => mk('x'), body: mk('body'), documentElement: mk('html'),
  addEventListener(){}, querySelector(){ return null; }, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 3, DeviceOrientationEvent: null, innerWidth: 390, innerHeight: 780 };
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
Object.defineProperty(global, 'isSecureContext', { value: true, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.innerWidth = 390; global.innerHeight = 780;
global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA', 'globalThis.SKYDATA').replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p = { state, cam, setInputViewport, deriveFrame, createEarthObserver,
  лабораторныйКадр, лабораторнаяЛуна, лабораторныйМиг, лабораторноеСостояние,
  solarLon, julianDay, sunSeen, moonPhase, путиОписания, obliq, D2R };`;
new Function(src)();
const P = globalThis.__p, D = P.D2R;
const окно = { w: 1170, h: 2340, cssW: 390, cssH: 780, dpr: 3, topInset: 0, botInset: 0 };
P.setInputViewport(окно);

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };
const между = (a, b) => { let d = ((a - b)*180/Math.PI) % 180;
  if (d > 90) d -= 180; if (d < -90) d += 180; return Math.abs(d); };
const обёртка = (x) => ((x % 360) + 360) % 360;

/* Домашнее состояние человека — нарочно НЕ круглое: если лаборатория его
   тронет, это будет видно. */
const ДОМ = { широта: 43.7364, долгота: 42.6675,
              миг: new Date(Date.UTC(2026, 6, 29, 21, 6)) };
P.state.observer = P.createEarthObserver({ latitudeDeg: ДОМ.широта, longitudeEastDeg: ДОМ.долгота });
P.state.time.instant = ДОМ.миг;
P.state.camera.mode = "horizon"; P.state.camera.zoom = 1;
P.state.camera.altitudeDeg = 15; P.state.camera.azimuthNorthDeg = 270;
const домаДо = JSON.stringify({ obs: P.state.observer, t: +P.state.time.instant,
                                cam: P.state.camera, disp: P.state.display });

const РАВНОДЕНСТВИЕ = Date.UTC(2026, 2, 20, 12, 0);
const СОЛНЦЕСТОЯНИЕ = Date.UTC(2026, 5, 21, 12, 0);
const лаб = (ш, ε, день = РАВНОДЕНСТВИЕ) =>
  P.лабораторныйКадр(P.state, { active: true, selectedDayMs: день,
                                latitudeDeg: ш, elongationDeg: ε }, окно);

/* Углы на экране в точке Луны: местная горизонталь (параллель высоты, а
   НЕ далёкая линия горизонта), направление на Солнце и линия рогов. */
function углы(к){
  const м = к.sky.moon, с = к.sky.sun, л = к.scene.luminaries.moon;
  const в = { x:0, y:0, z:0 };
  к.xf.cameraToHorizontal(к.xf.ofDateToCamera(м.ra, м.dec), в);
  const аз = (Math.atan2(в.x, в.y)/D - 180 + 720) % 360, выс = Math.asin(в.z)/D;
  const напр = (a, h) => { const A = (a + 180)*D, H = h*D, c = Math.cos(H);
    return { x: Math.sin(A)*c, y: Math.cos(A)*c, z: Math.sin(H) }; };
  const пр = (v) => { const o = {x:0,y:0};
    к.xf.project(к.xf.horizontalToCamera(v, {x:0,y:0,z:0}), o); return o; };
  const p0 = пр(напр(аз - 2, выс)), p1 = пр(напр(аз + 2, выс));
  const горизонталь = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  /* Направление на Солнце берём МЕСТНОЕ, а не по прямой через весь
     экран: в четверть и полнолуние Солнце в 90–180° от Луны, и хорда на
     стереографической проекции идёт совсем не туда, куда касательная. А
     светлый край смотрит именно вдоль большого круга. */
  const ед = (ra, dec) => { const a = ra*15*D, d = dec*D, c = Math.cos(d);
    return [c*Math.cos(a), c*Math.sin(a), Math.sin(d)]; };
  const vм = ед(м.ra, м.dec), vс = ед(с.ra, с.dec);
  const скл = vм[0]*vс[0] + vм[1]*vс[1] + vм[2]*vс[2];
  const кас = [0,1,2].map(i => vс[i] - скл*vм[i]);
  const дл = Math.hypot(...кас) || 1;
  const шаг = 1*D;
  const рядом = [0,1,2].map(i => vм[i]*Math.cos(шаг) + кас[i]/дл*Math.sin(шаг));
  const вКамеру = (v) => к.xf.ofDateToCamera(
    ((Math.atan2(v[1], v[0])/D/15) % 24 + 24) % 24,
    Math.asin(Math.max(-1, Math.min(1, v[2])))/D);
  const pм = {x:0,y:0}, pс = {x:0,y:0};
  к.xf.project(вКамеру(vм), pм);
  к.xf.project(вКамеру(рядом), pс);
  const наСолнце = Math.atan2(pс.y - pм.y, pс.x - pм.x);
  const лимб = л.limbAngleScreenRad;
  /* Касательная к эклиптике в точке Луны: сдвиг по долготе на градус при
     нулевой широте — та же эклиптика, что рисует карта. */
  const jd = P.julianDay(к.time.instant);
  const eps = P.obliq((jd - 2451545)/36525);
  const точкаЭкл = (l) => { const lr = l*D;
    const x = Math.cos(lr), y = Math.sin(lr)*Math.cos(eps), z = Math.sin(lr)*Math.sin(eps);
    return { ra: ((Math.atan2(y, x)/D/15) % 24 + 24) % 24, dec: Math.asin(z)/D }; };
  const λ = к.lab.луна.λmoon;
  const q0 = {x:0,y:0}, q1 = {x:0,y:0};
  к.xf.project(к.xf.ofDateToCamera(точкаЭкл(λ - 1).ra, точкаЭкл(λ - 1).dec), q0);
  к.xf.project(к.xf.ofDateToCamera(точкаЭкл(λ + 1).ra, точкаЭкл(λ + 1).dec), q1);
  const эклиптика = Math.atan2(q1.y - q0.y, q1.x - q0.x);
  return { высота: выс, азимут: аз, лимб, горизонталь, наСолнце,
           эклиптикаКГоризонтали: между(эклиптика, горизонталь),
           рогаКЭклиптике: лимб === undefined ? null : между(лимб + Math.PI/2, эклиптика),
           рогаКГоризонтали: лимб === undefined ? null : между(лимб + Math.PI/2, горизонталь),
           светлаяКСолнцу:   лимб === undefined ? null : между(лимб, наСолнце) };
}

/* 1. ГЛАВНЫЙ ФИЗИЧЕСКИЙ ДОГОВОР: светлая сторона смотрит на Солнце. */
{
  let худший = 0, где = "";
  for (const ш of [60, 30, 0, -30, -60])
    for (const ε of [20, 45, 90, 150])
      for (const день of [РАВНОДЕНСТВИЕ, СОЛНЦЕСТОЯНИЕ]){
        const у = углы(лаб(ш, ε, день));
        if (у.светлаяКСолнцу === null) continue;
        if (у.светлаяКСолнцу > худший){ худший = у.светлаяКСолнцу; где = `φ=${ш} ε=${ε}`; }
      }
  must(худший < 2, `светлая сторона отвернулась от Солнца на ${худший.toFixed(2)}° (${где})`);
  console.log(`  ok    светлая сторона смотрит на Солнце (худшее расхождение ${худший.toFixed(2)}°)`);
}

/* 2. ШИРОТА НИ НА ЧТО В НЕБЕ НЕ ВЛИЯЕТ, кроме поворота кадра. Фаза,
      элонгация и долготы обязаны стоять — это и есть причина опыта. */
{
  const мера = (ш) => { const к = лаб(ш, 20);
    return { k: к.sky.moon.k, λs: к.lab.луна.λsun, λm: к.lab.луна.λmoon,
             миг: +к.time.instant }; };
  const э = мера(43.7364);
  let худшийK = 0;
  for (const ш of [90, 60, 30, 0, -30, -60, -90]){
    const м = мера(ш);
    худшийK = Math.max(худшийK, Math.abs(м.k - э.k));
    must(Math.abs(м.λs - э.λs) < 1e-9 && Math.abs(м.λm - э.λm) < 1e-9,
         `на широте ${ш} поехали долготы: λ☉ ${м.λs} против ${э.λs}`);
    must(м.миг === э.миг, `на широте ${ш} поехал миг опыта`);
  }
  must(худшийK < 1e-12, `фаза зависит от широты: расхождение ${худшийK}`);
  console.log(`  ok    широта не трогает ни фазу, ни долготы, ни миг`);
}

/* 3. ЭЛОНГАЦИЯ: только она меняет фазу, и та растёт от новолуния к
      полнолунию. Приближение (1 − cos ε)/2 годится для проверки порядка. */
{
  let прошлая = -1;
  for (const ε of [0, 20, 45, 90, 135, 180]){
    const к = лаб(43.7364, ε);
    const k = к.sky.moon.k, ждём = (1 - Math.cos(ε*D))/2;
    must(k > прошлая, `фаза не растёт: при ε=${ε} k=${k.toFixed(4)}`);
    must(Math.abs(k - ждём) < 0.01, `при ε=${ε} k=${k.toFixed(4)}, а по приближению ${ждём.toFixed(4)}`);
    must(Math.abs(обёртка(к.lab.луна.λmoon - к.lab.луна.λsun) - обёртка(ε)) < 1e-9,
         `элонгация не сохранилась при ε=${ε}`);
    прошлая = k;
  }
  console.log("  ok    фаза растёт с элонгацией и совпадает с приближением");
}

/* 4. ОБЁРТКА ДОЛГОТЫ: λ☉ около 350° и ε=20° обязаны дать λ☾ около 10°, а
      не 370. Место, где легко получить месяц, улетевший за край года. */
{
  const конецГода = Date.UTC(2026, 2, 11, 12, 0);      // λ☉ ≈ 350°
  const к = лаб(43.7364, 20, конецГода);
  const λs = к.lab.луна.λsun, λm = к.lab.луна.λmoon;
  must(λs > 340 && λs < 360, `подобрали не тот день: λ☉ = ${λs.toFixed(1)}`);
  must(λm >= 0 && λm < 360, `λ☾ вышла за круг: ${λm}`);
  must(Math.abs(обёртка(λm - λs) - 20) < 1e-9, `обёртка сломала элонгацию`);
  console.log(`  ok    обёртка: λ☉ ${λs.toFixed(1)}° + 20° → λ☾ ${λm.toFixed(1)}°`);
}

/* 5. АНАЛЕММА как выбор дня: мгновения выборок не зависят от широты,
      значит календарь можно снять один раз при входе. */
{
  const выборки = (ш) => P.путиОписания("sun.analemma", {
    observer: P.createEarthObserver({ latitudeDeg: ш, longitudeEastDeg: ДОМ.долгота }),
    instant: new Date(РАВНОДЕНСТВИЕ) })[0].trace.samples;
  const a = выборки(43.7364), b = выборки(0), c = выборки(-60);
  must(a.length === 365 || a.length === 366, `выборок ${a.length}`);
  must(a.length === b.length && a.length === c.length, "число выборок зависит от широты");
  must(a.every((s, i) => s.parameter === b[i].parameter && s.parameter === c[i].parameter),
       "мгновения выборок зависят от широты — календарь пришлось бы пересчитывать");
  must(a.some((s, i) => Math.abs(s.position.altitude - b[i].position.altitude) > 1),
       "положения на аналемме НЕ зависят от широты — так не бывает");
  console.log(`  ok    аналемма: ${a.length} дней, мгновения от широты не зависят`);
}

/* 6. ДЕНЬ И ЧАС: аналемма выбирает день, сцена показывает тот же день в
      18 часов местного среднего. Это два разных мгновения одного дня, и
      расходятся они на четверть градуса по эклиптике. */
{
  const к = лаб(43.7364, 20);
  const сдвиг = (ДОМ.долгота/360)*86400000;
  const местный = new Date(+к.time.instant + сдвиг);
  must(местный.getUTCHours() === 18 && местный.getUTCMinutes() === 0,
       `час опыта ${местный.getUTCHours()}:${местный.getUTCMinutes()} местного среднего, а не 18:00`);
  const деньАналеммы = new Date(РАВНОДЕНСТВИЕ + сдвиг).getUTCDate();
  must(местный.getUTCDate() === деньАналеммы, "сцена показывает не тот день, что выбран на аналемме");
  /* Сравниваем с ПОЛДНЕМ ТОГО ЖЕ местного дня — с тем часом, в который
     снята аналемма, — а не с произвольным мигом, которым день задан. */
  const полденьLMT = P.лабораторныйМиг(P.state.observer, РАВНОДЕНСТВИЕ, 12);
  let Δλ = P.solarLon(к.time.instant) - P.solarLon(полденьLMT);
  while (Δλ > 180) Δλ -= 360;
  while (Δλ < -180) Δλ += 360;      // через границу года разность идёт кругом
  must(Math.abs(Δλ) > 0.2 && Math.abs(Δλ) < 0.3,
       `полдень и вечер разошлись на ${Δλ.toFixed(3)}° — не похоже на шесть часов`);
  console.log(`  ok    день с аналеммы, час 18:00 местного среднего (Δλ = ${Δλ.toFixed(3)}°)`);
}

/* 7. СОСТОЯНИЕ ЧЕЛОВЕКА НЕ ТРОНУТО. Лаборатория не сохраняет и не
      восстанавливает — она вообще не пишет в чужое состояние. */
{
  for (const ш of [90, 0, -90]) for (const ε of [0, 90, 180]) лаб(ш, ε, СОЛНЦЕСТОЯНИЕ);
  const домаПосле = JSON.stringify({ obs: P.state.observer, t: +P.state.time.instant,
                                     cam: P.state.camera, disp: P.state.display });
  must(домаПосле === домаДо, "лаборатория изменила состояние человека");
  console.log("  ok    состояние человека после опытов побитно прежнее");
}

/* 8. ПОЛЮСА И КРАЙНИЕ ФАЗЫ: всё конечно, ничего не рушится. У новолуния
      и полнолуния линия рогов вырождена — это не повод для NaN. */
{
  for (const ш of [90, -90]) for (const ε of [0, 180]){
    const к = лаб(ш, ε);
    const м = к.sky.moon;
    must([м.ra, м.dec, м.k, м.chi, м.alt].every(Number.isFinite),
         `φ=${ш} ε=${ε}: в геометрии Луны не-число`);
  }
  console.log("  ok    полюса и крайние фазы дают конечные величины");
}

/* 9. РЕФРАКЦИЯ в лаборатории выключена своим договором, а переключатель
      человека не тронут: опыт про наклон эклиптики, и подъём воздухом
      добавлял бы полградуса шума в измеряемый угол. */
{
  const было = P.state.display.refraction;
  const к = лаб(43.7364, 20);
  must(к.lab.состояние.display.refraction === false, "в лаборатории осталась рефракция");
  must(P.state.display.refraction === было, "лаборатория переставила переключатель человека");
  console.log("  ok    лабораторная геометрия без рефракции, переключатель человека цел");
}

/* 10. ГДЕ СЕРП ЛОЖИТСЯ. Ответ «на экваторе» — упрощение, и лаборатория
      его опровергает. Ищем широту, где линия рогов ближе всего к
      горизонтали, перебором по всей шкале, и сравниваем НЕ с числом из
      головы, а с наклоном земной оси, каким его знает сама модель.

      Выходит так: серп ложится там, где эклиптика встаёт перпендикулярно
      горизонту, и на равноденствиях это широта, равная наклону оси, со
      знаком по равноденствию. На солнцестояниях — экватор. Наклон оси мы
      сюда не подставляли: он получился из опыта. */
const наклон = (миг) => P.obliq((P.julianDay(миг) - 2451545)/36525)/D;
const лодка = (день, ε = 20) => {
    let лучш = null;
    const шаг = (ш) => {
      const к = лаб(ш, ε, день), у = углы(к);
      if (к.sky.moon.alt <= 0 || у.рогаКГоризонтали === null) return null;
      return { ш, угол: у.рогаКГоризонтали, эклГор: у.эклиптикаКГоризонтали };
    };
    for (let ш = -90; ш <= 90; ш += 1){ const r = шаг(ш);
      if (r && (!лучш || r.угол < лучш.угол)) лучш = r; }
    for (let ш = лучш.ш - 1; ш <= лучш.ш + 1; ш += 0.05){ const r = шаг(ш);
      if (r && r.угол < лучш.угол) лучш = r; }
  return лучш;
};
{
  const март = лодка(РАВНОДЕНСТВИЕ);
  const сент = лодка(Date.UTC(2026, 8, 23, 12, 0));
  const июнь = лодка(Date.UTC(2026, 5, 21, 12, 0));
  const ε = наклон(new Date(РАВНОДЕНСТВИЕ));
  must(март.угол < 0.5, `у мартовского равноденствия серп не ложится: ${март.угол.toFixed(2)}°`);
  must(Math.abs(март.ш - ε) < 0.5,
       `широта лодочки в марте ${март.ш.toFixed(2)}°, наклон оси ${ε.toFixed(2)}°`);
  must(Math.abs(сент.ш + ε) < 0.5,
       `в сентябре ${сент.ш.toFixed(2)}°, а зеркально марту было бы ${(-ε).toFixed(2)}°`);
  must(Math.abs(июнь.ш) < 1,
       `на солнцестоянии лодочка не на экваторе, а на ${июнь.ш.toFixed(2)}°`);
  must(Math.abs(март.эклГор - 90) < 1,
       `там, где серп лёг, эклиптика стоит к горизонту под ${март.эклГор.toFixed(1)}°`);
  /* И контрпример: на экваторе в марте серп НЕ лежит. */
  const экв = углы(лаб(0, 20, РАВНОДЕНСТВИЕ));
  must(экв.рогаКГоризонтали > 10,
       `на экваторе рога всего ${экв.рогаКГоризонтали.toFixed(1)}° к горизонту — упрощение вдруг верно?`);
  console.log(`  ok    серп ложится на ${март.ш.toFixed(2)}° в марте и на ${сент.ш.toFixed(2)}° в сентябре `
            + `(наклон оси ${ε.toFixed(2)}°), на экваторе рога под ${экв.рогаКГоризонтали.toFixed(1)}°`);
}

/* 11. ПОЧЕМУ СЕРП ЛОЖИТСЯ — и почему элонгация тут ни при чём.

      Догадка @yoda, проверяем её числом: серп ложится не «около Луны»,
      а тогда, когда ЗЕНИТ НАБЛЮДАТЕЛЯ ЛЕЖИТ НА ЭКЛИПТИКЕ. Большой круг,
      проходящий через зенит, вертикален В КАЖДОЙ своей точке — значит
      Луне довольно быть где угодно на эклиптике, и широта лодочки не
      может зависеть от элонгации.

      Этот договор вообще не знает про Луну: ищем широту по одному
      условию «эклиптическая широта зенита равна нулю» и сверяем её с
      той, что раньше нашлась ПО ЛУНЕ. */
{
  const бетаЗенита = (день, ш) => {
    const наб = P.createEarthObserver({ latitudeDeg: ш, longitudeEastDeg: ДОМ.долгота });
    const миг = P.лабораторныйМиг(наб, день);
    const к = P.deriveFrame({ ...P.state, observer: наб,
                              time: { ...P.state.time, instant: миг } }, окно);
    const eps = P.obliq((P.julianDay(миг) - 2451545)/36525);
    const ra = к.observerFrame.st*15*D, dec = ш*D;   // зенит: δ = широта, α = звёздное время
    const y = Math.cos(dec)*Math.sin(ra), z = Math.sin(dec);
    return Math.asin(Math.max(-1, Math.min(1, -y*Math.sin(eps) + z*Math.cos(eps))))/D;
  };
  const зенитНаЭклиптике = (день) => {
    let лучш = null;
    for (let ш = -90; ш <= 90; ш += 1){
      const б = Math.abs(бетаЗенита(день, ш));
      if (!лучш || б < лучш.б) лучш = { ш, б };
    }
    for (let ш = лучш.ш - 1; ш <= лучш.ш + 1; ш += 0.05){
      const б = Math.abs(бетаЗенита(день, ш));
      if (б < лучш.б) лучш = { ш, б };
    }
    return лучш;
  };
  const дни = [["март", РАВНОДЕНСТВИЕ], ["сентябрь", Date.UTC(2026, 8, 23, 12, 0)],
               ["июнь", Date.UTC(2026, 5, 21, 12, 0)], ["декабрь", Date.UTC(2026, 11, 21, 12, 0)]];
  const найдено = [];
  for (const [имя, день] of дни){
    const з = зенитНаЭклиптике(день);
    must(з.б < 0.1, `${имя}: зенит не ложится на эклиптику, лучшее ${з.б.toFixed(3)}°`);
    const поЛуне = лодка(день);
    must(Math.abs(з.ш - поЛуне.ш) < 0.5,
         `${имя}: по зениту ${з.ш.toFixed(2)}°, по Луне ${поЛуне.ш.toFixed(2)}° — расходятся`);
    найдено.push(`${имя} ${з.ш.toFixed(2)}°`);
  }
  /* И то, ради чего договор: широта не зависит от элонгации. Проверяем
     на Луне — четыре разные фазы дают одну и ту же широту, ту самую, где
     зенит лежит на эклиптике. */
  const эталон = зенитНаЭклиптике(РАВНОДЕНСТВИЕ).ш;
  for (const ε of [10, 20, 30, 45]){
    const л = лодка(РАВНОДЕНСТВИЕ, ε);
    must(Math.abs(л.ш - эталон) < 0.5,
         `при ε=${ε}° лодочка на ${л.ш.toFixed(2)}°, а зенит на эклиптике при ${эталон.toFixed(2)}°`);
  }
  console.log(`  ok    серп ложится там, где зенит лежит на эклиптике (${найдено.join(", ")}), `
            + `и это не зависит от элонгации`);
}

console.log(`\nЛаборатория месяца: ${провалов ? "ПРОВАЛОВ " + провалов : "договоры держатся"}`);
process.exit(провалов ? 1 : 0);
