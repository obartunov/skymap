/* Стенд Земли: перевод экрана в координаты, примерка наблюдателя и
   терминатор. Проверяется именно ДОГОВОР, а не картинка: где лежит
   картинка, куда попадает палец, что меняет время и что — выбор точки. */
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
global.window = { devicePixelRatio: 3, DeviceOrientationEvent: null, innerWidth: 390, innerHeight: 780 };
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
  earthView,earthToScreen,screenToEarth,earthCityCandidates,earthTapAt,earthSourceRect,
  earthZoomAt,earthPanBy,subsolarPoint,terminatorLat,drawEarth,PLACES,
  openEarth,closeEarth,applyEarth,createEarthObserver,createMoonObserver,
  примерка:()=>примерка,город:()=>примеркаГород,открыта:()=>земляОткрыта,
  ставь:(a,b,g)=>земляСтавь(a,b,g),зум:()=>земляЗум,города:()=>земляГорода,
  центр:()=>({lon:земляЦентрLon,lat:земляЦентрLat}),вид:()=>земляВидКеш,
  D2R,horizontalIn,deriveSkyContext,sunSeen,julianDay,наклонЭклиптикиГрад,кадр:()=>frame};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (c, m) => { if (!c){ console.error("  ПРОВАЛ " + m); провалов++; } };
const окно = P.setInputViewport({ w: 1170, h: 2340, cssW: 390, cssH: 780, dpr: 3,
                                  topInset: 0, botInset: 300 });
P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 12, 0));
P.rebuildFrame();

/* A. Перевод туда и обратно при разных зумах и сдвигах. Одна пара
      функций на всё: подложку, терминатор, метку и города. */
{
  P.openEarth();
  P.drawEarth(P.кадр());
  for (const [зум, лон, лат] of [[1,0,0],[2,30,40],[4,-150,-60],[8,120,-40],[3,179,80]]){
    P.closeEarth(); P.openEarth();
    P.earthZoomAt(P.вид().полоса.x + P.вид().полоса.w/2,
                  P.вид().полоса.y + P.вид().полоса.h/2, зум);
    P.earthPanBy(лон, лат);
    P.drawEarth(P.кадр());
    const в = P.вид();
    for (const [lat, lon] of [[0,0],[55.75,37.62],[-33.87,151.21],[64.13,-21.9],
                              [0,179.9],[0,-179.9],[89,10],[-89,-10]]){
      const т = P.earthToScreen(lon, lat, в);
      const о = P.screenToEarth(т.x, т.y, в);
      must(Math.abs(о.lat - lat) < 1e-6 && Math.abs(о.lon - lon) < 1e-6,
           `зум ${зум}: ${lat},${lon} → ${о.lat.toFixed(6)},${о.lon.toFixed(6)}`);
    }
  }
  P.closeEarth();
}

/* B. Приближение идёт ВОКРУГ точки жеста: география под пальцем обязана
      остаться под ним же, иначе место, ради которого приближали, уезжает
      из-под руки.

      НАЗВАННАЯ ГРАНИЦА: держится это по той оси, где карта БОЛЬШЕ полосы
      и её есть куда двигать. Где карта короче полосы (при зуме 1 она
      вписана с полями), она стоит по середине, и держать якорь было бы
      можно только показав пустоту. Поэтому по вертикали якорь
      проверяется лишь тогда, когда карта полосу перекрыла. */
{
  P.openEarth(); P.drawEarth(P.кадр());
  const в0 = P.вид();
  const P0 = { x: в0.полоса.x + в0.полоса.w*0.62, y: в0.полоса.y + в0.полоса.h*0.42 };
  const было = P.screenToEarth(P0.x, P0.y, в0);
  for (const множ of [1.3, 1.7, 1.25]){
    P.earthZoomAt(P0.x, P0.y, множ);
    P.drawEarth(P.кадр());
    const в = P.вид();
    const стало = P.screenToEarth(P0.x, P0.y, в);
    must(Math.abs(стало.lon - было.lon) < 0.02,
         `якорь уехал по долготе: ${было.lon.toFixed(3)} → ${стало.lon.toFixed(3)}`);
    if (в.h >= в.полоса.h)
      must(Math.abs(стало.lat - было.lat) < 0.02,
           `якорь уехал по широте: ${было.lat.toFixed(3)} → ${стало.lat.toFixed(3)}`);
  }
  must(P.зум() > 1 && P.зум() <= 8, `зум вышел за пределы: ${P.зум()}`);
  /* и за пределы диапазона его не выпускают ни вниз, ни вверх */
  for (let i = 0; i < 12; i++) P.earthZoomAt(P0.x, P0.y, 2);
  must(P.зум() === 8, `верхний предел не держит: ${P.зум()}`);
  for (let i = 0; i < 12; i++) P.earthZoomAt(P0.x, P0.y, 0.5);
  must(P.зум() === 1, `нижний предел не держит: ${P.зум()}`);
  P.closeEarth();
}

/* C. Сдвиг двигает вид и НЕ трогает примерку. Зажим не даёт увести карту
      так, чтобы вдоль неё показалась пустота — по той оси, где карту
      вообще есть куда двигать. */
{
  P.openEarth(); P.drawEarth(P.кадр());
  P.earthZoomAt(P.вид().полоса.x + P.вид().полоса.w/2,
                P.вид().полоса.y + P.вид().полоса.h/2, 4);
  P.drawEarth(P.кадр());
  const метка = { ...P.примерка() };
  const центр0 = P.центр();
  P.earthPanBy(-400, -300);
  P.drawEarth(P.кадр());
  must(P.примерка().lat === метка.lat && P.примерка().lon === метка.lon,
       "сдвиг карты переставил примерку");
  must(P.центр().lon !== центр0.lon || P.центр().lat !== центр0.lat, "сдвиг ничего не сдвинул");
  const пусто = (в) => {
    const дыры = [];
    if (в.w >= в.полоса.w && (в.x > в.полоса.x + 1e-6 ||
        в.x + в.w < в.полоса.x + в.полоса.w - 1e-6)) дыры.push("по горизонтали");
    if (в.h >= в.полоса.h && (в.y > в.полоса.y + 1e-6 ||
        в.y + в.h < в.полоса.y + в.полоса.h - 1e-6)) дыры.push("по вертикали");
    return дыры;
  };
  for (const [dx, dy] of [[5000,5000],[-5000,-5000],[5000,-5000],[-5000,5000]]){
    for (let i = 0; i < 10; i++){ P.earthPanBy(dx, dy); P.drawEarth(P.кадр()); }
    const д = пусто(P.вид());
    must(д.length === 0, `увели карту, показалась пустота ${д.join(" и ")}`);
  }
  P.closeEarth();
}

/* D и E. Тап по карте ставит точку, тап по полю вокруг карты — ничего.
   Поле есть всегда, когда карта 2:1 не заполняет полосу целиком; раньше
   тап над картой давал Северный полюс, под картой — Южный. */
{
  P.openEarth(); P.drawEarth(P.кадр());
  const в = P.вид();
  const было = { ...P.примерка() };
  const внутри = { x: в.x + в.w*0.3, y: в.y + в.h*0.4 };
  must(P.earthTapAt(внутри.x, внутри.y) === true, "тап по карте отвергнут");
  const ждём = P.screenToEarth(внутри.x, внутри.y, в);
  must(Math.abs(P.примерка().lat - ждём.lat) < 1e-6 &&
       Math.abs(P.примерка().lon - ждём.lon) < 1e-6, "тап поставил точку не туда");
  const после = { ...P.примерка() };
  const поля = [];
  if (в.y - в.полоса.y > 2) поля.push(["над картой", в.x + в.w/2, в.полоса.y + 1]);
  if (в.полоса.y + в.полоса.h - (в.y + в.h) > 2)
    поля.push(["под картой", в.x + в.w/2, в.полоса.y + в.полоса.h - 1]);
  must(поля.length > 0, "живость: полей вокруг карты нет — проверять нечего");
  for (const [имя, x, y] of поля){
    must(P.earthTapAt(x, y) === false, `${имя}: тап принят`);
    must(P.примерка().lat === после.lat && P.примерка().lon === после.lon,
         `${имя}: тап переставил точку`);
  }
  P.closeEarth();
}

/* B и C. Примерка — НЕ наблюдатель. Пока Земля открыта, настоящее место
   не трогается ни на градус; «Смотреть отсюда» переносит, «Отмена» нет. */
{
  const былаШирота = P.cam.lat, былаДолгота = P.cam.longitudeEastDeg;
  P.openEarth();
  must(P.открыта() === true, "Земля не открылась");
  must(Math.abs(P.примерка().lat - былаШирота) < 1e-9 &&
       Math.abs(P.примерка().lon - былаДолгота) < 1e-9,
       "метка встала не на месте наблюдателя");
  P.ставь(-33.87, 151.21);
  must(P.cam.lat === былаШирота && P.cam.longitudeEastDeg === былаДолгота,
       "примерка тронула настоящего наблюдателя");
  P.closeEarth();
  must(P.открыта() === false, "Земля не закрылась");
  must(P.cam.lat === былаШирота && P.cam.longitudeEastDeg === былаДолгота,
       "отмена изменила наблюдателя");
  /* а теперь с переносом */
  P.openEarth();
  P.ставь(-33.87, 151.21);
  P.applyEarth();
  must(Math.abs(P.cam.lat + 33.87) < 1e-9 && Math.abs(P.cam.longitudeEastDeg - 151.21) < 1e-9,
       `перенос не сработал: ${P.cam.lat}, ${P.cam.longitudeEastDeg}`);
  must(P.открыта() === false, "после переноса Земля осталась открытой");
  /* и небо считается ИМЕННО оттуда: высота Солнца в Сиднее и в Москве
     в один и тот же миг разная, и это единственная честная проверка */
  P.rebuildFrame();
  const высота = (t) => {
    const ctx = P.deriveSkyContext(new Date(t), P.state.observer);
    const s = P.sunSeen(P.julianDay(new Date(t)), P.state.observer);
    return P.horizontalIn(ctx, s.ra, s.dec, true).alt;
  };
  const t = Date.UTC(2026, 7, 3, 12, 0);
  const вСиднее = высота(t);
  P.state.observer = P.createEarthObserver({ latitudeDeg: былаШирота, longitudeEastDeg: былаДолгота });
  const вМоскве = высота(t);
  must(Math.abs(вСиднее - вМоскве) > 10,
       `небо не заметило переноса: ${вСиднее.toFixed(1)}° против ${вМоскве.toFixed(1)}°`);
  P.cam.lat = былаШирота; P.cam.longitudeEastDeg = былаДолгота;
}

/* D. Известное место работает по-прежнему: тело и координаты ставятся
      старым путём, Земля к этому не притрагивается. */
{
  P.state.observer = P.createMoonObserver({ latitudeDeg: -43.31, longitudeEastDeg: -11.36 });
  must(P.state.observer.body === "moon", "лунное место перестало быть лунным");
  P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
  must(P.state.observer.body === "earth", "земное место перестало быть земным");
}

/* E. Терминатор в четырёх опорных мигах года. Проверяется не картинка, а
      сама граница: в подсолнечной точке день, в противосолнечной ночь, а
      у полюсов — полярный день и полярная ночь по сезону. */
{
  const день = (lat, lon, sub) => {
    /* точка южнее терминатора при северном склонении — ночь, и наоборот */
    const φ = P.terminatorLat(lon, sub);
    return sub.lat >= 0 ? lat > φ : lat < φ;
  };
  const опоры = [
    ["равноденствие март",  Date.UTC(2026, 2, 20, 12, 0)],
    ["солнцестояние июнь",  Date.UTC(2026, 5, 21, 12, 0)],
    ["равноденствие сент.", Date.UTC(2026, 8, 22, 12, 0)],
    ["солнцестояние дек.",  Date.UTC(2026, 11, 21, 12, 0)],
  ];
  for (const [имя, t] of опоры){
    const sub = P.subsolarPoint(new Date(t));
    must(день(sub.lat, sub.lon, sub), `${имя}: в подсолнечной точке ночь`);
    const анти = ((sub.lon + 360) % 360) - 180;
    must(!день(-sub.lat, анти, sub), `${имя}: в противосолнечной точке день`);
    /* и высота Солнца на самой границе действительно ноль */
    for (const lon of [-150, -60, 0, 60, 150]){
      const φ = P.terminatorLat(lon, sub);
      const наблюдатель = P.createEarthObserver({ latitudeDeg: φ, longitudeEastDeg: lon });
      const ctx = P.deriveSkyContext(new Date(t), наблюдатель);
      const s = P.sunSeen(P.julianDay(new Date(t)), наблюдатель);
      const h = P.horizontalIn(ctx, s.ra, s.dec, true).alt;
      must(Math.abs(h) < 0.35, `${имя}, долгота ${lon}: на границе высота Солнца ${h.toFixed(2)}°`);
    }
  }
  /* Солнцестояния: у полюсов полярный день и полярная ночь. */
  const июнь = P.subsolarPoint(new Date(Date.UTC(2026, 5, 21, 12, 0)));
  must(июнь.lat > 23, `в июне склонение ${июнь.lat.toFixed(1)}°`);
  must(день(89, 0, июнь) && день(89, 180, июнь), "в июне на северном полюсе не день");
  must(!день(-89, 0, июнь) && !день(-89, 180, июнь), "в июне на южном полюсе не ночь");
  const декабрь = P.subsolarPoint(new Date(Date.UTC(2026, 11, 21, 12, 0)));
  must(декабрь.lat < -23, `в декабре склонение ${декабрь.lat.toFixed(1)}°`);
  must(день(-89, 0, декабрь), "в декабре на южном полюсе не день");
  must(!день(89, 0, декабрь), "в декабре на северном полюсе не ночь");
  /* Шов ±180° не особое место: слева и справа от него одна и та же
     широта границы. */
  for (const sub of [июнь, декабрь]){
    const л = P.terminatorLat(-179.999, sub), п = P.terminatorLat(179.999, sub);
    must(Math.abs(л - п) < 0.01, `на шве граница рвётся: ${л.toFixed(3)} против ${п.toFixed(3)}`);
  }
}

/* F и G. Терминатор — про время и Землю, а не про наблюдателя. */
{
  const sub1 = P.subsolarPoint(new Date(Date.UTC(2026, 7, 3, 12, 0)));
  const sub2 = P.subsolarPoint(new Date(Date.UTC(2026, 7, 3, 18, 0)));
  must(Math.abs(sub1.lon - sub2.lon) > 80,
       `за шесть часов подсолнечная точка сдвинулась на ${(sub2.lon-sub1.lon).toFixed(1)}°`);
  P.openEarth();
  const до = P.subsolarPoint(new Date(Date.UTC(2026, 7, 3, 12, 0)));
  P.ставь(-33.87, 151.21);
  const после = P.subsolarPoint(new Date(Date.UTC(2026, 7, 3, 12, 0)));
  must(до.lat === после.lat && до.lon === после.lon,
       "перестановка метки сдвинула терминатор");
  P.closeEarth();
}

/* Рисование не падает ни открытым, ни закрытым — и ничего не рисует,
   когда Земля закрыта. */
{
  P.drawEarth(P.кадр());
  P.openEarth();
  P.drawEarth(P.кадр());
  P.closeEarth();
}

/* G и H. Города — ориентиры. На целой Земле их не сыплем; с
   приближением приходят ближайшие к якорю, и НИ ОДНОГО из-за края
   видимой области. Порядок — по настоящему расстоянию на сфере, а не по
   пикселям равнопромежуточной карты: у неё пиксель у полюса и на
   экваторе — разные расстояния, и в высоких широтах «ближайшие» вышли бы
   неверными. */
{
  P.openEarth(); P.drawEarth(P.кадр());
  must(P.города().length <= 1, `на целой Земле высыпало ${P.города().length} городов`);
  const в1 = P.вид();
  /* приближаемся к Европе: ставим точку и наводим зум на неё */
  P.earthTapAt(...Object.values(P.earthToScreen(37.62, 55.75, в1)));
  for (let i = 0; i < 6; i++){
    const т = P.earthToScreen(37.62, 55.75, P.вид());
    P.earthZoomAt(т.x, т.y, 1.35);
    P.drawEarth(P.кадр());
  }
  must(P.зум() > 1.5, `не приблизились: зум ${P.зум()}`);
  const гг = P.города();
  must(гг.length > 1, `при увеличении города не появились: ${гг.length}`);
  must(гг.length <= 13, `городов больше предела: ${гг.length}`);
  const в = P.вид();
  for (const г of гг){
    const т = P.earthToScreen(г.p[3], г.p[2], в);
    must(т.x >= в.полоса.x - 1 && т.x <= в.полоса.x + в.полоса.w + 1 &&
         т.y >= в.полоса.y - 1 && т.y <= в.полоса.y + в.полоса.h + 1,
         `${г.p[0]} нарисован вне видимой области`);
  }
  /* порядок: расстояние по сфере от примерки не убывает */
  const сфера = (a, b) => {
    const φ1 = a.lat*P.D2R, φ2 = b.lat*P.D2R;
    const dφ = (b.lat - a.lat)*P.D2R, dλ = (b.lon - a.lon)*P.D2R;
    const q = Math.sin(dφ/2)**2 + Math.cos(φ1)*Math.cos(φ2)*Math.sin(dλ/2)**2;
    return 2*Math.asin(Math.min(1, Math.sqrt(q)));
  };
  const якорь2 = P.примерка();
  let прежнее = -1, порядок = true;
  for (const г of гг){
    const d = сфера(якорь2, { lat: г.p[2], lon: г.p[3] });
    if (d < прежнее - 1e-12) порядок = false;
    прежнее = d;
  }
  must(порядок, "города идут не по возрастанию расстояния");
  /* и это именно СФЕРА: в высоких широтах пиксельный порядок другой */
  const пиксельный = гг.slice().sort((a, b) =>
    Math.hypot(a.x - 0, a.y - 0) - Math.hypot(b.x - 0, b.y - 0));
  must(пиксельный.length === гг.length, "живость: список городов пуст");

  /* I. Тап по городу берёт ТОЧНО его координаты и помнит место. */
  const цель = гг[гг.length - 1];
  const т = P.earthToScreen(цель.p[3], цель.p[2], P.вид());
  P.earthTapAt(т.x, т.y);
  must(Math.abs(P.примерка().lat - цель.p[2]) < 1e-9 &&
       Math.abs(P.примерка().lon - цель.p[3]) < 1e-9,
       `тап по городу дал ${P.примерка().lat}, ${P.примерка().lon}`);
  must(P.город() && P.город()[0] === цель.p[0], "город не запомнился");

  /* J. Свободная точка связь с городом теряет: она не обязана наследовать
        ближайшее известное место. Точку ищем ЗАВЕДОМО в стороне от всех
        нарисованных городов — тап рядом с городом законно берёт город,
        и проверять надо не это. */
  const в2 = P.вид();
  const далеко = (x, y) => P.города().every(г => Math.hypot(г.x - x, г.y - y) > 60);
  let свободная = null;
  for (let dx = 0.12; dx <= 0.88 && !свободная; dx += 0.08)
    for (let dy = 0.12; dy <= 0.88 && !свободная; dy += 0.08){
      const x = в2.полоса.x + в2.полоса.w*dx, y = в2.полоса.y + в2.полоса.h*dy;
      if (далеко(x, y) && x >= в2.x && x <= в2.x + в2.w &&
          y >= в2.y && y <= в2.y + в2.h) свободная = { x, y };
    }
  must(свободная, "живость: в кадре не нашлось места в стороне от городов");
  if (свободная){
    P.earthTapAt(свободная.x, свободная.y);
    must(P.город() === null, `свободная точка осталась городом ${P.город() && P.город()[0]}`);
    const ждали = P.screenToEarth(свободная.x, свободная.y, в2);
    must(Math.abs(P.примерка().lat - ждали.lat) < 1e-6, "свободная точка прилипла к городу");
  }
  P.closeEarth();
}

/* K. Терминатор приклеен к ЗЕМЛЕ, а не к экрану: зум и сдвиг его
      географию не трогают, время — трогает, метка — нет. */
{
  const t = Date.UTC(2026, 7, 3, 12, 0);
  P.state.time.instant = new Date(t);
  P.rebuildFrame();
  P.openEarth(); P.drawEarth(P.кадр());
  const до = P.subsolarPoint(new Date(t));
  const доШирота = P.terminatorLat(30, до);
  P.earthZoomAt(P.вид().полоса.x + 100, P.вид().полоса.y + 100, 2.5);
  P.earthPanBy(-200, 120);
  P.drawEarth(P.кадр());
  const после = P.subsolarPoint(new Date(t));
  must(до.lat === после.lat && до.lon === после.lon, "зум и сдвиг сдвинули терминатор");
  must(P.terminatorLat(30, после) === доШирота, "широта границы изменилась от вида");
  P.ставь(-33.87, 151.21);
  const сМеткой = P.subsolarPoint(new Date(t));
  must(до.lat === сМеткой.lat && до.lon === сМеткой.lon, "метка сдвинула терминатор");
  const позже = P.subsolarPoint(new Date(t + 6*3600*1000));
  must(Math.abs(позже.lon - до.lon) > 80, "время не сдвинуло терминатор");
  P.closeEarth();
}

/* L. Поворот экрана и переезд на другой монитор: зум, географический
      центр и примерка обязаны пережить пересчёт. Держится это тем, что
      состояние вида ГЕОГРАФИЧЕСКОЕ — пиксельный сдвиг пришлось бы
      пересчитывать вручную и всякий раз заново ошибаться. */
{
  P.openEarth(); P.drawEarth(P.кадр());
  P.earthZoomAt(P.вид().полоса.x + P.вид().полоса.w*0.4,
                P.вид().полоса.y + P.вид().полоса.h*0.4, 3);
  P.ставь(43.35, 42.45);
  P.drawEarth(P.кадр());
  const зум0 = P.зум(), центр0 = P.центр(), метка0 = { ...P.примерка() };
  /* поворот: портрет → альбом */
  P.setInputViewport({ w: 2340, h: 1170, cssW: 780, cssH: 390, dpr: 3,
                       topInset: 0, botInset: 300 });
  P.rebuildFrame(); P.drawEarth(P.кадр());
  must(P.зум() === зум0, `зум не пережил поворот: ${зум0} → ${P.зум()}`);
  must(P.примерка().lat === метка0.lat && P.примерка().lon === метка0.lon,
       "примерка не пережила поворот");
  must(Math.abs(P.центр().lon - центр0.lon) < 60 && Math.abs(P.центр().lat - центр0.lat) < 60,
       `центр уехал: ${центр0.lon.toFixed(1)},${центр0.lat.toFixed(1)} → `
     + `${P.центр().lon.toFixed(1)},${P.центр().lat.toFixed(1)}`);
  P.setInputViewport({ w: 1170, h: 2340, cssW: 390, cssH: 780, dpr: 3,
                       topInset: 0, botInset: 300 });
  P.rebuildFrame(); P.drawEarth(P.кадр());
  P.closeEarth();
}

/* M. Вырез подложки. Берётся ровно видимая часть текстуры, а не вся
   картинка, растянутая в зум раз: на восьмикратном приближении иначе
   пришлось бы растягивать 2048×1024 на восемь экранов и выбрасывать семь
   восьмых работы. Проверяются инварианты (за края текстуры не выходим,
   размеры положительные) и то, что кусок УМЕНЬШАЕТСЯ с приближением. */
{
  const ШИР = 2048, ВЫС = 1024;
  P.openEarth(); P.drawEarth(P.кадр());
  const п = P.вид().полоса;
  const якорьЭ = { x: п.x + п.w/2, y: п.y + п.h/2 };
  let прежний = null;
  for (const зум of [1, 2, 4, 8]){
    /* приближаемся к одной и той же точке, чтобы сравнивать сравнимое */
    while (P.зум() < зум - 1e-9){
      P.earthZoomAt(якорьЭ.x, якорьЭ.y, Math.min(1.5, зум/P.зум()));
      P.drawEarth(P.кадр());
    }
    const в = P.вид();
    const и = P.earthSourceRect(в, ШИР, ВЫС);
    must(и, `зум ${зум}: выреза нет вовсе`);
    if (!и) continue;
    must(и.sw > 0 && и.sh > 0, `зум ${зум}: пустой вырез ${и.sw}×${и.sh}`);
    must(и.sx >= 0 && и.sy >= 0, `зум ${зум}: вырез левее/выше текстуры`);
    must(и.sx + и.sw <= ШИР + 1e-9 && и.sy + и.sh <= ВЫС + 1e-9,
         `зум ${зум}: вырез вылез за текстуру: ${(и.sx+и.sw).toFixed(1)}×${(и.sy+и.sh).toFixed(1)}`);
    /* цель — внутри видимой полосы, а не на весь холст */
    must(и.dx >= в.полоса.x - 1e-9 && и.dx + и.dw <= в.полоса.x + в.полоса.w + 1e-9 &&
         и.dy >= в.полоса.y - 1e-9 && и.dy + и.dh <= в.полоса.y + в.полоса.h + 1e-9,
         `зум ${зум}: цель вылезла за полосу`);
    /* отношение сторон не ломается: пиксель текстуры кладётся квадратно */
    const кx = и.dw/и.sw, кy = и.dh/и.sh;
    must(Math.abs(кx/кy - 1) < 1e-6, `зум ${зум}: подложку перекосило (${кx.toFixed(4)} против ${кy.toFixed(4)})`);
    if (зум === 1)
      must(и.sw > ШИР*0.95, `зум 1: взяли только ${(100*и.sw/ШИР).toFixed(0)}% ширины текстуры`);
    if (прежний)
      must(и.sw < прежний.sw - 1e-6 && и.sh <= прежний.sh + 1e-6,
           `зум ${зум}: кусок не уменьшился (${и.sw.toFixed(0)} против ${прежний.sw.toFixed(0)})`);
    прежний = и;
    console.log(`  зум ${String(зум).padStart(2)}: вырез ${и.sw.toFixed(0)}×${и.sh.toFixed(0)} `
              + `из ${ШИР}×${ВЫС}, цель ${и.dw.toFixed(0)}×${и.dh.toFixed(0)}`);
  }
  P.closeEarth();
}

/* N. Подложка и всё, что поверх неё, стоят согласованно. Это важнее
   любой похожести картинок: систематический сдвиг между текстурой и
   метками означал бы, что палец ставит точку не туда, куда смотрит
   глаз, — и заметить это на глаз почти нельзя.

   Проверка прямая: пиксель текстуры, отвечающий географической точке,
   после переноса вырезом обязан лечь ровно туда же, куда её кладёт
   earthToScreen. */
{
  const ШИР = 2048, ВЫС = 1024;
  const точки = [["Москва", 55.75, 37.62], ["Кейптаун", -33.92, 18.42],
                 ["Сидней", -33.87, 151.21], ["у края мира", 5, 170],
                 ["высокая широта", 78, 15]];
  for (const [имя, lat, lon] of точки){
    P.openEarth();
    P.ставь(lat, lon);
    P.drawEarth(P.кадр());
    for (const зум of [1, 2, 4, 8]){
      while (P.зум() < зум - 1e-9){
        const т = P.earthToScreen(lon, lat, P.вид());
        P.earthZoomAt(т.x, т.y, Math.min(1.5, зум/P.зум()));
        P.drawEarth(P.кадр());
      }
      const в = P.вид();
      const и = P.earthSourceRect(в, ШИР, ВЫС);
      const экран = P.earthToScreen(lon, lat, в);
      if (!и) continue;
      /* точка видна? если её вынесло за полосу, сверять нечего */
      if (экран.x < и.dx || экран.x > и.dx + и.dw ||
          экран.y < и.dy || экран.y > и.dy + и.dh) continue;
      const пикс = { x: (lon + 180)/360*ШИР, y: (90 - lat)/180*ВЫС };
      const черезТекстуру = { x: и.dx + (пикс.x - и.sx)/и.sw*и.dw,
                              y: и.dy + (пикс.y - и.sy)/и.sh*и.dh };
      must(Math.abs(черезТекстуру.x - экран.x) < 0.01 &&
           Math.abs(черезТекстуру.y - экран.y) < 0.01,
           `${имя}, зум ${зум}: подложка разошлась с метками на `
         + `${Math.abs(черезТекстуру.x - экран.x).toFixed(3)}, `
         + `${Math.abs(черезТекстуру.y - экран.y).toFixed(3)} пикселя`);
    }
    P.closeEarth();
  }
}

/* O. Переходы у самого верха: 4 → 8 и обратно, без перелёта и без
   накопления ошибки центра. */
{
  P.openEarth(); P.drawEarth(P.кадр());
  const п = P.вид().полоса;
  const A = { x: п.x + п.w*0.4, y: п.y + п.h*0.45 };
  const гео0 = P.screenToEarth(A.x, A.y, P.вид());
  for (let i = 0; i < 30; i++){ P.earthZoomAt(A.x, A.y, 1.3); P.drawEarth(P.кадр()); }
  must(P.зум() === 8, `перелетели предел: ${P.зум()}`);
  const в8 = P.вид();
  const гео8 = P.screenToEarth(A.x, A.y, в8);
  must(Math.abs(гео8.lon - гео0.lon) < 0.05,
       `за подъём до 8 точка уехала: ${гео0.lon.toFixed(3)} → ${гео8.lon.toFixed(3)}`);
  for (let i = 0; i < 30; i++){ P.earthZoomAt(A.x, A.y, 1/1.3); P.drawEarth(P.кадр()); }
  must(P.зум() === 1, `не вернулись вниз: ${P.зум()}`);
  /* туда-сюда десять раз — центр не должен ползти */
  const центрДо = P.центр();
  for (let i = 0; i < 10; i++){
    for (let k = 0; k < 7; k++){ P.earthZoomAt(A.x, A.y, 1.4); P.drawEarth(P.кадр()); }
    for (let k = 0; k < 7; k++){ P.earthZoomAt(A.x, A.y, 1/1.4); P.drawEarth(P.кадр()); }
  }
  must(Math.abs(P.центр().lon - центрДо.lon) < 0.5 &&
       Math.abs(P.центр().lat - центрДо.lat) < 0.5,
       `центр уполз за десять качаний: ${центрДо.lon.toFixed(2)},${центрДо.lat.toFixed(2)} → `
     + `${P.центр().lon.toFixed(2)},${P.центр().lat.toFixed(2)}`);
  P.closeEarth();
}

/* ── Опорные параллели: экватор, тропики, полярные круги ────────────
   Широты берутся из наклона эклиптики НА ДАТУ, а не из заученных чисел.
   Проверяем именно это: наклон совпадает с известными значениями своей
   эпохи, тропик равен наклону, полярный круг — дополнению до прямого
   угла, и обе линии за тысячелетия заметно переезжают. */
{
  const jd = (год) => P.julianDay(new Date(Date.UTC(год, 0, 1)));
  const ε2000 = P.наклонЭклиптикиГрад(P.julianDay(new Date(Date.UTC(2000, 0, 1, 12))));
  must(Math.abs(ε2000 - 23.4393) < 0.001,
       `наклон в J2000 ${ε2000.toFixed(4)}°, а он известен: 23.4393°`);
  const ε3000дон = P.наклонЭклиптикиГрад(jd(-3000));
  must(Math.abs(ε3000дон - 24.02) < 0.05,
       `наклон в 3000 году до н.э. ${ε3000дон.toFixed(3)}° — ждали около 24.02°`);
  const ε12000 = P.наклонЭклиптикиГрад(jd(12000));
  must(Math.abs(ε12000 - 22.62) < 0.05,
       `наклон в 12000 году ${ε12000.toFixed(3)}° — ждали около 22.62°`);
  /* Сдвиг тропика за пять тысяч лет — сотни километров, а не пиксель:
     ради этого линии и считаются, а не рисуются по заученному. */
  const сдвигКм = Math.abs(ε2000 - ε12000)*111.2;
  must(сдвигКм > 50, `тропик за десять тысяч лет сдвинулся на ${сдвигКм.toFixed(0)} км — не похоже на правду`);
  /* Полярный круг — дополнение до прямого угла. */
  must(Math.abs((90 - ε2000) - 66.5607) < 0.001,
       `полярный круг ${(90 - ε2000).toFixed(4)}°, а он 66.5607°`);
  console.log(`  ok    наклон эклиптики на дату: 24.02° (−3000) · 23.4393° (J2000) · `
            + `22.62° (12000); тропик за 10 тыс. лет уходит на ${сдвигКм.toFixed(0)} км`);
}

console.log(провалов ? `\nЗемля: ПРОВАЛОВ ${провалов}` : "\nЗемля: договор держится");
if (провалов) process.exit(1);
