/* deriveFrame: кадр — чистая функция состояния и окна.
   Три контракта, прибитые здесь:
     1) детерминизм — одно состояние даёт побитно один кадр;
     2) чистота — вывод кадра не трогает ни state, ни view;
     3) адаптер честен — rebuildFrame переписывает во view ровно то,
        что возвращает deriveFrame.
   Небесная часть — frame.sky (computeSkyState): Солнце, яркость,
   предел величин, лунная засветка; эталон физики — pyephem. */

import { readFileSync } from 'fs';
import * as свояФС from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

global.document = new Proxy({}, { get: (t, k) => {
  if (k === 'getElementById' || k === 'createElement') return () => new Proxy(
    { style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false },
      dataset: {}, querySelectorAll: () => [], children: [] },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : (k2 === 'getContext'
        ? () => new Proxy({ canvas: {} }, { get: (t3, k3) => k3 in t3 ? t3[k3]
            : (k3 === 'measureText' ? () => ({ width: 7 }) : () => ({ addColorStop(){} })), set: () => true })
        : () => {}), set: () => true });
  if (k === 'querySelectorAll') return () => [];
  if (k === 'body') return new Proxy({ style: { setProperty(){}, removeProperty(){} },
    classList: { add(){}, remove(){}, toggle(){}, contains: () => false } },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : () => {}, set: () => true });
  return () => {};
}, set: () => true });
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + '\n' + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA', 'globalThis.SKYDATA')
  .replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p={state,cam,opt,deriveFrame,drawAntitwilightLayer,setInputViewport,horizontalPolyTransform,
  setSkyViewPreset,setMagnitudeLimit,shadowBoundaryDeg,кадр:()=>frame};`;
new Function(src)();
const P = globalThis.__p;

let fails = 0, былоПровалов = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const ok = (t) => { if (fails === былоПровалов) console.log('  ok    ' + t); былоПровалов = fails; };
const вид = видДляСтенда(P, must);
вид(1400, 1400, 1, { top: 0, bot: 0 });
const окно = { w: 1400, h: 1400, cssW: 1400, cssH: 1400, dpr: 1 };

Object.assign(P.state.observer, { body:'earth', latitudeDeg:43.7361, longitudeEastDeg:42.6675,
  air:true, pole:null, spin:null, rotationPeriodMs:null, offset:null });

/* Приборы приёмки, не производственный код: перехватываем заливки слоя и
   СКЛАДЫВАЕМ их в точке неба, как это сделал бы холст. Меряем то, что
   увидит человек, а не веса внутри модели. */
function снятьСлой(){
  const куски = [];
  let цвет = null;
  const c = { set fillStyle(v){ цвет = v; }, get fillStyle(){ return цвет; },
    save(){}, restore(){}, beginPath(){ c._p = []; },
    moveTo(x,y){ c._p = [[x,y]]; }, lineTo(x,y){ c._p.push([x,y]); }, closePath(){},
    fill(){ const m = /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/.exec(цвет);
            if (m && c._p && c._p.length === 4)
              куски.push({ т: c._p.map(p=>({x:p[0],y:p[1]})),
                           r:+m[1], g:+m[2], b:+m[3], a:+m[4] }); },
    arc(){}, stroke(){}, _p: null };
  return { c, куски };
}
const гориз = (кадр, azDeg, altDeg) => P.horizontalPolyTransform(кадр.xf)(azDeg, altDeg);
const внутри = (т, x, y) => {
  let в = false;
  for (let i = 0, j = 3; i < 4; j = i++){
    const a = т[i], b = т[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x-a.x)*(y-a.y)/(b.y-a.y) + a.x) в = !в;
  }
  return в;
};
/* Небо в точке: слой кладётся на нейтральную подложку, потому что меряем
   вклад САМОГО слоя, а не общую зарю. */
function небоВ(куски, кадр, azDeg, altDeg){
  const v = гориз(кадр, azDeg, altDeg);
  if (!v || v.y <= кадр.xf.cut) return null;
  const p = { x:0, y:0 }; кадр.xf.project(v, p);
  let R = 128, G = 132, B = 140;
  for (const к of куски){
    if (!внутри(к.т, p.x, p.y)) continue;
    R = R*(1-к.a) + к.r*к.a; G = G*(1-к.a) + к.g*к.a; B = B*(1-к.a) + к.b*к.a;
  }
  return { L: (0.2126*R + 0.7152*G + 0.0722*B)/255, RB: (R-B)/255 };
}
function профиль(кадр, куски, azDeg){
  const строки = [];
  for (let alt = 0.5; alt <= 26; alt += 0.5){
    const s = небоВ(куски, кадр, azDeg, alt);
    if (s) строки.push({ alt, ...s });
  }
  const макс = (f) => строки.reduce((a,b) => f(b) > f(a) ? b : a, строки[0]).alt;
  const мин = (f) => строки.reduce((a,b) => f(b) < f(a) ? b : a, строки[0]).alt;
  let ноль = null;
  for (let i = 1; i < строки.length; i++)
    if (строки[i-1].RB < 0 && строки[i].RB >= 0){ ноль = строки[i].alt; break; }
  /* Порог значимости: когда явление почти погасло, наибольшая краснота —
     это уже шум измерения, и «высота максимума» ничего не означает. Без
     порога искатель цеплялся за случайную точку и выдавал 18…25°, а
     следом 0.5°, будто пояс прыгает. Ниже порога честный ответ — «нет». */
  const ПОРОГ_КРАСНОТЫ = 0.01;
  const пикАльт = макс(s => s.RB);
  const пикRB = строки.find(s => s.alt === пикАльт).RB;
  const значим = пикRB >= ПОРОГ_КРАСНОТЫ;
  const пик = значим ? пикАльт : null;
  let спад = null;
  if (значим) for (const s of строки) if (s.alt > пик && s.RB < пикRB*0.5){ спад = s.alt; break; }
  return { нижнийМакс: макс(s => s.alt < 3 ? s.L : -1), минЯркости: мин(s => s.L),
           ноль, пикКрасноты: пик, пикRB, спад, строки };
}
function кадрИСлой(мс, аз){
  P.state.time.instant = new Date(мс);
  P.cam.dome = true; P.cam.azimuthNorthDeg = аз; P.cam.altitudeDeg = 13;
  const кадр = P.deriveFrame(P.state, окно);
  const { c, куски } = снятьСлой();
  P.drawAntitwilightLayer(c, кадр, P.state.display);
  return { кадр, куски };
}

/* A. ПОРЯДОК ЗОН НА FIXTURE КГО. Оракул структуры: проверяем порядок и
   примерный масштаб, а не десятые доли градуса. Видимый гребень выше
   истинного горизонта, поэтому измеренные на снимке абсолютные высоты
   точным пиксельным оракулом быть не могут. */
P.setSkyViewPreset('visible');
{
  const КГО = Date.UTC(2026, 7, 22, 16, 10, 10);
  const { кадр, куски } = кадрИСлой(КГО, 108.4);
  const анти = кадр.sky.antitwilight;
  must(анти, 'на fixture КГО антисумерек нет вовсе');
  const п = [-18, 0, 18].map(d => профиль(кадр, куски, (108.4 + d + 360)%360));
  for (const пр of п){
    must(пр.минЯркости < пр.ноль, `минимум яркости ${пр.минЯркости}° не ниже нуля красноты ${пр.ноль}°`);
    must(пр.ноль !== null && пр.ноль < пр.пикКрасноты,
         `ноль красноты ${пр.ноль} не ниже максимума ${пр.пикКрасноты}`);
    must(пр.пикКрасноты > 3 && пр.пикКрасноты < 12,
         `максимум розового вне разумного масштаба: ${пр.пикКрасноты}°`);
    must(пр.спад !== null && пр.спад > пр.пикКрасноты, 'пояс не гаснет кверху');
  }
  /* Нижняя часть профиля — та, ради которой делалась калибровка. Границы
     широкие: это масштаб, заданный КГО, а не координаты из снимка. */
  const с = п[1];
  const цветМин = с.строки.reduce((a,b) => b.RB < a.RB ? b : a, с.строки[0]);
  const ниже = с.строки.filter(t => t.alt < цветМин.alt);
  const свечение = ниже.length ? ниже.reduce((a,b) => b.L > a.L ? b : a, ниже[0]) : null;
  must(свечение !== null, 'под минимумом цвета нет нижнего свечения вовсе');
  must(цветМин.alt >= 1.5 && цветМин.alt <= 4.5,
       `минимум ЦВЕТА на ${цветМин.alt}° — тень не отделилась от полосы у горизонта`);
  must(свечение && свечение.L > с.строки[Math.round(цветМин.alt*2) - 1].L,
       'у горизонта не светлее, чем в минимуме цвета');
  must(с.ноль >= 3.5 && с.ноль <= 6.5, `ноль красноты на ${с.ноль}°`);
  must(с.пикКрасноты >= 6 && с.пикКрасноты <= 10, `максимум розового на ${с.пикКрасноты}°`);
  must(с.спад >= 11 && с.спад <= 18, `спад пояса на ${с.спад}°`);
  /* Синяя полоса обязана быть СОПОСТАВИМА с розовым по насыщенности:
     именно она делает пояс поясом. Ослабь тень — и пояс повиснет прямо
     над горизонтом без синевы под ним, что и было видно на первых
     кадрах. Плюс сама полоса у горизонта не должна быть синее тени. */
  const глубина = -цветМин.RB, высота = с.пикRB;
  /* Порог взят с самого снимка КГО: там отношение глубины синевы к
     высоте розового по трём срезам 0.68 / 0.70 / 1.15. */
  must(глубина > высота*0.6, `синева слаба против розового: ${глубина.toFixed(3)} против ${высота.toFixed(3)}`);
  must(свечение.RB > цветМин.RB + 0.008,
       `полоса у горизонта не менее синяя, чем тень: ${свечение.RB.toFixed(3)} против ${цветМин.RB.toFixed(3)}`);
  ok(`КГО: свечение ${свечение ? свечение.alt : '—'}°, минимум цвета ${цветМин.alt}°, `
     + `минимум яркости ${с.минЯркости}°, ноль ${с.ноль}°, максимум ${с.пикКрасноты}°, спад ${с.спад}°`);
}

/* B. НИЖНЯЯ ПОЛОСА: direct = 0 у горизонта НЕ означает самый тёмный
   пиксель. Ниже минимума яркость обязана возвращаться. */
{
  const { кадр, куски } = кадрИСлой(Date.UTC(2026, 7, 22, 16, 10, 10), 108.4);
  const пр = профиль(кадр, куски, 108.4);
  const низ = пр.строки.find(s => s.alt === 0.5), мин = пр.строки.find(s => s.alt === пр.минЯркости);
  must(низ.L > мин.L, `у горизонта не светлее минимума: ${низ.L.toFixed(4)} против ${мин.L.toFixed(4)}`);
  must(пр.минЯркости > 0.5 && пр.минЯркости < 6,
       `минимум яркости не там, где синяя полоса: ${пр.минЯркости}°`);
  ok(`нижняя полоса есть: L(0.5°) ${низ.L.toFixed(4)} против минимума ${мин.L.toFixed(4)} на ${пр.минЯркости}°`);
}

/* C. ДВИЖЕНИЕ: структура едет вверх, а не густеет на месте. */
{
  const ряд = [];
  for (const [ч, м] of [[16, 2], [16, 7], [16, 12], [16, 17]]){
    const { кадр, куски } = кадрИСлой(Date.UTC(2026, 7, 22, ч, м), 108.4);
    const пр = профиль(кадр, куски, 108.4);
    ряд.push({ sunAlt: кадр.sky.sunAlt, мин: пр.минЯркости, пик: пр.пикКрасноты, ноль: пр.ноль });
    if (process.env.PROFILE) console.log('      sunAlt', кадр.sky.sunAlt.toFixed(2), 'пикRB', пр.пикRB.toFixed(4), 'пик', пр.пикКрасноты);
    must(пр.пикКрасноты !== null,
         `при sunAlt ${кадр.sky.sunAlt.toFixed(1)}° пояс уже неразличим — момент вне окна явления`);
  }
  must(ряд.every((r,i) => i === 0 || r.мин >= ряд[i-1].мин), 'минимум не поднимается');
  must(ряд.every((r,i) => i === 0 || r.пик >= ряд[i-1].пик), 'максимум розового не поднимается');
  must(ряд[3].пик > ряд[0].пик + 1, `пояс почти не сдвинулся: ${ряд[0].пик}° → ${ряд[3].пик}°`);
  /* Ряд намеренно взят внутри окна явления: сравнивать положение пояса
     там, где пояса уже нет, бессмысленно — этому учит кадр на −8.7°. */
  ok('движется: ' + ряд.map(r => `${r.sunAlt.toFixed(1)}°→пик ${r.пик}°`).join(', '));
}

/* D. ВОРОТА: только «Как видно», только воздух, только Горизонт. */
{
  const сколько = () => {
    const кадр = P.deriveFrame(P.state, окно);
    const { c, куски } = снятьСлой();
    P.drawAntitwilightLayer(c, кадр, P.state.display);
    return куски.length;
  };
  P.state.time.instant = new Date(Date.UTC(2026, 7, 22, 16, 10, 10));
  P.cam.dome = true; P.cam.azimuthNorthDeg = 108.4; P.cam.altitudeDeg = 13;
  P.setSkyViewPreset('visible');
  const есть = сколько();
  must(есть > 0, 'в «Как видно» антисумерек нет');
  P.setSkyViewPreset('learning');
  must(сколько() === 0, 'в учебном виде антисумерки всё равно рисуются');
  P.setSkyViewPreset('visible');
  P.state.observer.air = false;
  must(сколько() === 0, 'без атмосферы антисумерки рисуются');
  P.state.observer.air = true;
  P.cam.dome = false;
  must(сколько() === 0, 'в Карте антисумерки рисуются');
  P.cam.dome = true;
  must(сколько() === есть, 'после возврата ворот слой не вернулся');
  ok(`ворота держат: ${есть} заливок в «Как видно», 0 в учебном, без воздуха и в Карте`);
}

/* E. ТЕНЬ — ИЗ ПОЛЯ, А НЕ ПОЛОСА. Две проверки сразу: у профиля не
   должно быть ступени (жёсткой границы), и глубина затемнения на
   фиксированной высоте обязана меняться с высотой Солнца. Иначе кто-то
   нарисует прямоугольник «ниже трёх градусов темно» и стенд смолчит. */
{
  P.setSkyViewPreset('visible'); P.state.observer.air = true; P.cam.dome = true;
  const { кадр, куски } = кадрИСлой(Date.UTC(2026, 7, 22, 16, 10, 10), 108.4);
  const пр = профиль(кадр, куски, 108.4);
  /* «Жёсткая граница» — это не большой перепад сам по себе: переход
     синее→розовое у настоящих антисумерек и правда крутой. Ступень видна
     тем, что один шаг много больше ТИПИЧНОГО в той же области. Меряем в
     полосе 1…15°, где явление живёт, и сравниваем с медианой. */
  const шаги = [];
  for (let i = 1; i < пр.строки.length; i++)
    if (пр.строки[i].alt >= 1 && пр.строки[i].alt <= 15)
      шаги.push({ alt: пр.строки[i].alt, d: Math.abs(пр.строки[i].L - пр.строки[i-1].L) });
  const d = шаги.map(x => x.d);
  const первыйМакс = Math.max(...d);
  let второйМакс = 0, где = null;
  for (let i = 1; i < d.length; i++)
    if (Math.abs(d[i] - d[i-1]) > второйМакс){ второйМакс = Math.abs(d[i] - d[i-1]); где = шаги[i].alt; }
  const отн = второйМакс/Math.max(первыйМакс, 1e-9);
  if (process.env.PROFILE) for (const s2 of пр.строки)
    console.log(`      ${s2.alt.toFixed(1)}  L ${s2.L.toFixed(4)}  R−B ${s2.RB.toFixed(4)}`);
  /* У ступени наклон меняется РЫВКОМ: второй разностный максимум
     сравним с первым. У плавного перехода он много меньше. */
  must(отн < 0.75, `на ${где}° наклон меняется рывком (${отн.toFixed(2)} от наибольшего шага) — жёсткая граница`);
  const глубина = (мс) => {
    const { кадр: к, куски: кс } = кадрИСлой(мс, 108.4);
    const s = небоВ(кс, к, 108.4, 4);
    return s ? s.L : null;
  };
  const рано = глубина(Date.UTC(2026, 7, 22, 16, 6));
  const поздно = глубина(Date.UTC(2026, 7, 22, 16, 26));
  must(Math.abs(рано - поздно) > 0.005,
       `затемнение на 4° не зависит от высоты Солнца: ${рано.toFixed(4)} против ${поздно.toFixed(4)}`);
  ok(`тень плавная (перелом ${отн.toFixed(2)} от наибольшего шага), глубина на 4° `
     + `меняется ${рано.toFixed(3)} → ${поздно.toFixed(3)}`);
}

/* F. ДОСТИЖИМОСТЬ СОСТОЯНИЯ. Урок, оплаченный настоящей ошибкой: первые
   снимки для приёмки были сняты при sunAlt −8.7° и −13°, когда явления
   уже нет, и розовое у горизонта на них — базовая заря, а не пояс.
   Впредь приёмка транзиентного явления начинается с вопроса, находится
   ли система во временном окне вообще. */
{
  P.setSkyViewPreset('visible'); P.state.observer.air = true; P.cam.dome = true;
  const вес = (ч, м) => {
    P.state.time.instant = new Date(Date.UTC(2026, 7, 29, ч, м));
    const т = P.deriveFrame(P.state, окно).sky.antitwilight;
    return т ? т.weight : 0;
  };
  const в1 = вес(15, 59), в2 = вес(16, 36), в3 = вес(17, 3);
  must(в1 > 0.5, `при sunAlt около −2° явления почти нет: вес ${в1.toFixed(3)}`);
  must(в2 < 0.2, `при sunAlt около −8.7° явление всё ещё сильное: вес ${в2.toFixed(3)}`);
  must(в3 === 0, `при sunAlt около −13° явление не исчезло: вес ${в3.toFixed(3)}`);
  ok(`окно явления: вес ${в1.toFixed(2)} → ${в2.toFixed(2)} → ${в3.toFixed(2)} при −2.3° → −8.7° → −13°`);
}

/* G. КРАЙ СЕТКИ. Показ обязан гаснуть ДО своей полуширины, иначе
   получится прямое ребро — такая же жёсткая граница, как полоса. */
{
  const { кадр, куски } = кадрИСлой(Date.UTC(2026, 7, 22, 16, 10, 10), 108.4);
  const анти = кадр.sky.antitwilight;
  const предел = анти.azOffsets[анти.azOffsets.length-1];
  const в = (d) => небоВ(куски, кадр, (анти.antiAzDeg + d + 360)%360, 2);
  const внутри2 = в(20), край = в(предел - 1);
  must(внутри2 && край, 'край сетки не попал в кадр');
  const глубина = (s) => Math.abs(s.L - 0.5157);          // 0.5157 — нейтральная подложка
  must(глубина(край) < глубина(внутри2)*0.25,
       `у края сетки слой ещё силён: ${глубина(край).toFixed(4)} против ${глубина(внутри2).toFixed(4)}`);
  ok(`к краю сетки показ гаснет: вклад ${(глубина(край)/глубина(внутри2)*100).toFixed(0)}% от внутреннего`);
}

/* H. КОНТУР ДУГИ БЕЗ ФАСЕТОК. Высота, на которой краснота переходит
   через ноль, обязана меняться по азимуту ПЛАВНО: у грубой тесселяции
   она стоит ступенями по столбцам сетки. */
{
  const { кадр, куски } = кадрИСлой(Date.UTC(2026, 7, 22, 16, 10, 10), 108.4);
  const анти = кадр.sky.antitwilight;
  const контур = [];
  for (let d = -60; d <= 60; d += 4){
    const az = (анти.antiAzDeg + d + 360)%360;
    let ноль = null;
    for (let alt = 0.5; alt <= 20; alt += 0.25){
      const s = небоВ(куски, кадр, az, alt);
      if (s && s.RB >= 0){ ноль = alt; break; }
    }
    контур.push({ d, ноль });
  }
  const годные = контур.filter(t => t.ноль !== null);
  must(годные.length > 20, `контур почти не прослеживается: ${годные.length} точек`);
  let рывок = 0, где = null;
  for (let i = 2; i < годные.length; i++){
    const вт = Math.abs((годные[i].ноль - годные[i-1].ноль) - (годные[i-1].ноль - годные[i-2].ноль));
    if (вт > рывок){ рывок = вт; где = годные[i].d; }
  }
  must(рывок <= 0.75, `на Δaz=${где}° контур ломается на ${рывок.toFixed(2)}° — фасетка`);
  ok(`контур дуги плавный: наибольший перелом ${рывок.toFixed(2)}° на ${годные.length} азимутах`);
}

console.log(fails ? `\nПРОВАЛОВ: ${fails}` : '\nантисумерки: договор держится');
process.exit(fails ? 1 : 0);
