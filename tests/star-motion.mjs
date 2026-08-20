/* Собственные движения: сверка со строгим эталоном.

   Звезда идёт по ПРЯМОЙ В ПРОСТРАНСТВЕ. Карта считает это вектором:

       û(t) = normalize( û₀ + Δα·ê_восток + Δδ·ê_север )

   а эталон здесь — та же физика, но записанная по-другому: положение
   звезды в трёх измерениях с настоящим расстоянием из параллакса,
   сдвинутое поперечной скоростью, и лишь потом обращённое в
   направление. Если формула карты верна, оба пути обязаны сойтись до
   последних разрядов — и, что важно, СОЙТИСЬ ПРИ ЛЮБОМ РАССТОЯНИИ:
   при нулевой лучевой скорости расстояние из ответа уходит.

   Прежняя модель складывала прямо в координатах, α += μα·t/cos δ, и
   косинус брала на эпоху. Она эти проверки не проходит: расхождение с
   эталоном доходит до градусов уже на десяти тысячах лет. */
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
src += `\nglobalThis.__p = { STARS, BSC, starRAAt, starDecAt, D2R };`;
new Function(src)();
const P = globalThis.__p, D = P.D2R;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };
const ед = (raH, decD) => { const a = raH*15*D, d = decD*D, c = Math.cos(d);
  return [c*Math.cos(a), c*Math.sin(a), Math.sin(d)]; };
const угол = (u, v) => Math.acos(Math.max(-1, Math.min(1, u[0]*v[0]+u[1]*v[1]+u[2]*v[2])))/D;

/* Строгий эталон: трёхмерное положение с настоящим расстоянием. */
function эталон(i, годы, плхMas){
  const a = P.STARS.ra[i]*15*D, d = P.STARS.dec[i]*D;
  const u  = [Math.cos(d)*Math.cos(a), Math.cos(d)*Math.sin(a), Math.sin(d)];
  const ea = [-Math.sin(a), Math.cos(a), 0];
  const ed = [-Math.sin(d)*Math.cos(a), -Math.sin(d)*Math.sin(a), Math.cos(d)];
  const μa = P.BSC.pmr[i]/206264.806247, μd = P.BSC.pmd[i]/206264.806247;  // рад/год
  const dpc = 1000/плхMas;                                  // парсеки
  const vt = [ (μa*ea[0] + μd*ed[0])*dpc, (μa*ea[1] + μd*ed[1])*dpc,
               (μa*ea[2] + μd*ed[2])*dpc ];                 // пк/год, лучевая = 0
  const r = [0,1,2].map(k => u[k]*dpc + годы*vt[k]);
  const L = Math.hypot(...r);
  return r.map(x => x/L);
}
const карта = (i, годы) => ед(P.starRAAt(i, годы), P.starDecAt(i, годы));

/* Быстрые звёзды: на них видно всё, что можно испортить. */
const быстрые = [];
for (let i = 0; i < P.STARS.n; i++){
  if (!P.BSC.pmr[i] && !P.BSC.pmd[i]) continue;
  быстрые.push([Math.hypot(P.BSC.pmr[i], P.BSC.pmd[i]), i]);
}
быстрые.sort((a, b) => b[0] - a[0]);
const проба = быстрые.slice(0, 40).map(([, i]) => i);

console.log(`звёзд с собственным движением: ${быстрые.length}, ` +
            `самое быстрое ${быстрые[0][0].toFixed(2)}″/год`);

/* 1. Карта против строгого эталона — на разных сроках. */
for (const годы of [100, 1000, 10000, 50000, 100000]){
  let худ = 0, где = -1;
  for (const i of проба){
    const p = P.BSC.plx.get(i) || 100;          // расстояние эталону нужно
    const р = угол(карта(i, годы), эталон(i, годы, p));
    if (р > худ){ худ = р; где = i; }
  }
  /* Порог 1e-5° = 0.036″ — это цена хранения каталога: координаты лежат
     в float32, и один оборот «градусы → вектор → градусы» стоит тысячных
     долей секунды дуги. Настоящая ошибка модели была бы на пять порядков
     больше: у прежней за десять тысяч лет выходило 2.6°. */
  must(худ < 1e-5, `за ${годы} лет расхождение с эталоном ${худ.toExponential(2)}° (звезда #${где})`);
}
console.log("  ok    сходится со строгим эталоном на сроках до ста тысяч лет");

/* 2. Расстояние из ответа уходит: при нулевой лучевой скорости ответ
      один и тот же и для соседки, и для далёкой звезды. */
{
  const i = проба[0];
  let худ = 0;
  for (const p of [751, 300, 100, 25, 5, 1])
    худ = Math.max(худ, угол(эталон(i, 50000, p), эталон(i, 50000, 751)));
  must(худ < 1e-9, `расстояние влияет на ответ: ${худ.toExponential(2)}°`);
  console.log("  ok    при нулевой лучевой скорости расстояние из ответа уходит");
}

/* 3. Своё место в свою эпоху: на нулевом сроке карта обязана отдать
      ровно каталожные координаты, без дрожания в последних разрядах. */
{
  let худ = 0;
  for (const i of проба)
    худ = Math.max(худ, Math.abs(P.starRAAt(i, 0) - P.STARS.ra[i])*15,
                        Math.abs(P.starDecAt(i, 0) - P.STARS.dec[i]));
  must(худ < 1e-9, `на нулевом сроке место поехало на ${худ.toExponential(2)}°`);
  console.log("  ok    на своей эпохе отдаёт каталожное место");
}

/* 4. Полюс не ломает счёт: у прежней модели там стояла заглушка
      (при |cos δ| < 1e-4 движение просто не применялось), потому что
      деление на косинус разносило ответ. Вектору полюс безразличен. */
{
  let худ = 0, нашли = 0;
  for (let i = 0; i < P.STARS.n; i++){
    if (Math.abs(P.STARS.dec[i]) < 88) continue;
    if (!P.BSC.pmr[i] && !P.BSC.pmd[i]) continue;
    нашли++;
    const p = P.BSC.plx.get(i) || 100;
    худ = Math.max(худ, угол(карта(i, 20000), эталон(i, 20000, p)));
  }
  must(нашли > 0, "у полюса не нашлось ни одной звезды с движением — проверка пуста");
  must(худ < 1e-5, `у полюса расхождение ${худ.toExponential(2)}°`);
  console.log(`  ok    у полюса (${нашли} звёзд ближе 2° к нему) счёт не разваливается`);
}

/* 5. Ход времени назад — зеркало хода вперёд: минус тысяча лет и плюс
      тысяча дают равные пути в разные стороны. */
{
  const i = проба[0];
  const вперёд = угол(ед(P.STARS.ra[i], P.STARS.dec[i]), карта(i, 1000));
  const назад  = угол(ед(P.STARS.ra[i], P.STARS.dec[i]), карта(i, -1000));
  must(Math.abs(вперёд - назад) < 1e-6,
       `назад и вперёд разошлись: ${вперёд.toFixed(6)}° против ${назад.toFixed(6)}°`);
  console.log(`  ok    назад и вперёд симметричны (${вперёд.toFixed(4)}° за тысячу лет)`);
}

console.log(`\nСобственные движения: ${провалов ? "ПРОВАЛОВ " + провалов : "сходятся со строгим эталоном"}`);
process.exit(провалов ? 1 : 0);
