/* COMETS-NATURAL-PRESENTATION-1. Натуральный вид: приёмка ПО ПОЛЮ.

   Счёт вызовов холста здесь уже ничего не доказывает: вопрос не «нарисовал
   ли слой», а «что получилось». Поэтому приёмка идёт по буферам поля
   показа — кома, пыль и ион лежат в нём отдельными слоями, и их можно
   мерить порознь.

   Договор, который держит этот стенд:

     геометрия хвоста физически обусловлена,
     относительная яркость пока — калибровка показа.

   Поэтому здесь нет ни одной проверки вида «яркость совпала с фотографией».
   Проверяются ОТНОШЕНИЯ, которые обязаны следовать из физики: где центр,
   куда вытянуто, что шире, что длиннее, что от чего не зависит. */

import { readFileSync } from 'fs';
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
global.innerWidth = 1000; global.innerHeight = 800;
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + '\n' + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA', 'globalThis.SKYDATA').replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p={COMETS,cometApparition,cometNaturalGeometry,cometDustField,
  dustPresentationWeight,cometPresentationField,drawCometLayer,cometIonTailDirection,
  КОМЕТА_ВИД,
  state,cam,opt,deriveFrame,setInputViewport,goToApparition,setFov};`;
new Function(src)();
const P = globalThis.__p;
let fails = 0, было = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const ok = (t) => { if (fails === было) console.log('  ok    ' + t); было = fails; };
const D = Math.PI/180;

const вид = видДляСтенда(P, must);
вид(900, 900, 1, { top: 0, bot: 0 });
const окно = { w: 900, h: 900, cssW: 900, cssH: 900, dpr: 1 };
Object.assign(P.state.observer, { body:'earth', latitudeDeg:43.7361, longitudeEastDeg:42.6675,
  air:true, pole:null, spin:null, rotationPeriodMs:null, offset:null });

/* Кадр объекта: перейти публичной дверью и вернуть кадр с полем. */
function кадрКометы(id, ап, доп){
  /* Карта, а не купол: диагностике и приёмке нужна вся сфера, иначе
     половина веера уходит под горизонт и мерить нечего. */
  P.cam.dome = false;
  P.state.display.comet = Object.assign({ id, apparition: ап }, доп || {});
  const р = P.goToApparition(id, ап);
  /* Поле зрения ставится ОТДЕЛЬНЫМ обычным действием. Прежде его молча
     ставила дверь перехода (setFov(45) внутри goToComet), и стенд об
     этом не знал: строка ниже писала в несуществующее поле и ничего не
     делала. Дверь осталась одна и лишних побочных действий не имеет —
     значит наводку зовём сами. */
  P.setFov((доп && доп.fov) || 55);
  must(р, `${id}: goToApparition ничего не вернул`);
  P.state.display.comet = Object.assign({ id, apparition: ап }, доп || {});
  const кадр = P.deriveFrame(P.state, окно);
  return { кадр, поле: P.cometPresentationField(кадр) };
}
/* Моменты слоя буфера: центр тяжести, главная ось, ширина поперёк неё. */
function моменты(буф, W, H, порог){
  let s = 0, sx = 0, sy = 0, макс = 0;
  for (const v of буф) макс = Math.max(макс, v);
  const п = макс*(порог === undefined ? 0.02 : порог);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    const v = буф[y*W + x];
    if (v <= п) continue;
    s += v; sx += v*x; sy += v*y;
  }
  if (!(s > 0)) return null;
  const cx = sx/s, cy = sy/s;
  let mxx = 0, myy = 0, mxy = 0, ячеек = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    const v = буф[y*W + x];
    if (v <= п) continue;
    ячеек++;
    mxx += v*(x - cx)**2; myy += v*(y - cy)**2; mxy += v*(x - cx)*(y - cy);
  }
  mxx /= s; myy /= s; mxy /= s;
  const угол = 0.5*Math.atan2(2*mxy, mxx - myy);
  const о = Math.sqrt(Math.max(0, ((mxx + myy) + Math.hypot(mxx - myy, 2*mxy))/2));
  const п2 = Math.sqrt(Math.max(0, ((mxx + myy) - Math.hypot(mxx - myy, 2*mxy))/2));
  return { сумма: s, cx, cy, макс, ячеек, ось: ((угол/D) % 180 + 180) % 180,
           вдоль: о, поперёк: п2 };
}
const врозь = (a, b) => { let d = Math.abs(a - b) % 180; return d > 90 ? 180 - d : d; };
/* Позиционный угол направления относительно головы: 0° север, 90° восток. */
function PAотГоловы(u, v){
  const н = w => { const r = Math.hypot(Math.hypot(w.x, w.y), w.z); return { x: w.x/r, y: w.y/r, z: w.z/r }; };
  const с = н({ x: -u.x*u.z, y: -u.y*u.z, z: 1 - u.z*u.z });
  const в = н({ x: с.y*u.z - с.z*u.y, y: с.z*u.x - с.x*u.z, z: с.x*u.y - с.y*u.x });
  const пр = v.x*u.x + v.y*u.y + v.z*u.z;
  const p = { x: v.x - пр*u.x, y: v.y - пр*u.y, z: v.z - пр*u.z };
  return ((Math.atan2(p.x*в.x + p.y*в.y + p.z*в.z, p.x*с.x + p.y*с.y + p.z*с.z)/D) % 360 + 360) % 360;
}
let сводка = '';

/* ── 1. КОМА, А НЕ ЯДРО ───────────────────────────────────────────────
   В обычном масштабе ядро не разрешается. Нужны яркое сгущение в центре,
   мягкий спад и растворение в небе — но не диск с кромкой. */
{
  const { кадр, поле } = кадрКометы('C/2020 F3', '2020');
  must(поле, 'поля показа нет');
  const к = поле.coma, W = поле.w;
  const цх = Math.round(поле.head.x), цy = Math.round(поле.head.y);
  const центр = к[цy*W + цх];
  let макс = 0; for (const v of к) макс = Math.max(макс, v);
  must(центр >= макс*0.98, `максимум комы не в голове (${центр.toFixed(3)} против ${макс.toFixed(3)})`);
  /* Спад наружу — статистически монотонный по кольцам. */
  const кольца = [];
  for (let r = 1; r <= 10; r++){
    let s = 0, n = 0;
    for (let a = 0; a < 64; a++){
      const x = Math.round(цх + r*Math.cos(a*Math.PI/32)), y = Math.round(цy + r*Math.sin(a*Math.PI/32));
      if (x < 0 || y < 0 || x >= W || y >= поле.h) continue;
      s += к[y*W + x]; n++;
    }
    if (n) кольца.push(s/n);
  }
  let монотонно = true;
  for (let i = 1; i < кольца.length; i++) if (кольца[i] > кольца[i-1]*1.001) монотонно = false;
  must(монотонно, 'кома не спадает наружу: ' + кольца.map(v => v.toFixed(3)).join(' '));
  /* Не диск. Мерить это надо на ПОКАЗАННОЙ яркости, а не на сыром поле:
     профиль может спадать сколь угодно правильно, а тональная кривая всё
     равно превратит его в белый круг с кромкой. Именно так и вышло на
     первой калибровке, и картинка это показала раньше цифры. */
  const тон = I => 1 - Math.exp(-P.КОМЕТА_ВИД.усиление*Math.pow(Math.max(0, I), P.КОМЕТА_ВИД.гамма));
  const альфа = кольца.map(тон);
  must(альфа[0] > 0.25, `кома почти не видна: альфа в центре ${альфа[0].toFixed(2)}`);
  must(альфа[0] < 0.995, 'центр комы выбит в белое — это диск, а не кома');
  let ступень = 0;
  for (let i = 1; i < альфа.length; i++) ступень = Math.max(ступень, альфа[i-1] - альфа[i]);
  must(ступень < 0.5, `у комы кромка: альфа падает на ${ступень.toFixed(2)} за одно кольцо`);
  let обрыв = 0;
  for (let i = 1; i < кольца.length; i++)
    if (кольца[i-1] > 0) обрыв = Math.max(обрыв, кольца[i-1]/Math.max(1e-9, кольца[i]));
  must(обрыв < 6, `у комы жёсткая кромка: скачок в ${обрыв.toFixed(1)} раза между кольцами`);
  ok(`кома: максимум в голове, альфа по кольцам ${альфа[0].toFixed(2)}→${альфа[альфа.length-1].toFixed(2)}, ` +
     `наибольшая ступень ${ступень.toFixed(2)}, скачок поля x${обрыв.toFixed(1)}`);
}

/* ── 2. ДВА ХВОСТА — РАЗНЫЕ ───────────────────────────────────────────
   Пыль строится из поля частиц, ион — вдоль физической оси. Отсюда
   обязаны следовать: разные главные оси и разная ширина. */
{
  const { кадр, поле } = кадрКометы('C/2020 F3', '2020');
  /* Меряем ПОКАЗАННОЕ поле: растяжка сжимает три порядка плотности в
     полтора, и без неё моменты описывают только сгущение у головы, а не
     то, что видит глаз. */
  const показ = б => { const r = new Float32Array(б.length);
    for (let i = 0; i < б.length; i++) r[i] = Math.pow(б[i], P.КОМЕТА_ВИД.гамма);
    return r; };
  const п = моменты(показ(поле.dust), поле.w, поле.h), и = моменты(показ(поле.ion), поле.w, поле.h);
  must(п && и, 'пыль или ион пусты');
  must(врозь(п.ось, и.ось) > 8,
       `оси пыли и иона совпали: ${п.ось.toFixed(0)}° и ${и.ось.toFixed(0)}°`);
  must(п.поперёк > и.поперёк*1.2,
       `пыль не шире иона: ${п.поперёк.toFixed(1)} против ${и.поперёк.toFixed(1)} ячеек`);
  /* Веер ШИРЕ одной размытой кривой. Это проверка того, что ось β живая:
     схлопни её — и от поля останется единственная синдина, размазанная
     ядром, то есть ровно та «кривая с блюром», которой milestone
     запрещает притворяться.

     Мерить это вторым моментом всего поля нельзя: вес показа падает со
     временем полёта, и моменты описывают в основном молодую пыль у самой
     головы, где веер и должен быть узким. Поэтому берём ДУГУ на заметном
     удалении от ядра и смотрим, какой разброс позиционных углов на ней
     занят. Сравнивать есть с чем: ядро размытия на этом удалении
     стягивает вполне определённый угол. */
  const дуга = (ρ, pa) => {
    const u = кадр.comet.head;
    const с0 = { x: -u.x*u.z, y: -u.y*u.z, z: 1 - u.z*u.z };
    const дс = Math.hypot(Math.hypot(с0.x, с0.y), с0.z);
    const с = { x: с0.x/дс, y: с0.y/дс, z: с0.z/дс };
    const в = { x: с.y*u.z - с.z*u.y, y: с.z*u.x - с.x*u.z, z: с.x*u.y - с.y*u.x };
    const cρ = Math.cos(ρ*D), sρ = Math.sin(ρ*D), cp = Math.cos(pa*D), sp = Math.sin(pa*D);
    const т = { x: u.x*cρ + (с.x*cp + в.x*sp)*sρ,
                y: u.y*cρ + (с.y*cp + в.y*sp)*sρ,
                z: u.z*cρ + (с.z*cp + в.z*sp)*sρ };
    const ra = (Math.atan2(т.y, т.x)*12/Math.PI + 24) % 24;
    const dec = Math.asin(Math.max(-1, Math.min(1, т.z)))*180/Math.PI;
    const cm = кадр.xf.j2000ToCamera(ra, dec), o = { x: 0, y: 0 };
    if (!cm || cm.y <= кадр.xf.cut) return 0;
    кадр.xf.project(cm, o);
    const x = Math.round(o.x/поле.step), y = Math.round(o.y/поле.step);
    if (x < 0 || y < 0 || x >= поле.w || y >= поле.h) return 0;
    return поле.dust[y*поле.w + x];
  };
  /* ДВЕ ОСИ — проверка семантическая, и вот почему.

     Пиксельно отличить полное поле от ОДНОЙ размытой синдины сейчас
     нельзя, и это измерено, а не предположено. При схлопнутой оси β
     стенд видит: занятая дуга 33° против 71°, радиальный размах 5.6°
     против 4.1°, заполненность полярной клетки 16% против 11%. Ни одна
     из трёх мер не разделяет случаи: яркость падает на порядки поперёк
     веера, любой порог выхватывает один хребет, а хребет кривой и хребет
     веера выглядят одинаково.

     Сделать веер видимым — значит задать, сколько пыли приходится на
     каждое β, то есть распределение зёрен по размеру. Его у нас нет, и
     milestone прямо запрещает притворяться, что оно есть. Поэтому
     двумерность поля проверяется там, где она существует достоверно, —
     в самих образцах, в углах и против ширины ядра размытия.

     Это НЕ замена пиксельной приёмке: сама приёмка остаётся выше и ниже.
     Это признание границы, а не обход её. */
  {
    const н = кадр.comet.natural, u = кадр.comet.head;
    const угол = (a, b) => Math.acos(Math.max(-1, Math.min(1,
      a.dir.x*b.dir.x + a.dir.y*b.dir.y + a.dir.z*b.dir.z)))/D;
    const σ = Math.max(н.dust.breadthDeg, н.dust.spanDeg/н.dust.samplesPerSyndyne);
    const бет = [...new Set(н.dust.samples.map(о => о.beta))];
    const возр = [...new Set(н.dust.samples.map(о => о.age))];
    must(бет.length >= 8 && возр.length >= 8,
         `поле выродилось: ${бет.length} значений β и ${возр.length} возрастов`);
    /* При одном возрасте разные β обязаны разъезжаться сильнее ядра. */
    const тВозр = возр[Math.floor(возр.length*0.6)];
    const поБета = н.dust.samples.filter(о => о.age === тВозр).sort((a, b) => a.beta - b.beta);
    const разбросБета = угол(поБета[0], поБета[поБета.length-1]);
    must(разбросБета > 3*σ,
         `ось β мертва: при возрасте ${тВозр.toFixed(1)} сут все β лежат в ${разбросБета.toFixed(2)}° при ядре ${σ.toFixed(2)}°`);
    /* И наоборот: при одном β разные времена выброса. */
    const тБета = бет[Math.floor(бет.length*0.6)];
    const поВозр = н.dust.samples.filter(о => о.beta === тБета).sort((a, b) => a.age - b.age);
    const разбросВозр = угол(поВозр[0], поВозр[поВозр.length-1]);
    must(разбросВозр > 3*σ,
         `ось времени выброса мертва: при β=${тБета.toFixed(3)} размах ${разбросВозр.toFixed(2)}° при ядре ${σ.toFixed(2)}°`);
    /* И это РАЗНЫЕ оси, а не одна: направления расхождения не совпадают. */
    const paБета = PAотГоловы(u, поБета[поБета.length-1].dir);
    const paВозр = PAотГоловы(u, поВозр[поВозр.length-1].dir);
    must(врозь(paБета, paВозр) > 15,
         `оси β и времени выброса указывают в одну сторону: ${paБета.toFixed(0)}° и ${paВозр.toFixed(0)}°`);
    сводка = `оси поля: β даёт ${разбросБета.toFixed(1)}° на PA ${paБета.toFixed(0)}°, ` +
             `возраст ${разбросВозр.toFixed(1)}° на PA ${paВозр.toFixed(0)}°, ядро ${σ.toFixed(2)}°`;
  }
  /* Пыль растёт ОТ ГОЛОВЫ, а не висит в стороне. */
  const дг = Math.hypot(п.cx - поле.head.x, п.cy - поле.head.y);
  must(дг < п.вдоль*1.5, `пыль оторвана от головы: центр в ${дг.toFixed(1)} ячейках`);
  /* Ион гаснет с расстоянием. */
  const u = кадр.comet.head, i0 = кадр.comet.natural.ion.dir;
  const пр = i0.x*u.x + i0.y*u.y + i0.z*u.z;
  const v = { x: i0.x - пр*u.x, y: i0.y - пр*u.y, z: i0.z - пр*u.z };
  const дл = Math.hypot(Math.hypot(v.x, v.y), v.z);
  const ось = { x: v.x/дл, y: v.y/дл, z: v.z/дл };
  const яркостьНа = (град) => {
    const c = Math.cos(град*D), s = Math.sin(град*D);
    const т = { x: u.x*c + ось.x*s, y: u.y*c + ось.y*s, z: u.z*c + ось.z*s };
    const ra = (Math.atan2(т.y, т.x)*12/Math.PI + 24) % 24;
    const dec = Math.asin(Math.max(-1, Math.min(1, т.z)))*180/Math.PI;
    const cm = кадр.xf.j2000ToCamera(ra, dec), o = { x: 0, y: 0 };
    if (!cm || cm.y <= кадр.xf.cut) return null;
    кадр.xf.project(cm, o);
    const x = Math.round(o.x/поле.step), y = Math.round(o.y/поле.step);
    if (x < 0 || y < 0 || x >= поле.w || y >= поле.h) return null;
    return поле.ion[y*поле.w + x];
  };
  const L = кадр.comet.natural.ion.lengthDeg;
  const ряд = [0.05, 0.2, 0.4, 0.6].map(f => яркостьНа(L*f)).filter(v => v !== null);
  must(ряд.length >= 3 && ряд[0] > ряд[ряд.length-1]*2,
       'ион не гаснет с расстоянием: ' + ряд.map(v => v.toFixed(3)).join(' '));
  ok(`хвосты: ${сводка}; экран: оси ${п.ось.toFixed(0)}° пыль и ${и.ось.toFixed(0)}° ион, ширина ` +
     `${п.поперёк.toFixed(1)} против ${и.поперёк.toFixed(1)}, ион гаснет ` +
     `${ряд[0].toFixed(2)}→${ряд[ряд.length-1].toFixed(2)}`);
}

/* ── 3. ДИАГНОСТИКА НЕ ПЕРЕСТРАИВАЕТ КОМЕТУ ───────────────────────────
   Надпечатка включается и выключается, а сама комета в пикселях не
   меняется. Это и есть граница «сначала увидеть, потом разобрать». */
{
  const a = кадрКометы('C/2020 F3', '2020', { diagnostic: false });
  const b = кадрКометы('C/2020 F3', '2020', { diagnostic: true, dust: true });
  const слепок = п => Array.from(п.total).map(v => v.toFixed(6)).join(',');
  must(слепок(a.поле) === слепок(b.поле), 'диагностика изменила само поле кометы');
  /* А вот штрихов в натуральном виде быть не должно вовсе. */
  const холст = () => { const o = { штрихов: 0, дуг: 0, картинок: 0,
    save(){}, restore(){}, beginPath(){}, moveTo(){}, lineTo(){}, closePath(){}, fill(){},
    setLineDash(){}, stroke(){ o.штрихов++; }, arc(){ o.дуг++; },
    drawImage(){ o.картинок++; },
    createLinearGradient(){ return { addColorStop(){} }; } }; return o; };
  const cн = холст(); P.drawCometLayer(cн, a.кадр, { comet: { id: 'C/2020 F3' } });
  must(cн.штрихов === 0, `в натуральном виде ${cн.штрихов} штрихов — это схема, а не комета`);
  must(cн.дуг === 0, 'в натуральном виде нарисована точка ядра');
  const cд = холст(); P.drawCometLayer(cд, b.кадр, P.state.display);
  must(cд.штрихов >= 4 && cд.дуг >= 1, `диагностика не появилась: ${cд.штрихов} штрихов`);
  ok(`режимы: поле одинаково, натуральный вид без штрихов, диагностика даёт ${cд.штрихов}`);
}

/* ── 4. КАМЕРА НЕ ВХОДИТ В ФИЗИКУ ─────────────────────────────────────
   Другая камера — то же физическое поле частиц и та же ионная ось.
   Меняются только проекция и пересчёт в ячейки. Если размах хвоста
   когда-нибудь начнут мерить в пикселях и возвращать в модель, это
   сломается здесь. */
{
  const a = кадрКометы('C/2020 F3', '2020');
  const слепокСемантики = (к) => JSON.stringify({
    span: к.comet.natural.dust.spanDeg, len: к.comet.natural.ion.lengthDeg,
    ось: к.comet.natural.ion.dir,
    обр: к.comet.natural.dust.samples.map(о => [о.dir.x, о.dir.y, о.dir.z, о.weight]) });
  const с1 = слепокСемантики(a.кадр);
  P.cam.azimuthNorthDeg = 40; P.cam.altitudeDeg = 30; P.cam.dome = false; P.setFov(18);
  const б = P.deriveFrame(P.state, окно);
  const с2 = слепокСемантики(б);
  must(с1 === с2, 'физическое поле кометы поехало от камеры');
  const п2 = P.cometPresentationField(б);
  must(п2 && п2.total.some((v, i) => Math.abs(v - a.поле.total[i]) > 1e-9),
       'при смене камеры экранное поле не изменилось — проекции нет');
  ok('камера меняет только проекцию: семантика побитно одна, буфер другой');
}

/* ── 5. ТРИ РАЗНЫЕ МОРФОЛОГИИ ─────────────────────────────────────────
   NEOWISE, Хейла — Боппа и Борисов не должны быть одной иконкой в трёх
   размерах. Калибровка показа у каждого своя, и разница обязана быть
   видна в поле. */
{
  const мера = (id, ап) => {
    P.cam.dome = false; P.setFov(45);
    const { кадр, поле } = кадрКометы(id, ап);
    const н = кадр.comet.natural;
    const п = моменты(поле.dust, поле.w, поле.h), к = моменты(поле.coma, поле.w, поле.h);
    /* Мера «сколько неба занял хвост» — площадь показанной пыли в
       квадратных градусах. Сумма буфера для этого не годится: она
       зависит от того, насколько мелко нарезано поле. */
    return { н, поле, пыль: п, кома: к,
             комаГрад: н.coma.scaleDeg, размах: н.dust.spanDeg,
             площадь: п.ячеек*поле.degPerCell*поле.degPerCell };
  };
  const N = мера('C/2020 F3', '2020'), B = мера('C/1995 O1', '1997'), Б = мера('2I', '2019');
  must(B.комаГрад > N.комаГрад*1.5, 'у Боппа кома не больше, чем у NEOWISE');
  must(Б.комаГрад < N.комаГрад*0.5, 'у Борисова кома не меньше, чем у NEOWISE');
  must(Б.размах < N.размах*0.75, `Борисов получил хвост NEOWISE: ${Б.размах.toFixed(1)}° против ${N.размах.toFixed(1)}°`);
  must(Б.площадь < N.площадь*0.25,
       `хвост Борисова занял ${Б.площадь.toFixed(1)} кв.градуса против ${N.площадь.toFixed(1)} у NEOWISE`);
  /* «Большая кома» у Боппа — свойство, названное владельцем; меряем её
     площадью показанной комы, а не суммой буфера.
     Требовать при этом, чтобы у Боппа и хвост был крупнее, мы НЕ будем:
     на 1.34 AU наша модель даёт меньшую площадь, чем у NEOWISE на 0.71,
     и подгонять калибровку, пока цифра не сойдётся с воспоминанием о
     фотографии, — это ровно то, чего договор не разрешает. Сравнение с
     реальными снимками — отдельная работа и отдельные величины. */
  const комаПлощадь = о => о.кома.ячеек*о.поле.degPerCell*о.поле.degPerCell;
  must(комаПлощадь(B) > комаПлощадь(N)*1.5,
       `кома Боппа не крупнее комы NEOWISE: ${комаПлощадь(B).toFixed(2)} против ${комаПлощадь(N).toFixed(2)}`);
  must(комаПлощадь(Б) < комаПлощадь(N)*0.5, 'кома Борисова не меньше комы NEOWISE');
  /* Но различим он остаться обязан: слабый — не значит пустой. */
  must(Б.пыль && Б.пыль.сумма > 0 && Б.кома.макс > 0, 'Борисов исчез вовсе');
  const профиль = о => [о.комаГрад, о.н.calibration.dustStrength, о.н.calibration.naturalExtent].join('/');
  must(профиль(Б) !== профиль(B), 'у Борисова тот же профиль показа, что у Боппа');
  ok(`морфологии: кома ${Б.комаГрад}° / ${N.комаГрад}° / ${B.комаГрад}°, ` +
     `размах ${Б.размах.toFixed(0)}° / ${N.размах.toFixed(0)}° / ${B.размах.toFixed(0)}°, ` +
     `площадь хвоста ${Б.площадь.toFixed(1)} / ${N.площадь.toFixed(1)} / ${B.площадь.toFixed(1)} кв.град, ` +
     `комы ${комаПлощадь(Б).toFixed(2)} / ${комаПлощадь(N).toFixed(2)} / ${комаПлощадь(B).toFixed(2)}`);
}

/* ── 6. НИКАКОЙ СЛУЧАЙНОСТИ ───────────────────────────────────────────
   Один и тот же кадр обязан рисоваться одинаково. Затравка текстуры —
   функция объекта и суток, а не Math.random. */
{
  const a = кадрКометы('C/2020 F3', '2020');
  const b = кадрКометы('C/2020 F3', '2020');
  must(Array.from(a.поле.total).join(',') === Array.from(b.поле.total).join(','),
       'два одинаковых кадра дали разные поля');
  must(a.кадр.comet.natural.ion.seed === b.кадр.comet.natural.ion.seed, 'затравка иона не повторилась');
  const с1 = a.кадр.comet.natural.ion.seed;
  const другой = кадрКометы('C/1995 O1', '1997');
  must(другой.кадр.comet.natural.ion.seed !== с1, 'у разных объектов одна затравка');
  ok(`повторяемость: поле совпало побитно, затравка ${с1.toFixed(6)} принадлежит объекту и суткам`);
}

/* ── 7. ВЕС ПОКАЗА НАЗЫВАЕТСЯ ЧЕСТНО ──────────────────────────────────
   Ни плотности, ни массы, ни звёздной величины у нас нет. Есть вес
   показа, и он обязан зависеть только от того, от чего объявлен. */
{
  const кал = { dustStrength: 1, naturalExtent: 20 };
  must(P.dustPresentationWeight(0.1, 0, кал) === P.dustPresentationWeight(0.9, 0, кал),
       'вес показа притворился зависящим от β — это была бы физика, которой у нас нет');
  must(P.dustPresentationWeight(0.3, 20, кал) < P.dustPresentationWeight(0.3, 1, кал),
       'вес показа не убывает со временем полёта');
  const п = P.cometApparition('C/2020 F3').comet.presentation;
  for (const имя of ['comaScale', 'dustStrength', 'dustBreadth', 'ionStrength', 'naturalExtent'])
    must(typeof п[имя] === 'number', `в калибровке нет ${имя}`);
  for (const имя of ['magnitude', 'absoluteMagnitude', 'dustDensity', 'dustMass'])
    must(!(имя in п), `в калибровке появилось ${имя} — это заявка на физику, которой нет`);
  ok('вес показа: только сила и затухание, никакой звёздной величины в каталоге');
}

console.log(fails ? `\nПРОВАЛОВ: ${fails}` : '\nнатуральный вид: договор держится');
process.exit(fails ? 1 : 0);
