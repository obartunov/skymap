/* COMETS-1B. Пыль: пылинка, синдины и синхроны.

   Стенд написан ДО механизма и держит его границы. Главное, что здесь
   проверяется, — пылинка не является ни одной из соседних сущностей:

     ионный хвост   текущая геометрия Солнце — комета, памяти нет
     путь ядра      траектория ядра
     пылинка        событие выброса + β + собственная динамика

   Проверки идут по ВЕКТОРАМ СОСТОЯНИЯ в гелиоцентрике, а не по угловой
   близости после проекции: две разные физики легко сходятся на небе с
   точностью до градуса и расходятся в пространстве. Проекция появляется
   только там, где речь о позиционных углах и об оракуле NEOWISE. */

import { readFileSync } from 'fs';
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
  .replace('window.SKYDATA', 'globalThis.SKYDATA').replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p={COMETS,cometApparition,cometQualityAt,cometHeliocentric,cometVelocity,
  cometNucleusState,cometDustParticle,cometDustGrid,cometSyndynes,cometSynchrones,
  cometDustQualityAt,cometGeocentric,cometIonTailDirection,cometOrbitalPath,
  deriveCometScene,drawCometLayer,state,cam,opt,deriveFrame,setInputViewport,goToApparition};`;
new Function(src)();
const P = globalThis.__p;
let fails = 0, было = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const ok = (t) => { if (fails === было) console.log('  ok    ' + t); было = fails; };
const D = Math.PI/180;
const ЮД = (y, m, d) => { if (m <= 2){ y--; m += 12; }
  const A = Math.floor(y/100), B = 2 - A + Math.floor(A/4);
  return Math.floor(365.25*(y+4716)) + Math.floor(30.6001*(m+1)) + d + B - 1524.5; };
const орбита = (id, ап) => P.cometApparition(id, ап).apparition.orbit;
const дл = (v) => Math.hypot(Math.hypot(v.x, v.y), v.z);
const разн = (a, b) => дл({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const разнV = (a, b) => Math.hypot(Math.hypot(a.vx - b.vx, a.vy - b.vy), a.vz - b.vz);
/* Земля — тем же грубым решением, что и в стенде 1A. */
function земля(jd){
  const T = (jd - 2451545.0)/36525, eps = 23.43929111*D;
  const L = ((280.46646 + 36000.76983*T) % 360)*D, g = ((357.52911 + 35999.05029*T) % 360)*D;
  const lam = L + (1.914602*Math.sin(g) + 0.019993*Math.sin(2*g))*D;
  const R = 1.000001018*(1 - 0.016708634**2)/(1 + 0.016708634*Math.cos(g + (lam - L)));
  return { x: -R*Math.cos(lam), y: -R*Math.sin(lam)*Math.cos(eps), z: -R*Math.sin(lam)*Math.sin(eps) };
}
const норм = v => { const r = дл(v); return { x: v.x/r, y: v.y/r, z: v.z/r }; };
function PA(g, вектор){
  const u = норм(g);
  let с = { x: -u.x*u.z, y: -u.y*u.z, z: 1 - u.z*u.z }; с = норм(с);
  const в = норм({ x: с.y*u.z - с.z*u.y, y: с.z*u.x - с.x*u.z, z: с.x*u.y - с.y*u.x });
  const пр = вектор.x*u.x + вектор.y*u.y + вектор.z*u.z;
  const p = { x: вектор.x - пр*u.x, y: вектор.y - пр*u.y, z: вектор.z - пр*u.z };
  return ((Math.atan2(p.x*в.x + p.y*в.y + p.z*в.z, p.x*с.x + p.y*с.y + p.z*с.z)/D) % 360 + 360) % 360;
}
/* Угловое расстояние от головы, градусы: геоцентрика, как её видит глаз. */
function отЯдра(E, голова, точка){
  const a = норм(голова), b = норм({ x: точка.x - E.x, y: точка.y - E.y, z: точка.z - E.z });
  return Math.acos(Math.max(-1, Math.min(1, a.x*b.x + a.y*b.y + a.z*b.z)))/D;
}

const NEOWISE = орбита('C/2020 F3');
const БОПП    = орбита('C/1995 O1');
const JD19    = ЮД(2020, 7, 19) + 0.5;

/* ── N. СОСТОЯНИЕ ЯДРА ────────────────────────────────────────────────
   Пылинке нужна не только точка, но и скорость. Скорость выведена
   аналитически на всех трёх ветвях; сверяется с численной производной
   из 1A — это перекрёстная проверка двух независимых выводов, а не
   замена одного другим. */
{
  const строки = [];
  for (const c of P.COMETS) for (const a of c.apparitions){
    if (!a.available) continue;
    for (const dt of [-30, -3, 0.4, 12]){
      const jd = a.referenceTime + dt, о = a.orbit;
      const s = P.cometNucleusState(о, jd);
      const h = P.cometHeliocentric(о, jd), v = P.cometVelocity(о, jd);
      must(разн(s, h) < 1e-15, `${c.id}: положение состояния разошлось с cometHeliocentric`);
      const d = Math.hypot(Math.hypot(s.vx - v.x, s.vy - v.y), s.vz - v.z)/дл(v);
      must(d < 1e-6, `${c.id} ${dt}: аналитическая скорость против численной ${d.toExponential(1)}`);
      строки.push(d);
    }
  }
  ok(`состояние ядра: скорость сходится с производной 1A, макс ${Math.max(...строки).toExponential(1)}`);
}

/* ── D1. ГЛАВНЫЙ СТОРОЖ ───────────────────────────────────────────────
   β = 0 — пылинка НЕ отличается от ядра в тот же момент, при любом
   времени выброса. Это ловит подмену «пыль = прошлые положения ядра»:
   при такой подмене частица осталась бы там, где ядро было. */
{
  let максR = 0, максV = 0;
  for (const [имя, о, jd] of [['NEOWISE', NEOWISE, JD19], ['Хейла — Боппа', БОПП, 2450540.0]]){
    for (const возраст of [0.5, 1, 3, 7, 10, 20, 40, 90]){
      const ч = P.cometDustParticle(о, jd, { releaseTime: jd - возраст, beta: 0 });
      const я = P.cometNucleusState(о, jd);
      максR = Math.max(максR, разн(ч, я)); максV = Math.max(максV, разнV(ч, я));
      must(разн(ч, я) < 1e-9,
           `D1 ${имя}, выброс −${возраст} сут: пылинка в ${разн(ч, я).toExponential(1)} AU от ядра`);
      must(разнV(ч, я) < 1e-11, `D1 ${имя} −${возраст}: скорость разошлась`);
    }
  }
  ok(`D1: β=0 → пылинка = ядро, макс ${максR.toExponential(1)} AU, ${максV.toExponential(1)} AU/сут`);
}

/* ── D2 ───────────────────────────────────────────────────────────────
   Момент выброса = момент наблюдения — частица ещё не успела никуда
   уйти, каким бы ни было β. */
{
  let макс = 0;
  for (const beta of [0, 0.01, 0.1, 0.3, 0.6, 1.0]){
    const ч = P.cometDustParticle(NEOWISE, JD19, { releaseTime: JD19, beta });
    const я = P.cometNucleusState(NEOWISE, JD19);
    макс = Math.max(макс, разн(ч, я) + разнV(ч, я));
    must(разн(ч, я) === 0 && разнV(ч, я) === 0,
         `D2 β=${beta}: пылинка отъехала на ${разн(ч, я).toExponential(1)} AU в нулевое время`);
  }
  ok(`D2: releaseTime = observationTime → пылинка = ядро точно (${макс})`);
}

/* ── P. ПРОДОЛЖЕНИЕ ПРОВЕРЯЕТСЯ НЕЗАВИСИМЫМ СЧЁТОМ ─────────────────────
   Универсальная аномалия могла бы быть согласована сама с собой и при
   этом решать не то уравнение. Поэтому здесь второй, ничем не связанный
   с ней интегратор — RK4 прямо по a = −(1−β)·μ·r/|r|³. Совпадение двух
   независимых выводов и есть доказательство, что уравнение то самое. */
{
  const K = 0.01720209895, MU = K*K;
  function rk4(я, dt, beta, h){
    let x = { x: я.x, y: я.y, z: я.z }, v = { x: я.vx, y: я.vy, z: я.vz }, t = 0;
    const mu = MU*(1 - beta);
    const a = p => { const r = дл(p), c = -mu/(r*r*r); return { x: c*p.x, y: c*p.y, z: c*p.z }; };
    const плюс = (p, q, s) => ({ x: p.x + q.x*s, y: p.y + q.y*s, z: p.z + q.z*s });
    while (t < dt - 1e-12){
      const ш = Math.min(h, dt - t);
      const k1v = a(x), k1x = v;
      const k2v = a(плюс(x, k1x, ш/2)), k2x = плюс(v, k1v, ш/2);
      const k3v = a(плюс(x, k2x, ш/2)), k3x = плюс(v, k2v, ш/2);
      const k4v = a(плюс(x, k3x, ш)),   k4x = плюс(v, k3v, ш);
      x = { x: x.x + ш/6*(k1x.x + 2*k2x.x + 2*k3x.x + k4x.x),
            y: x.y + ш/6*(k1x.y + 2*k2x.y + 2*k3x.y + k4x.y),
            z: x.z + ш/6*(k1x.z + 2*k2x.z + 2*k3x.z + k4x.z) };
      v = { x: v.x + ш/6*(k1v.x + 2*k2v.x + 2*k3v.x + k4v.x),
            y: v.y + ш/6*(k1v.y + 2*k2v.y + 2*k3v.y + k4v.y),
            z: v.z + ш/6*(k1v.z + 2*k2v.z + 2*k3v.z + k4v.z) };
      t += ш;
    }
    return x;
  }
  let макс = 0, где = '';
  for (const beta of [0, 0.03, 0.3, 0.6, 1.0])
    for (const возраст of [1, 10, 40]){
      const t0 = JD19 - возраст;
      const ч = P.cometDustParticle(NEOWISE, JD19, { releaseTime: t0, beta });
      const э = rk4(P.cometNucleusState(NEOWISE, t0), возраст, beta, 0.002);
      const d = разн(ч, э);
      if (d > макс){ макс = d; где = `β=${beta}, ${возраст} сут`; }
      must(d < 1e-7, `продолжение против RK4: β=${beta}, ${возраст} сут — ${d.toExponential(1)} AU`);
    }
  ok(`продолжение сходится с независимым RK4, макс ${макс.toExponential(1)} AU (${где})`);
}

/* ── B. β И ВРЕМЯ ВЫБРОСА РАБОТАЮТ ────────────────────────────────────
   Обе оси обязаны быть ЖИВЫМИ. Схлопывание любой из них — это ровно тот
   дефект, ради которого сетка двумерная. */
{
  const в = (b, a) => P.cometDustParticle(NEOWISE, JD19, { releaseTime: JD19 - a, beta: b });
  const я = P.cometNucleusState(NEOWISE, JD19);
  const бета = [0.01, 0.6].map(b => разн(в(b, 10), я));
  must(бета[1]/бета[0] > 10, `β не влияет: 0.01 даёт ${бета[0].toExponential(2)}, 0.6 — ${бета[1].toExponential(2)}`);
  const возр = [2, 20].map(a => разн(в(0.6, a), я));
  must(возр[1]/возр[0] > 10, `время выброса не влияет: ${возр[0].toExponential(2)} против ${возр[1].toExponential(2)}`);
  /* Монотонность: и по β, и по возрасту частица уходит дальше, а не мечется. */
  let м1 = true, м2 = true;
  for (let i = 1; i < 6; i++){
    const bs = [0.01, 0.03, 0.1, 0.3, 0.6, 1.0], as = [1, 3, 7, 10, 20, 40];
    if (разн(в(bs[i], 10), я) <= разн(в(bs[i-1], 10), я)) м1 = false;
    if (разн(в(0.6, as[i]), я) <= разн(в(0.6, as[i-1]), я)) м2 = false;
  }
  must(м1, 'удаление не растёт с β'); must(м2, 'удаление не растёт с возрастом');
  ok(`оси живые: β 0.01→0.6 даёт ${бета[0].toFixed(4)}→${бета[1].toFixed(4)} AU, ` +
     `возраст 2→20 сут ${возр[0].toFixed(4)}→${возр[1].toFixed(4)} AU`);
}

/* ── S. СЕТКА И ОПРЕДЕЛЕНИЯ ───────────────────────────────────────────
   syndyne   = фиксированное β, разное время выброса
   synchrone = фиксированное время выброса, разное β
   Стенд обязан ловить ПЕРЕСТАНОВКУ этих слов, поэтому сетка здесь
   намеренно неквадратная: транспонирование видно уже по длинам. */
{
  const betas = [0.05, 0.3, 0.9], ages = [2, 5, 9, 14, 30];
  const сетка = P.cometDustGrid(NEOWISE, JD19, { betas, ages });
  must(сетка.nodes.length === 3 && сетка.nodes[0].length === 5,
       `сетка ${сетка.nodes.length}×${сетка.nodes[0].length}, а ось β — 3, ось выброса — 5`);
  /* Узел зависит ОТ ОБЕИХ осей: подмена индексов ловится значениями. */
  for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++){
    const у = сетка.nodes[i][j];
    must(у.beta === betas[i] && Math.abs(у.age - ages[j]) < 1e-12,
         `узел [${i}][${j}] несёт β=${у.beta}, возраст ${у.age}`);
    const прямо = P.cometDustParticle(NEOWISE, JD19, { releaseTime: JD19 - ages[j], beta: betas[i] });
    must(разн(у, прямо) === 0, `узел [${i}][${j}] разошёлся с прямым вызовом пылинки`);
  }
  const син = P.cometSyndynes(сетка), синх = P.cometSynchrones(сетка);
  must(син.length === 3 && син[0].nodes.length === 5, `синдин ${син.length} по ${син[0].nodes.length} узлов`);
  must(синх.length === 5 && синх[0].nodes.length === 3, `синхрон ${синх.length} по ${синх[0].nodes.length} узлов`);
  for (const c of син){
    must(new Set(c.nodes.map(n => n.beta)).size === 1, 'у синдины β не постоянно');
    must(new Set(c.nodes.map(n => n.releaseTime)).size === c.nodes.length,
         'у синдины время выброса не меняется');
  }
  for (const c of синх){
    must(new Set(c.nodes.map(n => n.releaseTime)).size === 1, 'у синхроны время выброса не постоянно');
    must(new Set(c.nodes.map(n => n.beta)).size === c.nodes.length, 'у синхроны β не меняется');
  }
  /* И геометрически это разные кривые, а не одна, проведённая дважды. */
  const набор = к => к.nodes.map(n => `${n.x.toFixed(9)},${n.y.toFixed(9)},${n.z.toFixed(9)}`).join('|');
  const все = new Set([...син.map(набор), ...синх.map(набор)]);
  must(все.size === 8, `восемь кривых дали ${все.size} различных — какие-то совпали`);
  /* β вне рабочего диапазона не расширяется молча. */
  must(P.cometDustGrid(NEOWISE, JD19, { betas: [1.4], ages: [5] }) === null,
       'β > 1 принят молча — открыт непроверенный режим отталкивания');
  ok(`сетка 3×5 живёт по обеим осям; 3 синдины по 5 узлов, 5 синхрон по 3; β>1 отвергнут`);
}

/* ── K. КАМЕРА В ДИНАМИКУ НЕ ВХОДИТ ───────────────────────────────────
   То же β, то же время выброса, то же состояние кометы, ДРУГАЯ камера —
   гелиоцентрическое состояние обязано быть тем же самым. Меняться могут
   только экранные координаты. */
{
  const до = P.cometDustParticle(NEOWISE, JD19, { releaseTime: JD19 - 10, beta: 0.6 });
  P.cam.azimuthNorthDeg = 12; P.cam.altitudeDeg = 70; P.cam.dome = false; P.cam.fovDeg = 30;
  const после = P.cometDustParticle(NEOWISE, JD19, { releaseTime: JD19 - 10, beta: 0.6 });
  P.cam.azimuthNorthDeg = 300; P.cam.altitudeDeg = 5; P.cam.dome = true;
  const третье = P.cometDustParticle(NEOWISE, JD19, { releaseTime: JD19 - 10, beta: 0.6 });
  const к = o => JSON.stringify([o.x, o.y, o.z, o.vx, o.vy, o.vz]);
  must(к(до) === к(после) && к(до) === к(третье), 'состояние пылинки поехало от камеры');
  ok('камера в динамику частиц не входит: состояние побитно одно');
}

/* ── O. ОРАКУЛ NEOWISE, 19.07.2020 ────────────────────────────────────
   Разведка считалась на ОКРУГЛЁННЫХ элементах и дала для пыли β=0.6
   возрастом 10 суток около 13°. Здесь полное решение SBDB, и задача не
   подогнать число, а измерить своё и записать разницу.

   Жёстко требуется только главное: пыль — не ион, не «назад по
   движению» и не путь ядра. */
{
  const E = земля(JD19), g = P.cometGeocentric(NEOWISE, JD19, E);
  const ион = P.cometIonTailDirection(NEOWISE, JD19), V = P.cometVelocity(NEOWISE, JD19);
  /* Все смещения считаются ОТ ОДНОГО НАЧАЛА — мгновенного ядра. Первая
     версия этого раздела брала началом голову из cometGeocentric, то
     есть положение на запаздывающий момент, а пылинку — на мгновенный.
     У NEOWISE смещение суточной пылинки 7.3e−5 AU, а сдвиг ядра за время
     света 8.2e−5 AU: смесь двух геометрий разворачивала направление
     свежей пыли на 30°. Направление взгляда g остаётся опорой для PA —
     там разница ниже секунды дуги. */
  const я = P.cometNucleusState(NEOWISE, JD19);
  const от = (т) => ({ x: т.x - я.x, y: т.y - я.y, z: т.z - я.z });
  const след = от(P.cometHeliocentric(NEOWISE, JD19 - 10));
  const пыль = P.cometDustParticle(NEOWISE, JD19, { releaseTime: JD19 - 10, beta: 0.6 });
  const paИон = PA(g, ион), paДв = PA(g, V), paСлед = PA(g, след), paПыль = PA(g, от(пыль));
  const отст = отЯдра(E, g, пыль);
  const врозь = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
  must(врозь(paИон, 37) < 5, `ион ${paИон.toFixed(1)}°, оракул ≈37°`);
  must(врозь(paДв, 87) < 5, `движение ${paДв.toFixed(1)}°, оракул ≈87°`);
  must(врозь(paСлед, 257) < 8, `путь ядра ${paСлед.toFixed(1)}°, оракул ≈257°`);
  must(врозь(paПыль, paИон) > 10, `пыль легла на ионный хвост: ${paПыль.toFixed(1)}° против ${paИон.toFixed(1)}°`);
  must(врозь(paПыль, paДв + 180) > 10, `пыль легла на «назад по движению»`);
  must(врозь(paПыль, paСлед) > 30, `пыль легла на путь ядра: ${paПыль.toFixed(1)}° против ${paСлед.toFixed(1)}°`);
  /* Разведочное число оставлено широким допуском СОЗНАТЕЛЬНО: элементы
     другие, и требовать десятых было бы подгонкой. */
  must(врозь(paПыль, 13) < 8, `пыль β=0.6/10 сут: ${paПыль.toFixed(1)}°, разведка давала ≈13°`);
  /* Предельный случай, который обязан выполняться по физике: только что
     выпущенную пылинку световое давление гонит ПРЯМО ОТ СОЛНЦА, и её
     направление сходится с ионным. Расхождение растёт с возрастом — это
     и есть изгиб хвоста. Проверка не спорит с тем, что пыль ≠ ион: она
     говорит, откуда именно пыль начинает расходиться. */
  const молодая = P.cometDustParticle(NEOWISE, JD19, { releaseTime: JD19 - 0.5, beta: 0.6 });
  const paМол = PA(g, от(молодая));
  must(врозь(paМол, paИон) < 6,
       `свежая пылинка ушла не от Солнца: ${paМол.toFixed(1)}° против иона ${paИон.toFixed(1)}°`);
  must(врозь(paМол, paПыль) > 10,
       `изгиба нет: пыль в 0.5 и в 10 суток лежит на одном луче`);
  ok(`NEOWISE 19.07: ион ${paИон.toFixed(1)}°, движение ${paДв.toFixed(1)}°, ` +
     `путь ${paСлед.toFixed(1)}°, пыль β=.6/10сут ${paПыль.toFixed(1)}° на ${отст.toFixed(2)}° от ядра ` +
     `(разведка на округлённых элементах: 13°/4.43°)`);
}

/* ── H. ВТОРОЙ ОБЪЕКТ: ХЕЙЛА — БОППА ──────────────────────────────────
   Цель не историческая реконструкция, а доказательство, что механизм не
   заточен под NEOWISE: другая орбита, другой наклон, другое расстояние.
   Проверяется то же самое — три сущности расходятся, оси живые. */
{
  const jd = 2450540.0;                        // 01.04.1997 12:00 UT, около перигелия
  const E = земля(jd), g = P.cometGeocentric(БОПП, jd, E);
  const ион = P.cometIonTailDirection(БОПП, jd), V = P.cometVelocity(БОПП, jd);
  /* То же единое начало отсчёта, что и у NEOWISE: мгновенное ядро. */
  const я = P.cometNucleusState(БОПП, jd);
  const от = (т) => ({ x: т.x - я.x, y: т.y - я.y, z: т.z - я.z });
  const след = от(P.cometHeliocentric(БОПП, jd - 10));
  const пыль = P.cometDustParticle(БОПП, jd, { releaseTime: jd - 10, beta: 0.6 });
  const врозь = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
  const paИон = PA(g, ион), paПыль = PA(g, от(пыль)), paСлед = PA(g, след), paДв = PA(g, V);
  must(врозь(paПыль, paИон) > 5, `Боппа: пыль легла на ион (${paПыль.toFixed(1)}° и ${paИон.toFixed(1)}°)`);
  must(врозь(paПыль, paСлед) > 10, `Боппа: пыль легла на путь ядра`);
  /* Предельный случай проверяется и на втором объекте: он про физику, а
     не про NEOWISE. */
  const мол = P.cometDustParticle(БОПП, jd, { releaseTime: jd - 0.5, beta: 0.6 });
  must(врозь(PA(g, от(мол)), paИон) < 6,
       `Боппа: свежая пылинка ушла не от Солнца (${PA(g, от(мол)).toFixed(1)}°)`);
  const б1 = разн(P.cometDustParticle(БОПП, jd, { releaseTime: jd - 10, beta: 0.03 }), я);
  const б2 = разн(P.cometDustParticle(БОПП, jd, { releaseTime: jd - 10, beta: 0.6 }), я);
  must(б2/б1 > 10, `Боппа: β схлопнулось (${б1.toExponential(2)} против ${б2.toExponential(2)})`);
  const c = P.cometDustGrid(БОПП, jd, {});
  must(c && c.nodes.length === 6 && c.nodes[0].length === 6 && c.nodes[5][5],
       'Боппа: сетка по умолчанию не построилась');
  ok(`Хейла — Боппа 1997: ион ${paИон.toFixed(1)}°, движение ${paДв.toFixed(1)}°, ` +
     `путь ${paСлед.toFixed(1)}°, пыль β=.6/10сут ${paПыль.toFixed(1)}° на ${отЯдра(E, g, пыль).toFixed(2)}°`);
}

/* ── Q. КАЧЕСТВО ПРИНАДЛЕЖИТ ОБОИМ МОМЕНТАМ ───────────────────────────
   Длинный хвост тянется в прошлое, и время выброса легко уезжает за
   окно применимости решения. Молчать об этом нельзя. */
{
  const п = P.cometApparition('C/2020 F3');
  const внутри = P.cometDustQualityAt(п.apparition, JD19 - 10, JD19);
  const снаружи = P.cometDustQualityAt(п.apparition, п.apparition.window[0] - 50, JD19);
  must(внутри === 'coarse', `оба момента в окне, а качество ${внутри}`);
  must(снаружи === 'degraded', `выброс вне окна, а качество ${снаружи}`);
  must(P.cometDustQualityAt(п.apparition, JD19, п.apparition.window[1] + 50) === 'degraded',
       'наблюдение вне окна не помечено');
  ok('качество пылинки — худшее из двух моментов, а не качество наблюдения');
}

/* ── E. ДИАГНОСТИЧЕСКАЯ СЦЕНА ─────────────────────────────────────────
   Веер причин на одном кадре: голова, ионный хвост, путь ядра, синдины
   и синхроны — пять РАЗНЫХ сущностей, и на сцене они остаются разными.
   Красоты здесь нет и не должно быть: естественный вид хвостов — это
   COMETS-NATURAL-PRESENTATION-1. */
{
  const { видДляСтенда } = await import('./lib/вид.mjs');
  const вид = видДляСтенда(P, must);
  вид(1000, 1000, 1, { top: 0, bot: 0 });
  const окно = { w: 1000, h: 1000, cssW: 1000, cssH: 1000, dpr: 1 };
  Object.assign(P.state.observer, { body:'earth', latitudeDeg:43.7361, longitudeEastDeg:42.6675,
    air:true, pole:null, spin:null, rotationPeriodMs:null, offset:null });
  P.state.time.instant = new Date(Date.UTC(2020, 6, 19, 12));
  /* Пыль не появляется сама: обычный вид неба её не несёт. */
  P.state.display.comet = { id: 'C/2020 F3', diagnostic: true };
  must(P.deriveFrame(P.state, окно).comet.dust === null, 'пыль появилась без спроса');
  P.state.display.comet = { id: 'C/2020 F3', diagnostic: true, dust: true };
  const к = P.deriveFrame(P.state, окно).comet, п = к.dust;
  must(п && п.syndynes.length === 6 && п.synchrones.length === 6 && п.particles.length === 36,
       `сетка на сцене: ${п && п.syndynes.length}/${п && п.synchrones.length}/${п && п.particles.length}`);
  must(п.syndynes.every(с => с.kind === 'syndyne' && с.points.length === 6),
       'синдина на сцене потеряла имя или узлы');
  must(п.synchrones.every(с => с.kind === 'synchrone' && с.points.length === 6),
       'синхрона на сцене потеряла имя или узлы');
  must(п.syndynes.every(с => с.beta !== undefined && с.age === undefined),
       'у синдины на сцене появился возраст — это ось синхроны');
  must(п.synchrones.every(с => с.age !== undefined && с.beta === undefined),
       'у синхроны на сцене появилось β — это ось синдины');
  must(п.particles.every(ч => Math.abs(дл(ч.dir) - 1) < 1e-12), 'узел сетки не единичный вектор');
  /* Пыль на сцене — не хвост и не путь. */
  const врозь = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
  const paИон = PA(к.head, к.ionTail);
  const дальняя = п.syndynes[4].points[5];     // β=0.6, возраст 40 суток
  const paПыль = PA(к.head, дальняя), paПуть = PA(к.head, к.path[0]);
  must(врозь(paПыль, paПуть) > 20, `пыль на сцене легла на путь ядра: ${paПыль.toFixed(0)}°/${paПуть.toFixed(0)}°`);
  must(врозь(paПыль, paИон) > 5, `пыль на сцене легла на ионный хвост`);
  /* Голова и пыль обязаны жить НА ОДНОМ моменте. Проверяется предельным
     случаем: свежая пылинка на сцене уходит от Солнца, то есть по ионному
     направлению. Если сцена посчитает голову на запаздывающий момент, а
     пылинку на мгновенный, это направление развернёт — у NEOWISE сдвиг за
     время света и суточное смещение пылинки одного порядка. */
  P.state.display.comet = { id: 'C/2020 F3', diagnostic: true, dust: true,
                            dustAges: [0.5, 20], dustBetas: [0.6] };
  const св = P.deriveFrame(P.state, окно).comet;
  must(врозь(PA(св.head, св.dust.particles[0].dir), PA(св.head, св.ionTail)) < 6,
       `свежая пыль на сцене в ${PA(св.head, св.dust.particles[0].dir).toFixed(0)}°, ` +
       `ион в ${PA(св.head, св.ionTail).toFixed(0)}° — голова и пыль на разных моментах`);
  P.state.display.comet = { id: 'C/2020 F3', diagnostic: true, dust: true };
  /* Камера крутится — сцена пыли не шевелится. */
  const слепок = JSON.stringify(п.particles.map(ч => ч.dir));
  P.cam.azimuthNorthDeg = 137; P.cam.altitudeDeg = 20; P.cam.dome = true;
  must(JSON.stringify(P.deriveFrame(P.state, окно).comet.dust.particles.map(ч => ч.dir)) === слепок,
       'сцена пыли поехала от камеры');
  /* Слой рисует оба семейства и узлы, и делает это РАЗНЫМИ штрихами. */
  const холст = () => { const o = { дуг:0, штрихов:0, пунктиров:0, сплошных:0, стиль:[], gradient:0,
    save(){}, restore(){}, beginPath(){}, moveTo(){}, lineTo(){}, closePath(){}, fill(){},
    setLineDash(d){ o._пунктир = d && d.length > 0; },
    stroke(){ o.штрихов++; o.стиль.push(o.strokeStyle); if (o._пунктир) o.пунктиров++; else o.сплошных++; },
    arc(){ o.дуг++; },
    createLinearGradient(){ o.gradient++; return { addColorStop(){} }; } }; return o; };
  P.cam.azimuthNorthDeg = 0; P.cam.altitudeDeg = 45; P.cam.dome = false;
  const кадр = P.deriveFrame(P.state, окно);
  const c1 = холст(); P.drawCometLayer(c1, кадр, P.state.display);
  must(c1.пунктиров >= 6 && c1.сплошных >= 7,
       `семейства не различены штрихом: сплошных ${c1.сплошных}, пунктиров ${c1.пунктиров}`);
  must(new Set(c1.стиль).size >= 4, `на кадре ${new Set(c1.стиль).size} различных цветов линий`);
  must(c1.дуг >= 1 + п.particles.length, `узлы сетки не нарисованы: дуг ${c1.дуг}`);
  /* Без пыли слой рисует прежнее и ничего лишнего: 1A не тронут. */
  P.state.display.comet = { id: 'C/2020 F3', diagnostic: true };
  const c2 = холст(); P.drawCometLayer(c2, P.deriveFrame(P.state, окно), P.state.display);
  must(c2.пунктиров === 0 && c2.дуг === 1, `обычный вид получил пыль: дуг ${c2.дуг}`);
  /* Качество: хвост в 40 суток уходит за окно решения — сцена обязана
     сказать degraded, а не растянуть решение ради длинной кривой. */
  P.state.display.comet = { id: 'C/2020 F3', dust: true, dustAges: [1, 3] };
  must(P.deriveFrame(P.state, окно).comet.dust.quality === 'coarse', 'короткий хвост помечен degraded');
  P.state.display.comet = { id: 'C/2020 F3', dust: true, dustAges: [1, 400] };
  const д = P.deriveFrame(P.state, окно).comet.dust;
  must(д.quality === 'degraded', `выброс за 400 суток до наблюдения, а качество ${д.quality}`);
  must(д.particles.length === 12 && д.particles.some(ч => ч.quality === 'coarse'),
       'узлы внутри окна потеряли своё качество вместе с общим');
  /* Недоступное появление не получает пыли, как не получало и сцены. */
  P.state.display.comet = { id: '1P', apparition: '2061', dust: true };
  must(P.deriveFrame(P.state, окно).comet === null, 'у недоступного появления появилась пыль');
  ok(`сцена: 6 синдин и 6 синхрон, 36 узлов; штрихи ${c1.сплошных} сплошных и ${c1.пунктиров} пунктирных; ` +
     `пыль ${paПыль.toFixed(0)}° против пути ${paПуть.toFixed(0)}° и иона ${paИон.toFixed(0)}°`);
}

console.log(fails ? `\nПРОВАЛОВ: ${fails}` : '\nпыль: договор держится');
process.exit(fails ? 1 : 0);
