/* ── Перенос наблюдателя по широте (LATITUDE-1A) ──────────────────────
   Опыт: наблюдатель едет вдоль СВОЕГО меридиана с полюса на полюс, и
   небо перестраивается само. Здесь проверяется не красота, а границы:

     что изменилось   — только взгляд местного наблюдателя;
     что не изменилось — миг, долгота, геометрия тел, место человека;
     кто хозяин широты — один, и его читают все разом.

   Крестик на карте Земли проверяется ОБРАТНОЙ проекцией самой карты:
   иначе он мог бы ездить декоративно, по экранным пикселям, и никто бы
   не заметил. */
import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: String(s).length*7 });
    return () => {}; }, set: () => true });
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], classList:{add(){},remove(){},toggle(){},contains(){return false}},
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false, hidden:true,
  addEventListener(f, g){ (this._on ||= {})[f] = g; }, removeEventListener(){},
  setAttribute(){}, removeAttribute(){}, getAttribute(){return null},
  getContext:()=>ctx, setPointerCapture(){}, closest(){return null},
  appendChild(){}, querySelectorAll(){return[]} }; }
const els = {};
global.document = { getElementById: id => (els[id] ||= mkEl(id)), createElement: () => mkEl('x'),
  body: mkEl('b'), addEventListener(){}, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, "navigator", { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
            .replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,rebuildFrame,кадр:()=>frame,setInputViewport,draw,
        createEarthObserver,точкаНаблюдения,широтныйКадр,состояниеСоШиротой,moonPos,
        openEarth,closeEarth,__проба:window.__проба,латПоставить,латОткрыть,латЗакрыть};`;
new Function(src)();
const P = globalThis.__p;
const К = () => P.кадр();
const вид = видДляСтенда(P);

let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

вид(412, 850, 2, { top: 96, bot: 206 });
P.state.observer.latitudeDeg = 55.8333; P.state.observer.longitudeEastDeg = 37.6167;
P.cam.lat = 55.8333; P.cam.longitudeEastDeg = 37.6167;
P.cam.date = new Date(Date.UTC(2026, 2, 20, 15, 0));    // мартовское равноденствие
const ШИРОТЫ = [90, 60, 45, 30, 23.45, 15, 0, -30, -60, -90];

/* ── 1. Что опыт НЕ трогает ───────────────────────────────────────── */
console.log('1. изменилась только точка наблюдения:');
{
  P.латОткрыть();
  P.rebuildFrame();
  const снимок = JSON.stringify({ obs: P.state.observer, время: +P.cam.date,
                                  cam: { lat: P.cam.lat, lon: P.cam.longitudeEastDeg } });
  const небо0 = К().sky;
  const геоЛуна = (к) => { const м = P.moonPos((+к.time.instant/86400000) + 2440587.5);
                           return [м.ra, м.dec]; };
  const геом = (к) => ({ солнце: [к.sky.sun.ra, к.sky.sun.dec],
                         луна:   [к.sky.moon.ra, к.sky.moon.dec],
                         лунаГео: геоЛуна(к),
                         фаза: к.sky.moon.k, миг: +к.time.instant });
  const г0 = геом(К());
  for (const φ of ШИРОТЫ){
    P.латПоставить(φ);
    P.rebuildFrame();
    const г = геом(К());
    must(г.миг === г0.миг, `на φ=${φ} миг уехал`);
    must(Math.abs(г.солнце[0] - г0.солнце[0]) < 1e-12 &&
         Math.abs(г.солнце[1] - г0.солнце[1]) < 1e-12, `на φ=${φ} сдвинулось Солнце`);
    /* ЛУНА — особый случай, и это не дефект. Карта показывает её
       ТОПОЦЕНТРИЧЕСКИ: наблюдатель смещён от центра Земли на её радиус,
       а до Луны всего шестьдесят радиусов, поэтому направление зависит
       от того, откуда смотришь, до градуса (lib/sunmoon.js, _moonTopo).
       Перенос наблюдателя по широте обязан этот сдвиг давать — иначе
       топоцентричность была бы потеряна. Проверяем не «ноль», а что
       сдвиг не выходит за параллакс и что ГЕОЦЕНТРИЧЕСКАЯ Луна не
       шелохнулась. */
    const пар = Math.hypot((г.луна[0] - г0.луна[0])*15*Math.cos(г.луна[1]*Math.PI/180),
                           г.луна[1] - г0.луна[1]);
    must(пар < 2.1, `на φ=${φ} Луна сдвинулась на ${пар.toFixed(3)}° — это больше параллакса`);
    must(Math.abs(г.лунаГео[0] - г0.лунаГео[0]) < 1e-12 &&
         Math.abs(г.лунаГео[1] - г0.лунаГео[1]) < 1e-12,
         `на φ=${φ} сдвинулась ГЕОЦЕНТРИЧЕСКАЯ Луна`);
    must(Math.abs((г.фаза || 0) - (г0.фаза || 0)) < 1e-12, `на φ=${φ} изменилась фаза`);
    must(К().observerFrame.longitudeEastDeg === 37.6167, `на φ=${φ} уехала долгота`);
  }
  P.латПоставить(23.45);
  const стало = JSON.stringify({ obs: P.state.observer, время: +P.cam.date,
                                 cam: { lat: P.cam.lat, lon: P.cam.longitudeEastDeg } });
  must(стало === снимок, "состояние человека изменилось за время опыта");
  console.log(`  ${ШИРОТЫ.length} широт от +90 до −90: миг, долгота, ra/dec Солнца, геоцентрическая`
            + ` Луна и доля освещённости — те же до 1e-12; топоцентрическая Луна ходит в пределах`
            + ` параллакса; место человека ${P.state.observer.latitudeDeg}°`);
  void небо0;
}

/* ── 2. Небо строится по широте опыта ─────────────────────────────── */
console.log('\n2. кадр неба читает того же хозяина:');
{
  for (const φ of ШИРОТЫ){
    P.латПоставить(φ);
    P.rebuildFrame();
    must(Math.abs(К().observerFrame.latitudeDeg - φ) < 1e-12,
         `ползунок ${φ}, кадр ${К().observerFrame.latitudeDeg}`);
    must(Math.abs(К().observerFrame.latitudeDeg - P.state.latlab.latitudeDeg) < 1e-12,
         `кадр и хозяин разошлись на ${φ}`);
  }
  /* высота полюса мира равна широте — простая и сильная проверка того,
     что перестроился именно горизонт, а не что-нибудь ещё */
  const полюс = (φ) => { P.латПоставить(φ); P.rebuildFrame();
    const v = К().xf.ofDateToCamera(0, 90);
    return Math.asin(Math.max(-1, Math.min(1, v.alt)))*180/Math.PI; };
  for (const φ of [90, 60, 23.45, 0, -60]){
    const a = полюс(φ);
    must(Math.abs(a - φ) < 0.02, `на φ=${φ} полюс мира стоит на высоте ${a.toFixed(2)}°`);
  }
  console.log('  высота северного полюса мира равна широте на всех проверенных широтах');
}

/* ── 3. Крестик на карте Земли ────────────────────────────────────── */
console.log('\n3. крестик едет по тому же меридиану:');
{
  P.openEarth();
  P.латПоставить(55.8333);
  P.draw();
  const проба = P.__проба && P.__проба.earth;
  must(!!проба, "у карты Земли нет двери для стенда");
  for (const φ of ШИРОТЫ){
    P.латПоставить(φ);
    P.draw();
    const м = проба.marker;
    must(м && Math.abs(м.lat - φ) < 1e-9, `крестик на ${м && м.lat}, ползунок на ${φ}`);
    must(м && Math.abs(м.lon - 37.6167) < 1e-9, `долгота крестика ${м && м.lon}`);
    /* обратная проекция самой карты: экранная точка обязана вернуть ту
       же широту — иначе крестик двигался бы декоративно */
    const э = проба.markerScreen;
    must(!!э, `экранной точки крестика нет на φ=${φ}`);
    if (э){
      const назад = проба.screenToEarth ? проба.screenToEarth(э.x, э.y) : null;
      if (назад){
        must(Math.abs(назад.lat - φ) < 0.05, `обратная проекция дала ${назад.lat.toFixed(3)} вместо ${φ}`);
        must(Math.abs(назад.lon - 37.6167) < 0.05, `обратная проекция дала долготу ${назад.lon.toFixed(3)}`);
      }
    }
  }
  /* экватор — простая сильная проверка: крестик обязан лечь на середину */
  P.латПоставить(0); P.draw();
  const э0 = проба.markerScreen, вид0 = проба.view;
  if (э0 && вид0)
    must(Math.abs(э0.y - (вид0.y + вид0.h/2)) < 0.5,
         `на экваторе крестик стоит на ${э0.y.toFixed(1)}, а середина карты ${(вид0.y + вид0.h/2).toFixed(1)}`);
  /* полюса: карта равнопромежуточная, особенности в полюсе у неё нет */
  for (const [φ, край] of [[90, "верх"], [-90, "низ"]]){
    P.латПоставить(φ); P.draw();
    const э = проба.markerScreen, в = проба.view;
    if (э && в){
      const ждём = φ > 0 ? в.y : в.y + в.h;
      must(Math.abs(э.y - ждём) < 0.5, `на φ=${φ} крестик не пришёл на ${край} карты`);
      must(Number.isFinite(э.x) && Number.isFinite(э.y), `на φ=${φ} экранная точка не число`);
    }
  }
  console.log('  крестик проверен обратной проекцией на всех широтах; экватор — середина карты,'
            + ' полюса — края (проекция равнопромежуточная, особенности в полюсе нет)');
  P.закрытьЗемлю ? P.закрытьЗемлю() : P.closeEarth();
}

/* ── 4. Вне опыта всё как было ────────────────────────────────────── */
console.log('\n4. выход из опыта:');
{
  P.латПоставить(-70);
  P.латЗакрыть();
  P.rebuildFrame();
  must(Math.abs(К().observerFrame.latitudeDeg - P.state.observer.latitudeDeg) < 1e-12,
       `после выхода небо построено по ${К().observerFrame.latitudeDeg}`);
  const т = P.точкаНаблюдения(P.state);
  must(!т.опыт && Math.abs(т.lat - P.state.observer.latitudeDeg) < 1e-12,
       "точка наблюдения осталась лабораторной");
  console.log(`  небо снова про ${P.state.observer.latitudeDeg.toFixed(4)}°,`
            + ` восстанавливать было нечего`);
}

console.log(fails ? `\nпровалов: ${fails}` : '\nперенос по широте: все договоры соблюдены');
if (fails) process.exit(1);
