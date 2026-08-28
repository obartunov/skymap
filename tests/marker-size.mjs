/* ── Размер точки: блеск и увеличение, но не предел величин ───────────
 *
 * Предел величин отвечает на вопрос, ПОКАЗЫВАТЬ ли объект. У звёзд он
 * заодно задаёт и шкалу размеров — это наследство астронетовской
 * comp_radius и остаётся как было: открывая небо глубже, человек сильнее
 * отделяет яркие от вновь появившихся слабых. Планете такая связь не
 * годится: Венера не становится ярче оттого, что разрешили показывать
 * звёзды до 6.5ᵐ, — а прежде она от этого росла.
 *
 * И отклик на увеличение обязан быть общим: одинаковый фотометрический
 * смысл не может получать разные законы зума. Прежде у планет стоял
 * постоянный множитель, у звёзд — степенной, и относительный вес точки
 * одного блеска менялся от зума без всякой причины.
 */
import fs from 'fs';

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
  addEventListener(){}, removeEventListener(){}, setAttribute(){}, removeAttribute(){},
  getAttribute(){return null}, getContext:()=>ctx, setPointerCapture(){}, closest(){return null},
  appendChild(){}, querySelectorAll(){return[]}, getBoundingClientRect(){ return {x:0,y:0,width:0,height:0}; } }; }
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
src += `\nglobalThis.__p={state,cam,opt,rebuildFrame,кадр:()=>frame,setInputViewport,setZoom,
        starRadius,stellarLuminance,markerScale,horizontalIn};`;
new Function(src)();
const P = globalThis.__p;
const ДПР = 2;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };

P.setInputViewport({ w: 1000, h: 2000, dpr: ДПР, cssW: 500, cssH: 1000, topInset: 0, botInset: 0 });
P.opt.pl = true;
/* Вид — Карта, а не Горизонт: размер значка от вида не зависит, а в
   куполе планета под горизонтом просто не проецируется, и проверка
   размеров превратилась бы в проверку того, взошла ли сегодня Венера. */
P.cam.dome = false; P.state.camera.mode = "map";
/* Миг ПРИБИТ. Прежде стенд брал «сейчас», и Венера уходила из поля через
   сутки после написания: проверка размеров молча превращалась в проверку
   того, где сегодня стоят планеты. Размер от даты не зависит — значит и
   стенду дата нужна одна и та же. */
P.cam.date = new Date(Date.UTC(2026, 7, 25, 18, 0));   // владелец мига — камера

/* Кадр, в котором планета заведомо в поле: наводимся на неё же. */
function кадрС(планета, предел, зум){
  P.state.display.magnitudeLimit = предел;
  P.setZoom(зум);
  P.rebuildFrame();
  const небо = (P.кадр().sky.planets || []).find(п => п.id === планета);
  if (небо){
    const г = P.horizontalIn(P.кадр().flat, небо.ra, небо.dec, true);
    P.cam.azimuthNorthDeg = г.az;
    P.cam.altitudeDeg = Math.max(-20, Math.min(90, г.alt));
  }
  P.rebuildFrame();
  return P.кадр();
}
const радиусПланеты = (планета, предел, зум) => {
  const к = кадрС(планета, предел, зум);
  const п = (к.scene.planets || []).find(x => x.id === планета);
  return (п && п.glyphRadiusPx) ? п.glyphRadiusPx/ДПР : null;
};
const радиусЗвезды = (m, предел, зум) => {
  const к = кадрС("venus", предел, зум);          // кадр тот же, звезда — по формуле слоя
  return P.starRadius(m)*P.markerScale(к.flat)/ДПР;
};

const ПРЕДЕЛЫ = [3, 5, 6.5], ЗУМЫ = [0.5, 0.8, 1, 2, 3];

/* ── A: размер планеты не зависит от предела величин ─────────────────── */
console.log('A. Венера не пухнет от того, что человек открыл небо глубже:');
for (const зум of ЗУМЫ){
  const ряд = ПРЕДЕЛЫ.map(п => радиусПланеты("venus", п, зум));
  must(ряд.every(r => r !== null), `×${зум}: Венеры нет в кадре — проверять нечего`);
  const разброс = Math.max(...ряд) - Math.min(...ряд);
  must(разброс < 1e-9,
       `×${зум}: радиус Венеры ${ряд.map(r => r && r.toFixed(1)).join(" / ")} при пределах ${ПРЕДЕЛЫ.join("/")}`);
  if (зум === 1) console.log(`  ×1: ${ряд[0].toFixed(1)} css px при всех трёх пределах`);
}

/* ── B: отношение планета/звезда не зависит от увеличения ────────────── */
console.log('\nB. закон увеличения у планеты и звезды один:');
for (const предел of ПРЕДЕЛЫ){
  const доли = ЗУМЫ.map(з => радиусПланеты("venus", предел, з)/радиусЗвезды(-1.5, предел, з));
  const разброс = Math.max(...доли) - Math.min(...доли);
  must(разброс < 0.05,
       `предел ${предел}: Венера/Сириус ${доли.map(d => d.toFixed(2)).join(" / ")} на зумах ${ЗУМЫ.join("/")}`);
  console.log(`  предел ${предел}: Венера/Сириус ${доли[0].toFixed(2)} на всех зумах`
            + ` (разброс ${разброс.toFixed(3)})`);
}

/* ── C: шкала осталась осмысленной ───────────────────────────────────── */
console.log('\nC. порядок величин не перевернулся:');
{
  const вен = радиусПланеты("venus", 5, 1), юп = радиусПланеты("jupiter", 5, 1);
  const сир = радиусЗвезды(-1.5, 5, 1), ноль = радиусЗвезды(0, 5, 1);
  must(вен > сир, `Венера (−4.3ᵐ) ${вен.toFixed(1)} не крупнее Сириуса (−1.5ᵐ) ${сир.toFixed(1)}`);
  must(сир > ноль, `Сириус ${сир.toFixed(1)} не крупнее звезды 0ᵐ ${ноль.toFixed(1)}`);
  /* Планеты и звёзды считаются РАЗНЫМИ шкалами: у планет своя ступень,
     у звёзд теперь световой закон плюс слабая подсказка. Сравнивать их
     радиусы напрямую больше нельзя — проверяем то, что осмысленно:
     Венера ярче Сириуса и потому крупнее его. */
  must(вен > сир, `Венера ${вен.toFixed(1)} не крупнее Сириуса ${сир.toFixed(1)}`);
  console.log(`  Венера ${вен.toFixed(1)}, Юпитер ${юп ? юп.toFixed(1) : "вне поля"},`
            + ` Сириус ${сир.toFixed(1)}, звезда 0ᵐ ${ноль.toFixed(1)} css px`);
}

/* ── D: предел величин не трогает вид уже видимой звезды ────────────── */
console.log('\nD. предел величин — только порог видимости:');
{
  /* Прежде опорой размера служил сам предел, и звезда 0m росла с 2.74 до
     4.80 css при переходе предела с 3 на 6.5 — не изменившись сама. */
  const зум = 1;
  for (const m of [0, 2, 4]){
    const ряд = [3, 5, 6.5].map(пр => радиусЗвезды(m, пр, зум));
    const разброс = Math.max(...ряд) - Math.min(...ряд);
    must(разброс < 1e-9,
         `${m}m: радиус ${ряд.map(r => r.toFixed(2)).join(" / ")} при пределах 3/5/6.5`);
  }
  console.log(`  0m, 2m и 4m: радиус один и тот же при пределах 3, 5 и 6.5`);
}

/* ── E: величину несёт свет, а не площадь ───────────────────────────── */
console.log('\nE. свет — главный канал, размер — слабая подсказка:');
{
  const L = (m) => P.stellarLuminance(m);
  const R = (m) => P.starRadius(m);
  /* Свет обязан падать заметно: пять величин — вдвое с лишним. */
  const светПять = L(0)/L(5);
  must(светПять > 2 && светПять < 4,
       `свет на пяти величинах меняется в ${светПять.toFixed(2)} раза`);
  /* Размер — слабо, и НАСКОЛЬКО слабо, решает профиль показа: «как
     глазом» 1.15 раза на пять величин, «учебный вид» 1.5. Свет у обоих
     общий — переключатель меняет показ, а не физику. */
  const было = P.state.display.starProfile;
  const ростПрофиля = {};
  for (const пр of ["eye", "learning"]){
    P.state.display.starProfile = пр;
    ростПрофиля[пр] = R(0)/R(5);
  }
  P.state.display.starProfile = было;
  must(Math.abs(ростПрофиля.eye - 1.15) < 0.02,
       `«как глазом»: размер на пяти величинах ×${ростПрофиля.eye.toFixed(2)}`);
  /* «Учебный вид» — язык СТАРОЙ карты, а не третья калибровка нового:
     ступень легаси с постоянной опорой 5. Мерка берётся по ВИДИМОМУ
     диапазону: при пределе 5 звезда 6m и так невидима, и отношение к ней
     ничего не говорит. Числа — из эталона ef17395. */
  const учебный = {};
  P.state.display.starProfile = "learning";
  for (const m of [-1, 0, 2, 4]) учебный[m] = P.starRadius(m);
  P.state.display.starProfile = было;
  must(Math.abs(учебный[-1]/учебный[4] - 3.5) < 0.02,
       `«учебный вид»: r(−1)/r(4) = ${(учебный[-1]/учебный[4]).toFixed(2)}, эталон 3.50`);
  /* И сами ступени, а не только отношение: 6.0 / 5.5 / 3.5 / 1.75. */
  for (const [m, ждём] of [[-1, 7], [0, 6], [2, 4], [4, 2]])
    must(Math.abs(учебный[m] - ждём) < 1e-9,
         `«учебный вид», ${m}m: ступень ${учебный[m]}, эталон ${ждём}`);
  /* Языки должны РАЗЛИЧАТЬСЯ, а не быть двумя настройками одного. */
  must(учебный[-1]/учебный[4] > 2.5*ростПрофиля.eye,
       "профили слились: размерная подсказка у них одного порядка");
  must(ростПрофиля.learning > ростПрофиля.eye + 0.2,
       "профили слились: размерная подсказка у них одна и та же");
  const размерПять = ростПрофиля[было] || ростПрофиля.eye;
  /* Порядок не перевёрнут ни в одном канале. */
  for (const [a, b] of [[-1,0],[0,2],[2,4],[4,6]]){
    must(L(a) >= L(b), `свет: ${a}m не ярче ${b}m`);
    must(R(a) > R(b), `размер: ${a}m не крупнее ${b}m`);
  }
  /* Яркий конец насыщается, а не выпирает: у −1.5m свет тот же, что у −1m. */
  must(L(-1.5) === 1 && L(-1) === 1, "яркий конец не насыщается");
  must(R(-1.5) > R(-1), "у насыщенных по свету звёзд размер их больше не различает");
  console.log(`  свет ${L(-1).toFixed(2)}/${L(0).toFixed(2)}/${L(2).toFixed(2)}`
            + `/${L(4).toFixed(2)}/${L(6).toFixed(2)}, размер на пяти величинах`
            + ` ×${размерПять.toFixed(2)} (было ×6)`);
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nразмер точки: все договоры соблюдены');
if (провалов) process.exit(1);
