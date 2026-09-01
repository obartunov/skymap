/* WHEN-ABOVE-HORIZON-RECON. Разведка. Production не трогает.

   Вопрос, на который отвечаем: КОГДА КОМЕТА НАД ГОРИЗОНТОМ для выбранного
   наблюдателя. Не «когда её видно»: фотометрия кометы не моделируется, и
   высота Солнца рядом — характеристика неба, а не приговор о яркости.

   Почему нельзя взять решатель восхода звезды. У кометы одновременно
   меняются склонение, прямое восхождение и часовой угол. Посчитать RA/Dec
   один раз и приложить формулу восхода — значит решить задачу для другого
   объекта. Насколько другого, меряется здесь же (оракул NEOWISE).

   Устройство решателя двухступенчатое:

     грубый проход   ищем смену знака f(t) = высота(t) − порог
                     и локальные экстремумы рядом с нулём
     уточнение       каждое пересечение доводим ЗАЖАТЫМ решателем

   Ньютона без зажима нет намеренно: у быстро движущейся кометы плохая
   начальная точка уводит корень в соседние сутки. */

import { readFileSync } from 'fs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const пустышка = () => new Proxy(
  { style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false },
    dataset: {}, querySelectorAll: () => [], children: [] },
  { get: (t, k) => k in t ? t[k] : (k === 'getContext'
      ? () => new Proxy({ canvas: {} }, { get: (t2, k2) => k2 in t2 ? t2[k2]
          : (k2 === 'measureText' ? () => ({ width: 7 }) : () => ({ addColorStop(){} })), set: () => true })
      : () => {}), set: () => true });
global.document = new Proxy({}, { get: (t, k) => {
  if (k === 'getElementById' || k === 'createElement') return пустышка;
  if (k === 'querySelectorAll') return () => [];
  if (k === 'body') return new Proxy({ style: { setProperty(){}, removeProperty(){} },
    classList: { add(){}, remove(){}, toggle(){}, contains: () => false } },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : () => {}, set: () => true });
  return () => {};
}, set: () => true });
global.window = { devicePixelRatio: 1, DeviceOrientationEvent: null };
global.innerWidth = 1000; global.innerHeight = 800;
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + '\n' + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA', 'globalThis.SKYDATA').replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p={COMETS,cometApparition,cometGeocentric,cometQualityAt,_кометнаяЗемля,
  horizontalIn,deriveSkyContext,sunSeen,julianDay,createEarthObserver,наблюдательПоказа,
  точкаНаблюдения,state,cam,setInputViewport};`;
new Function(src)();
const P = globalThis.__p;
const D = Math.PI/180;
export const doors = P;

/* ── ЭФЕМЕРИДА И ВЫСОТА ───────────────────────────────────────────────
   Земля берётся ТОЙ ЖЕ дверью, что у сцены кометы (_кометнаяЗемля), а не
   своей формулой: иначе разведка мерила бы другое небо, чем показывает
   карта, и расхождение потом списали бы на решатель. */
export function высотаКометы(о, jd, набл){
  const g = P.cometGeocentric(о, jd, P._кометнаяЗемля(jd));
  const ra = ((Math.atan2(g.y, g.x)*12/Math.PI) + 24) % 24;
  const dec = Math.asin(Math.max(-1, Math.min(1, g.z/Math.hypot(Math.hypot(g.x, g.y), g.z))))/D;
  const ctx = P.deriveSkyContext(new Date((jd - 2440587.5)*86400000), набл);
  return { alt: P.horizontalIn(ctx, ra, dec, false).alt, ra, dec };
}
export function высотаСолнца(jd, набл){
  const S = P.sunSeen(jd, набл);
  const ctx = P.deriveSkyContext(new Date((jd - 2440587.5)*86400000), набл);
  return P.horizontalIn(ctx, S.ra, S.dec, true).alt;
}

/* ── РЕШАТЕЛЬ ─────────────────────────────────────────────────────────
   Наблюдатель — ТОЛЬКО показа: тот, для которого построен кадр. Читать
   state.observer напрямую здесь запрещено, и стенд это стережёт. */
export function надГоризонтом(id, apparitionId, отJD, доJD, наст = {}){
  const порог = наст.thresholdDeg === undefined ? 0 : наст.thresholdDeg;
  const шагМин = наст.coarseMin || 20;
  const точнСек = наст.refineSec || 1;
  const касаниеГрад = наст.grazingDeg === undefined ? 0.5 : наст.grazingDeg;
  const набл = наст.observer || P.наблюдательПоказа(P.state);
  const п = P.cometApparition(id, apparitionId);
  if (!п) return null;
  /* ГРАНИЦА РЕШЕНИЯ. Ищем строго внутри пересечения запроса с окном
     применимости: за ним у нас нет эфемериды, а есть экстраполяция. */
  const w = п.apparition.window;
  const a = Math.max(отJD, w[0]), b = Math.min(доJD, w[1]);
  if (!(b > a)) return { intervals: [], window: w, clipped: true, samples: 0 };
  /* ЗАМОРОЗКА — только для разведки: посчитать RA/Dec один раз и дальше
     вращать их вместе с небом, как поступил бы решатель восхода звезды.
     Ради этого сравнения разведка и затевалась. В production такой ручки
     быть не должно. */
  let замер = 0;
  const замор = наст.frozenAt || null;
  const зам = замор ? высотаКометы(п.apparition.orbit, замор, набл) : null;
  const f = (jd) => {
    замер++;
    if (зам){
      const ctx = P.deriveSkyContext(new Date((jd - 2440587.5)*86400000), набл);
      return P.horizontalIn(ctx, зам.ra, зам.dec, false).alt - порог;
    }
    return высотаКометы(п.apparition.orbit, jd, набл).alt - порог;
  };
  const шаг = шагМин/1440;
  const t = [], v = [];
  for (let x = a; x < b + шаг/2; x += шаг){ const xx = Math.min(x, b); t.push(xx); v.push(f(xx)); }
  /* Зажатый корень: деление пополам с секущей. Ньютона без зажима нет
     намеренно — у быстрой кометы он уходит в соседние сутки. */
  const корень = (x0, x1) => {
    let lo = x0, hi = x1, flo = f(lo), fhi = f(hi);
    for (let i = 0; i < 200 && (hi - lo) > точнСек/86400; i++){
      const s = flo !== fhi ? lo + (hi - lo)*flo/(flo - fhi) : (lo + hi)/2;
      const m = (s > lo && s < hi) ? s : (lo + hi)/2;
      const fm = f(m);
      if ((flo <= 0) === (fm <= 0)){ lo = m; flo = fm; } else { hi = m; fhi = fm; }
    }
    return (lo + hi)/2;
  };
  /* Максимум внутри интервала — золотым сечением. Серединой не считаем:
     у движущегося объекта кульминация не обязана быть посередине, и
     насколько не обязана, меряется в разведке. */
  const максимум = (x0, x1) => {
    const φ = (Math.sqrt(5) - 1)/2;
    let lo = x0, hi = x1;
    let c = hi - φ*(hi - lo), d = lo + φ*(hi - lo), fc = f(c), fd = f(d);
    for (let i = 0; i < 120 && (hi - lo) > точнСек/86400; i++){
      if (fc > fd){ hi = d; d = c; fd = fc; c = hi - φ*(hi - lo); fc = f(c); }
      else       { lo = c; c = d; fc = fd; d = lo + φ*(hi - lo); fd = f(d); }
    }
    const m = (lo + hi)/2;
    return { jd: m, alt: f(m) + порог };
  };
  const интервалы = [];
  let начало = v[0] > 0 ? { jd: a, отГраницы: true } : null;
  const касания = [];
  for (let i = 1; i < t.length; i++){
    if (v[i-1] <= 0 && v[i] > 0) начало = { jd: корень(t[i-1], t[i]), отГраницы: false };
    else if (v[i-1] > 0 && v[i] <= 0 && начало){
      интервалы.push({ start: начало.jd, end: корень(t[i-1], t[i]),
                       startsAtSolutionBoundary: начало.отГраницы, endsAtSolutionBoundary: false });
      начало = null;
    }
    /* КАСАНИЕ. Одной смены знака мало: кривая может подойти к порогу и
       вернуться, не сменив знака. Такое событие мы НЕ выдаём за интервал
       — помечаем как grazing и оставляем решать человеку. */
    if (i + 1 < t.length && v[i] < v[i-1] === false && v[i] > v[i+1] &&
        v[i] < 0 && v[i] > -касаниеГрад){
      const м = максимум(t[i-1], t[i+1]);
      if (м.alt - порог > -касаниеГрад && м.alt - порог <= 0)
        касания.push({ jd: м.jd, alt: м.alt, grazing: true });
    }
  }
  if (начало) интервалы.push({ start: начало.jd, end: b,
                               startsAtSolutionBoundary: начало.отГраницы,
                               endsAtSolutionBoundary: true });
  for (const и of интервалы){
    const м = максимум(и.start, и.end);
    и.maxAltitude = м.alt; и.maxAt = м.jd;
    и.sunAtStart = высотаСолнца(и.start, набл);
    и.sunAtMax = высотаСолнца(м.jd, набл);
    и.sunAtEnd = высотаСолнца(и.end, набл);
    и.hours = (и.end - и.start)*24;
    /* Доля окна с тёмным небом — ГЕОМЕТРИЯ освещённости, не приговор. */
    let тёмных = 0, всего = 0;
    for (let x = и.start; x <= и.end; x += Math.min(шаг, (и.end - и.start)/12 || шаг)){
      всего++; if (высотаСолнца(x, набл) < -6) тёмных++;
    }
    и.darkFraction = всего ? тёмных/всего : 0;
  }
  return { intervals: интервалы, grazing: касания, window: w,
           clipped: a > отJD || b < доJD, samples: t.length, evaluations: замер,
           observerLat: набл.latitudeDeg };
}
const дата = (jd) => new Date((jd - 2440587.5)*86400000).toISOString().slice(0, 16).replace('T', ' ');
export { дата };
