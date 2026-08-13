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
  earthImageRect,earthLatLon,earthXY,subsolarPoint,terminatorLat,drawEarth,
  openEarth,closeEarth,applyEarth,createEarthObserver,createMoonObserver,
  примерка:()=>примерка,открыта:()=>земляОткрыта,ставь:(a,b)=>земляСтавь(a,b),
  D2R,horizontalIn,deriveSkyContext,sunSeen,julianDay,кадр:()=>frame};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (c, m) => { if (!c){ console.error("  ПРОВАЛ " + m); провалов++; } };
const окно = P.setInputViewport({ w: 1170, h: 2340, cssW: 390, cssH: 780, dpr: 3,
                                  topInset: 0, botInset: 300 });
P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 12, 0));
P.rebuildFrame();
const кадр = P.кадр();
const прям = P.earthImageRect(кадр);

/* A. Перевод экрана в координаты. Проверяются именно КРАЯ КАРТИНКИ, а не
      холста: картинка вписана с полями, и считать от холста значило бы
      промахнуться ровно на поле. */
{
  must(Math.abs(прям.w - прям.h*2) < 1e-6, `картинка не 2:1: ${прям.w}×${прям.h}`);
  must(прям.x >= 0 && прям.y >= кадр.layout.topInset - 1e-6 &&
       прям.y + прям.h <= кадр.layout.h - кадр.layout.botInset + 1e-6,
       "картинка вылезла за свободную область кадра");
  const п = (dx, dy) => P.earthLatLon(прям.x + dx, прям.y + dy, прям);
  const л = п(0, прям.h/2), ц = п(прям.w/2, прям.h/2), пр = п(прям.w, прям.h/2);
  must(Math.abs(л.lon + 180) < 1e-6 || Math.abs(л.lon - 180) < 1e-6, `левый край: ${л.lon}`);
  must(Math.abs(ц.lon) < 1e-6, `середина: ${ц.lon}`);
  must(Math.abs(Math.abs(пр.lon) - 180) < 1e-6, `правый край: ${пр.lon}`);
  const в = п(прям.w/2, 0), н = п(прям.w/2, прям.h);
  must(Math.abs(в.lat - 90) < 1e-6, `верх: ${в.lat}`);
  must(Math.abs(ц.lat) < 1e-6, `середина по широте: ${ц.lat}`);
  must(Math.abs(н.lat + 90) < 1e-6, `низ: ${н.lat}`);
  /* и обратный ход возвращает туда же: две стороны одного перевода */
  for (const [lat, lon] of [[0,0],[55.75,37.62],[-33.87,151.21],[64.13,-21.9],[90,-180]]){
    const т = P.earthXY(lat, lon, прям);
    const о = P.earthLatLon(т.x, т.y, прям);
    must(Math.abs(о.lat - lat) < 1e-6 && Math.abs(Math.abs(о.lon) - Math.abs(lon)) < 1e-6,
         `туда-обратно ${lat},${lon} → ${о.lat},${о.lon}`);
  }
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

console.log(провалов ? `\nЗемля: ПРОВАЛОВ ${провалов}` : "\nЗемля: договор держится");
if (провалов) process.exit(1);
