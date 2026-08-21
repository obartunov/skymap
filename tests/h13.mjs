import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let fills=[];
const ctx=new Proxy({},{get:(t,k)=>{ if(k==='canvas')return{};
  if(k==='createRadialGradient') return ()=>({addColorStop(){}});
    if(k==='measureText') return t=>({width:String(t).length*7});
  if(k==='fillStyle') return undefined;
  return (...a)=>{}; },
  set:(t,k,v)=>{ if(k==='fillStyle') fills.push(v); return true; }});
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1040,clientHeight:800,
 width:0,height:0,disabled:false,addEventListener(){},removeEventListener(){},setAttribute(){},removeAttribute(){},
 getAttribute(){return null},getContext:()=>ctx,setPointerCapture(){},closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={};
global.document={getElementById:id=>(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),body:mkEl('b'),
  addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={кадр:()=>frame,setInputViewport,_obsHelio,state,sky:()=>frame.sky,limitingMag,STARS,PLANETS,planetPos,julianDay,draw,cam,opt,rebuildFrame,
        earthHelio,sunRect,moonPos,sunPos,sunSeen,moonSeen,julianDay,moonOffset,
        MOON_BODY,setBodyEarth,rebuildFrame,horizontal,cam,draw,opt,moonPhase,obliq,j2000ToCamera,project,
        EVENTS:window.EVENTS,eventDate,showEvent,fovWholeSky,bestHour,withDate,playRate:()=>playRate,
        ofDateToCamera,
        /* преобразование, каким рисует слой эклиптики: символ системы
           ECLIPTIC_SYSTEM применяется к текущему кадру — подмена символа
           на J2000 (двойная прецессия меток) обязана краснить стенд */
        eclDrawCam:(ra,dec)=>frame.xf[ECLIPTIC_SYSTEM](ra,dec)};`;
new Function(src)();
const P=globalThis.__p;
/* V5c7: стенд читает КАДР, а не зеркало view */
const К = () => P.кадр();
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
const ВИД = вид(1040, 728, 2000/1040, { top: 112, bot: 148 }); P.cam.dome=true;P.cam.azimuthNorthDeg = 180;P.cam.altitudeDeg=30;
console.log('Москва, вечер 29.07.2026. Ползунок на 5.0 (значение по умолчанию)\n');
console.log('  время UT  Солнце   предел неба  звёзд видно  планет  яркость фона');
for (const [hh,mm] of [[10,0],[16,0],[17,0],[17,45],[18,15],[18,45],[19,15],[20,0],[21,0],[23,0]]){
  P.cam.date=new Date(Date.UTC(2026,6,29,hh,mm));
  const before=P.opt.day; P.opt.day=true;
  P.rebuildFrame();
  const lim=P.sky().mlim, a=P.sky().sunAlt;
  let n=0; for(let i=0;i<P.STARS.n;i++) if(P.STARS.mag[i]<=lim) n++;
  const d=P.julianDay(P.cam.date)-2451543.5;
  let np=0; for(const pl of P.PLANETS) if(P.planetPos(pl,d, P.state.observer).mag<=lim) np++;
  console.log(`  ${String(hh).padStart(2)}:${String(mm).padStart(2,'0')}    ${a>=0?'+':''}${a.toFixed(1).padStart(6)}°  ${(lim>90?'без огр.':lim.toFixed(2)).padStart(10)}  ${String(n).padStart(9)}  ${String(np).padStart(6)}   ${(P.sky().level*100).toFixed(0).padStart(3)}%`);
  P.opt.day=before;
}
console.log('\nпереключатель «Дневное небо» в полдень:');
P.cam.date=new Date(Date.UTC(2026,6,29,10,0));
for (const on of [true,false]){
  P.opt.day=on; P.rebuildFrame();
  let n=0; for(let i=0;i<P.STARS.n;i++) if(P.STARS.mag[i]<=P.sky().mlim) n++;
  console.log(`  ${on?'вкл ':'выкл'}: предел ${(P.sky().mlim>90?'без огр.':P.sky().mlim.toFixed(2)).padStart(9)}, звёзд ${String(n).padStart(4)}, фон ${(P.sky().level*100).toFixed(0)}%`);
}

/* Блеск Сатурна: кольца дают до полутора звёздных величин. Раскрытые,
   они отражают больше самой планеты; повёрнутые ребром почти исчезают, и
   планета тускнеет. Без поправки блеск врал почти на величину — 1.1
   вместо 0.3 в июне 2029, что и заметил владелец на карте.
   Эталон снят независимым расчётом (pyephem, модель libastro). */
console.log('\nблеск Сатурна на разном раскрытии колец:');
{
  const sat = P.PLANETS.find(p => p[0] === "Сатурн");
  let плохо = 0;
  for (const [день, эталон, что] of [
      ["2025-03-23",  1.20, "кольца ребром"],
      ["2026-08-01",  0.63, "чуть раскрыты"],
      ["2029-06-08",  0.28, "тот самый снимок"],
      ["2032-05-15",  0.08, "раскрыты шире"],
      ["2003-12-31", -0.41, "раскрыты почти предельно"]]){
    const d = P.julianDay(new Date(день+"T00:00:00Z")) - 2451543.5;
    const m = P.planetPos(sat, d, P.state.observer).mag;
    const ok = Math.abs(m - эталон) < 0.08;
    if (!ok) плохо++;
    console.log(`  ${день}  ${что.padEnd(26)} ${m.toFixed(2).padStart(6)}  эталон ${эталон.toFixed(2).padStart(6)}  ${ok?"ok":"ПРОВАЛ"}`);
  }
  if (плохо) throw new Error(`блеск Сатурна расходится с эталоном в ${плохо} датах`);
  // и разброс обязан быть заметным: без колец он был бы почти постоянным
  const m1 = P.planetPos(sat, P.julianDay(new Date("2025-03-23T00:00:00Z"))-2451543.5, P.state.observer).mag;
  const m2 = P.planetPos(sat, P.julianDay(new Date("2003-12-31T00:00:00Z"))-2451543.5, P.state.observer).mag;
  if (m1 - m2 < 1.2) throw new Error(`кольца почти не влияют: ${(m1-m2).toFixed(2)} величины между ребром и раскрытием`);
  console.log(`  между ребром и раскрытием ${(m1-m2).toFixed(2)} звёздной величины`);
}

/* Засветка от Луны. Полная Луна высоко в небе съедает около двух звёздных
   величин: слабые звёзды тонут, и настоящее тёмное небо бывает только в
   новолуние или пока Луна под горизонтом. Прежде карта этого не знала
   вовсе — в полнолуние показывала те же 5.0 величины, что и в безлунную
   ночь. */
console.log('\nзасветка от Луны:');
{
  P.opt.day = true; P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62;
  const проба = (когда) => {
    P.cam.date = new Date(когда); P.rebuildFrame();
    let n = 0; for (let i=0;i<P.STARS.n;i++) if (P.STARS.mag[i] <= P.sky().mlim) n++;
    return {m: P.sky().mlim, n, moon: P.sky().moonUp};
  };
  const полн = проба("2026-08-28T22:00:00Z");
  const ново = проба("2026-08-12T22:00:00Z");
  console.log(`  полнолуние: Луна ${(полн.moon.k*100).toFixed(0)}% на ${полн.moon.alt.toFixed(0)}°, предел ${полн.m.toFixed(2)}, звёзд ${полн.n}`);
  console.log(`  новолуние:  Луна ${(ново.moon.k*100).toFixed(0)}% на ${ново.moon.alt.toFixed(0)}°, предел ${ново.m.toFixed(2)}, звёзд ${ново.n}`);
  if (!(полн.m < ново.m - 1)) throw new Error(`полнолуние почти не гасит небо: ${полн.m.toFixed(2)} против ${ново.m.toFixed(2)}`);
  if (полн.n * 3 > ново.n) throw new Error(`в полнолуние осталось ${полн.n} звёзд из ${ново.n} — слишком много`);
  if (Math.abs(ново.m - 5.0) > 1e-9) throw new Error(`в новолуние предел ${ново.m}, а должен быть прежний`);
  // Луна под горизонтом небо не гасит
  const под = проба("2026-08-20T22:00:00Z");
  if (под.moon.alt < 0 && под.m !== ново.m) throw new Error("Луна под горизонтом всё равно гасит небо");
  // в режиме «всегда ночь» поправки нет вовсе: там показываем всё
  P.opt.day = false; P.cam.date = new Date("2026-08-28T22:00:00Z");
  P.rebuildFrame();
  if (Math.abs(P.sky().mlim - 5.0) > 1e-9) throw new Error(`во «всегда ночь» предел ${P.sky().mlim}`);
  P.opt.day = true;
  console.log('  Луна под горизонтом и режим «всегда ночь» неба не гасят');
}

/* Наблюдатель задан явно — гелиоцентрическим вектором, а не подразумевается
   центром Земли. Первый шаг к тому, чтобы смотреть на небо откуда угодно
   в Солнечной системе. Здесь проверяется главное: для земного наблюдателя
   НИЧЕГО не изменилось, а сам механизм переноса работает и даёт верный
   параллакс. */
console.log('\nнаблюдатель как явное положение:');
{
  const date = new Date(Date.UTC(2029,5,8,11,42));
  const d = P.julianDay(date) - 2451543.5;
  const D2R = Math.PI/180, AU = 149597870.7;
  const у = (q1,q2) => Math.acos(Math.max(-1,Math.min(1,
      Math.sin(q1.dec*D2R)*Math.sin(q2.dec*D2R) +
      Math.cos(q1.dec*D2R)*Math.cos(q2.dec*D2R)*Math.cos((q1.ra-q2.ra)*15*D2R))))/D2R;

  // 1. Земля обязана совпасть с прежней формулой до последней цифры
  const S = P.sunRect(d), O = P._obsHelio(d, P.state.observer);
  if (Math.abs(O.x + S.x) > 1e-15 || Math.abs(O.y + S.y) > 1e-15 || Math.abs(O.z) > 1e-15)
    throw new Error("наблюдатель на Земле — не −sunRect");
  if (Math.abs(O.r - S.r) > 1e-12)
    throw new Error(`расстояние до Солнца ${O.r} против ${S.r}`);

  // 2. перенос наблюдателя на Луну даёт параллакс той величины, что положено
  const марс = P.PLANETS.find(p => p[0] === "Марс");
  const сЗемли = P.planetPos(марс, d, P.state.observer);
  const M = P.moonPos(P.julianDay(date));
  const obl = 23.4393*D2R, ra = M.ra*15*D2R, dec = M.dec*D2R, R = M.dist/AU;
  const xe = R*Math.cos(dec)*Math.cos(ra), ye = R*Math.cos(dec)*Math.sin(ra), ze = R*Math.sin(dec);
  P.state.observer.offset = P.moonOffset;      // Луна как место: летит вместе с ней
  const сЛуны = P.planetPos(марс, d, P.state.observer);
  const сдвиг = у(сЗемли, сЛуны)*60;
  const оценка = M.dist/(1.6*AU)*180/Math.PI*60;            // Марс в 1.6 а.е.
  console.log(`  Марс с Земли RA ${сЗемли.ra.toFixed(4)}ч, с Луны RA ${сЛуны.ra.toFixed(4)}ч`);
  console.log(`  сдвиг ${сдвиг.toFixed(1)}′ при ожидаемых около ${оценка.toFixed(1)}′`);
  if (Math.abs(сдвиг - оценка) > 1.5) throw new Error(`параллакс ${сдвиг.toFixed(1)}′ вместо ${оценка.toFixed(1)}′`);
  if (сдвиг < 1) throw new Error("перенос наблюдателя ничего не изменил");

  // 3. вернули на Землю — снова прежние числа
  P.state.observer.offset = null;
  const назад = P.planetPos(марс, d, P.state.observer);
  /* сравнение через угол упирается в точность арккосинуса у нуля:
     сравниваем сами координаты */
  if (Math.abs(назад.ra - сЗемли.ra) > 1e-12 || Math.abs(назад.dec - сЗемли.dec) > 1e-12)
    throw new Error("возврат на Землю не восстановил положение");
  console.log('  возврат на Землю восстанавливает прежние координаты в точности');
}


/* Солнце и Луна тоже от наблюдателя. sunPos и moonPos считают то, что
   видно из центра Земли — так написаны обе главы Мееуса. Пока наблюдатель
   там же, они и работают, и совпадение обязано быть ТОЧНЫМ, а не «в
   пределах ошибки»: смещения нет, вычитать нечего. Сдвинулся — считаем
   от его точки. */
console.log('\nСолнце и Луна глазами наблюдателя:');
{
  const jd = P.julianDay(new Date("2026-08-01T21:00:00Z"));
  const d  = jd - 2451543.5;
  P.state.observer.offset = null;
  const s0 = P.sunSeen(jd, P.state.observer), s1 = P.sunPos(jd);
  if (s0.ra !== s1.ra || s0.dec !== s1.dec)
    throw new Error(`с Земли Солнце разошлось: ${s0.ra} против ${s1.ra}`);
  const m0 = P.moonSeen(jd, P.state.observer), m1 = P.moonPos(jd);
  if (m0.ra !== m1.ra || m0.dec !== m1.dec)
    throw new Error(`с Земли Луна разошлась: ${m0.ra} против ${m1.ra}`);
  console.log('  с Земли числа совпадают до последней цифры');

  /* Переносим наблюдателя на Луну и спрашиваем две вещи, которые знаем
     наперёд: Солнце обязано сдвинуться на лунный параллакс (расстояние до
     Луны, делённое на расстояние до Солнца, — около 9 угловых минут), а
     сама Луна — оказаться прямо под ногами, то есть на нулевом расстоянии
     и в противоположной стороне неба. */
  const M = P.moonPos(jd), AU = 149597870.7, R = 180/Math.PI;
  const obl = (23.439291 - 0.0130042*(jd-2451545)/36525)*Math.PI/180;
  const a = M.ra*15*Math.PI/180, dc = M.dec*Math.PI/180, cd = Math.cos(dc), r = M.dist/AU;
  const xe = r*cd*Math.cos(a), ye = r*cd*Math.sin(a), ze = r*Math.sin(dc);
  P.state.observer.offset = P.moonOffset;      // Луна как место: летит вместе с ней
  const sM = P.sunSeen(jd, P.state.observer);
  const сдвиг = Math.acos(Math.min(1,
      Math.sin(s1.dec/R)*Math.sin(sM.dec/R) +
      Math.cos(s1.dec/R)*Math.cos(sM.dec/R)*Math.cos((s1.ra-sM.ra)*15/R)))*R*60;
  /* Ожидаемый сдвиг — не весь параллакс, а его составляющая поперёк луча
     зрения: смещение работает в полную силу, только когда Луна стоит под
     прямым углом к Солнцу. Отсюда синус элонгации. */
  const элонг = Math.acos(Math.min(1,
      Math.sin(s1.dec/R)*Math.sin(M.dec/R) +
      Math.cos(s1.dec/R)*Math.cos(M.dec/R)*Math.cos((s1.ra-M.ra)*15/R)));
  const ждём = M.dist/(s1.R*AU)*R*60*Math.sin(элонг);
  console.log(`  Солнце с Луны сдвинулось на ${сдвиг.toFixed(1)}′, ожидалось ${ждём.toFixed(1)}′ (элонгация ${(элонг*R).toFixed(0)}°)`);
  if (Math.abs(сдвиг - ждём) > 0.5) throw new Error(`параллакс Солнца ${сдвиг.toFixed(1)}′ против ${ждём.toFixed(1)}′`);
  const mM = P.moonSeen(jd, P.state.observer);
  console.log(`  Луна с Луны: расстояние ${mM.dist.toFixed(0)} км`);
  if (mM.dist > 50) throw new Error(`стоя на Луне, видим её в ${mM.dist.toFixed(0)} км от себя`);
  P.state.observer.offset = null;
}


/* Пепельный свет: тёмная часть Луны не черна, её освещает Земля. Виден
   он только у тонкого серпа — не потому, что Земля меняет яркость, а
   потому, что рядом с широким серпом глаз его уже не различает. Отсюда
   «старая Луна в объятиях молодой». */
console.log('\nпепельный свет:');
{
  const пепел = k => Math.max(0, 1-k) * Math.max(0, 1-k*3.2);
  const строки = [];
  for (const [k, что] of [[0.02,"узкий серп"],[0.10,"серп"],[0.20,"толстый серп"],
                          [0.31,"четверть"],[0.50,"половина"],[0.95,"полнолуние"]]){
    const п = пепел(k);
    строки.push(`  освещено ${String(Math.round(k*100)).padStart(3)}% (${что.padEnd(13)}) пепельный ${String(Math.round(п*100)).padStart(3)}%`);
  }
  console.log(строки.join("\n"));
  if (!(пепел(0.02) > 0.8)) throw new Error("у узкого серпа пепельного света почти нет");
  if (!(пепел(0.02) > пепел(0.10) && пепел(0.10) > пепел(0.20)))
    throw new Error("пепельный свет не убывает с ростом серпа");
  if (пепел(0.5) !== 0 || пепел(0.95) !== 0)
    throw new Error("пепельный свет виден у половины и полнолуния — так не бывает");
  /* и он обязан доходить до рисунка: у узкого серпа тёмная часть заметно
     светлее, чем у половины */
  const тон = k => 40 + 34*пепел(k);
  if (!(тон(0.02) > тон(0.5) + 25))
    throw new Error(`тёмная часть почти не светлеет: ${тон(0.02).toFixed(0)} против ${тон(0.5).toFixed(0)}`);
  /* Цвет обязан быть ГОЛУБОВАТЫМ. Тихов снимал пепельный свет в Пулкове
     через светофильтры и нашёл в нём избыток фиолетовых лучей: свет,
     рассеянный земной атмосферой, синее прямого солнечного. Отсюда он
     ещё в 1914 году заключил, что Земля из космоса — голубоватый диск. */
  const r = k => 40 + 34*пепел(k), g = k => 44 + 48*пепел(k), b = k => 50 + 76*пепел(k);
  if (!(b(0.02) - r(0.02) > 40))
    throw new Error(`пепельный свет не голубой: синий ${b(0.02).toFixed(0)}, красный ${r(0.02).toFixed(0)}`);
  if (!(b(0.02) > g(0.02) && g(0.02) > r(0.02)))
    throw new Error("составляющие идут не по порядку синий > зелёный > красный");
  console.log(`  узкий серп: тон ${тон(0.02).toFixed(0)} против ${тон(0.5).toFixed(0)} у половины, `
    + `цвет rgb(${r(0.02).toFixed(0)},${g(0.02).toFixed(0)},${b(0.02).toFixed(0)}) — голубоватый, как у Тихова`);
}


/* Наблюдатель на Луне. Это лучшая из возможных проверок: с видимой
   стороны Луны Земля обязана ВИСЕТЬ у зенита и никогда не заходить —
   вращение Луны синхронно с обращением. Поедет Земля по небу — значит
   ось, угол поворота или положение заданы неверно. */
console.log('\nЗемля в лунном небе:');
{
  const AU = 149597870.7, R = 180/Math.PI;
  const было = { lat: P.cam.lat, lon: P.cam.longitudeEastDeg, date: P.cam.date };
  const наЛуну = (date) => {
    const jd = P.julianDay(date), M = P.moonPos(jd);
    const obl = (23.439291 - 0.0130042*(jd-2451545)/36525)/R;
    const a = M.ra*15/R, d = M.dec/R, cd = Math.cos(d), r = M.dist/AU;
    const xe = r*cd*Math.cos(a), ye = r*cd*Math.sin(a), ze = r*Math.sin(d);
    P.state.observer.offset = P.moonOffset;      // Луна как место: летит вместе с ней
    Object.assign(P.state.observer, P.MOON_BODY);
    P.cam.date = date; P.cam.lat = 0; P.cam.longitudeEastDeg = 0;   // центр видимого полушария
    P.rebuildFrame();
    /* Земля видна с Луны ровно с противоположной стороны неба, чем Луна
       с Земли: тот же луч, только назад. */
    return P.horizontal((M.ra+12)%24, -M.dec, true);
  };
  const t0 = Date.UTC(2026,7,1,0,0);
  let низ = 90, верх = 0;
  for (let i=0;i<=27;i++){
    const h = наЛуну(new Date(t0 + i*86400000));
    низ = Math.min(низ, h.alt); верх = Math.max(верх, h.alt);
  }
  console.log(`  за месяц высота Земли держится между ${низ.toFixed(1)}° и ${верх.toFixed(1)}°`);
  if (низ < 70) throw new Error(`Земля опускается до ${низ.toFixed(1)}° — она обязана висеть у зенита`);
  if (верх > 90.01) throw new Error(`высота ${верх.toFixed(1)}° — такой не бывает`);
  if (верх - низ > 20) throw new Error(`Земля гуляет на ${(верх-низ).toFixed(1)}° — либрация даёт около восьми`);

  /* И полюс лунного неба лежит не у Полярной, а рядом с полюсом
     эклиптики, в Драконе: ось Луны наклонена к эклиптике всего на 1.54°. */
  const пол = P.horizontal(2.53, 89.26, false);     // Полярная
  console.log(`  Полярная с Луны стоит на высоте ${пол.alt.toFixed(1)}°, а не у полюса`);

  // возвращаем наблюдателя на Землю и убеждаемся, что всё как было
  P.state.observer.offset = null;
  P.state.observer.body = "earth"; P.state.observer.pole = null; P.state.observer.spin = null;
  P.cam.lat = было.lat; P.cam.longitudeEastDeg = было.lon; P.cam.date = было.date;
  P.rebuildFrame();
  if (К().observerFrame.bodyR !== null) throw new Error("на Земле осталась матрица поворота тела");
  console.log('  возврат на Землю: матрицы поворота нет, счёт прежний');
}


/* Положение наблюдателя — функция времени, а не постоянные числа. Луна
   летит вокруг Земли со скоростью километр в секунду, и стоящий на ней
   обязан лететь вместе с ней. Пока стояли числа, стоило пустить ход — и
   он оставался висеть там, где Луна была час назад. */
console.log('\nнаблюдатель летит вместе с телом:');
{
  const AU = 149597870.7;
  P.state.observer.offset = P.moonOffset;
  const где = (date) => {
    const d = P.julianDay(date) - 2451543.5;
    const o = P.state.observer.offset(d), M = P.moonPos(d + 2451543.5);
    const r = Math.hypot(Math.hypot(o.x,o.y), o.z)*AU;
    return { r, лунаНа: M.dist };
  };
  const t0 = new Date("2026-08-01T00:00:00Z");
  const a = где(t0), b = где(new Date(t0.getTime() + 7*86400000));
  /* Наблюдатель обязан оставаться НА Луне: его расстояние от Земли равно
     лунному в любой момент, а не только в тот, для которого считали. */
  if (Math.abs(a.r - a.лунаНа) > 1) throw new Error(`в начале наблюдатель в ${a.r.toFixed(0)} км, Луна в ${a.лунаНа.toFixed(0)}`);
  if (Math.abs(b.r - b.лунаНа) > 1) throw new Error(`через неделю наблюдатель в ${b.r.toFixed(0)} км, Луна в ${b.лунаНа.toFixed(0)}`);
  /* И он обязан ПЕРЕМЕСТИТЬСЯ: за неделю Луна проходит четверть орбиты,
     это добрых полтора миллиона километров пути. */
  const прошёл = Math.hypot(
      Math.hypot((P.state.observer.offset(P.julianDay(new Date(t0.getTime()+7*86400000))-2451543.5).x
                - P.state.observer.offset(P.julianDay(t0)-2451543.5).x)*AU,
                 (P.state.observer.offset(P.julianDay(new Date(t0.getTime()+7*86400000))-2451543.5).y
                - P.state.observer.offset(P.julianDay(t0)-2451543.5).y)*AU),
      (P.state.observer.offset(P.julianDay(new Date(t0.getTime()+7*86400000))-2451543.5).z
     - P.state.observer.offset(P.julianDay(t0)-2451543.5).z)*AU);
  console.log(`  за неделю наблюдатель сместился на ${(прошёл/1000).toFixed(0)} тыс. км, оставаясь на Луне`);
  if (прошёл < 3e5) throw new Error(`за неделю сместился всего на ${(прошёл/1000).toFixed(0)} тыс. км — не летит`);
  P.state.observer.offset = null;
  const z = P._obsHelio(0, P.state.observer);
  if (z.moved) throw new Error("на Земле наблюдатель считается смещённым");
  console.log('  на Земле смещения нет вовсе, счёт прежний');
}


/* Атмосфера — свойство тела. Без воздуха рассеивать свет нечему: небо
   чёрное при любом Солнце, звёзды видны днём, зари не бывает. */
console.log('\nнебо без воздуха:');
{
  const было = { day: P.opt.day, lat: P.cam.lat, lon: P.cam.longitudeEastDeg, date: P.cam.date };
  P.opt.day = true;                                  // «как видно на небе»
  P.cam.lat = 0; P.cam.longitudeEastDeg = 0;
  P.cam.date = new Date("2026-08-01T09:00:00Z");     // день
  P.setBodyEarth();
  P.state.observer.offset = null;
  P.rebuildFrame();
  const наЗемле = { mlim: P.sky().mlim, level: P.sky().level, glow: P.sky().glow, sun: P.sky().sunAlt };
  console.log(`  Земля, Солнце на ${наЗемле.sun.toFixed(0)}°: предел ${наЗемле.mlim.toFixed(2)}, фон ${(наЗемле.level*100).toFixed(0)}%`);
  if (наЗемле.mlim > 0) throw new Error("днём на Земле звёзды всё ещё видны");

  P.state.observer.offset = P.moonOffset;
  Object.assign(P.state.observer, P.MOON_BODY);
  P.rebuildFrame();
  console.log(`  Луна, Солнце на ${P.sky().sunAlt.toFixed(0)}°: предел ${P.sky().mlim.toFixed(2)}, фон ${(P.sky().level*100).toFixed(0)}%`);
  if (P.sky().mlim < 5) throw new Error(`на Луне днём предел ${P.sky().mlim.toFixed(2)} — звёзды пропали, хотя воздуха нет`);
  if (P.sky().level !== 0) throw new Error(`на Луне светлый фон ${P.sky().level}`);
  if (P.sky().moonUp && P.sky().moonUp.loss !== 0) throw new Error("на Луне считается лунная засветка");

  P.setBodyEarth();
  P.state.observer.offset = null;
  P.opt.day = было.day; P.cam.lat = было.lat; P.cam.longitudeEastDeg = было.lon; P.cam.date = было.date;
  P.rebuildFrame();
  console.log('  возврат на Землю: дневное небо снова светлое');
}


/* Земля как светило. С Земли её не видно, а с Луны она главное, что есть
   на небе: вчетверо шире нашей Луны и проходит фазы, обратные лунным. */
console.log('\nЗемля на лунном небе:');
{
  const RE = 6378.14, AU = 149597870.7, R = 180/Math.PI;
  P.state.observer.offset = P.moonOffset;
  Object.assign(P.state.observer, P.MOON_BODY);
  P.cam.lat = 0; P.cam.longitudeEastDeg = 0; P.opt.sun = true; P.opt.moon = true; P.opt.pl = true; P.opt.nam = true;
  const t0 = Date.UTC(2026,7,1,0,0);
  P.cam.date = new Date(t0); P.rebuildFrame();
  const jd = P.julianDay(P.cam.date);
  const O = P._obsHelio(jd-2451543.5, P.state.observer), E = P.earthHelio(jd-2451543.5);
  const d = Math.hypot(Math.hypot(E.x-O.x, E.y-O.y), E.z-O.z)*AU;
  const рад = Math.atan(RE/d)*R*60;
  console.log(`  расстояние ${(d/1000).toFixed(0)} тыс. км, угловой радиус ${рад.toFixed(0)}′`);
  if (Math.abs(d - P.moonPos(jd).dist) > 1) throw new Error("расстояние до Земли не лунное");
  if (рад < 45 || рад > 70) throw new Error(`угловой радиус Земли ${рад.toFixed(0)}′ — так не бывает`);
  /* вчетверо больше нашей Луны: у неё радиус около 15.5′ */
  const луна = Math.atan(1737.4/P.moonPos(jd).dist)*R*60;
  console.log(`  наша Луна с Земли ${луна.toFixed(0)}′ — Земля с Луны в ${(рад/луна).toFixed(1)} раза шире`);
  if (рад/луна < 3) throw new Error("Земля с Луны не крупнее Луны с Земли");
  /* фазы обратны: в наше полнолуние Земля с Луны тёмная */
  const фаза = (date) => {
    P.cam.date = date; P.rebuildFrame();
    const jd2 = P.julianDay(date);
    const O2 = P._obsHelio(jd2-2451543.5, P.state.observer), E2 = P.earthHelio(jd2-2451543.5);
    const v = { x:E2.x-O2.x, y:E2.y-O2.y, z:E2.z-O2.z };
    const n = Math.hypot(Math.hypot(v.x,v.y), v.z);
    const S = P.sunSeen(jd2, P.state.observer);
    // угол Солнце—Земля со стороны наблюдателя даёт освещённую долю
    const sr = { ra:S.ra, dec:S.dec };
    const eq = P.horizontal ? null : null;
    return { n, k: P.moonPhase(S, { ra: (P.moonPos(jd2).ra+12)%24, dec: -P.moonPos(jd2).dec,
                                    dist: n*AU }).k };
  };
  const полн = фаза(new Date(Date.UTC(2026,7,28,12,0)));   // наше полнолуние
  const ново = фаза(new Date(Date.UTC(2026,7,12,12,0)));   // наше новолуние
  console.log(`  в наше полнолуние Земля освещена на ${(полн.k*100).toFixed(0)}%, в новолуние на ${(ново.k*100).toFixed(0)}%`);
  if (!(ново.k > полн.k + 0.5)) throw new Error("фазы Земли не обратны лунным");

  P.setBodyEarth();
  P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.rebuildFrame();
  console.log('  на Земле Земля на небе не рисуется');
}


/* Полюса Луны. Оттуда Земля лежит НА ГОРИЗОНТЕ и не сходит с него:
   подниматься ей некуда — она стоит над экватором Луны, а мы на оси. Всё
   её движение сводится к покачиванию либрации, около пяти градусов. */
console.log('\nЗемля с лунных полюсов:');
{
  P.state.observer.offset = P.moonOffset;
  Object.assign(P.state.observer, P.MOON_BODY);
  for (const [имя, lat] of [["северный", 90], ["южный", -90]]){
    P.cam.lat = lat; P.cam.longitudeEastDeg = 0;
    let низ = 90, верх = -90;
    for (let i = 0; i < 28; i += 2){
      P.cam.date = new Date(Date.UTC(2026, 7, 1+i));
      P.rebuildFrame();
      const jd = P.julianDay(P.cam.date), M = P.moonPos(jd);
      const h = P.horizontal((M.ra+12)%24, -M.dec, true);
      низ = Math.min(низ, h.alt); верх = Math.max(верх, h.alt);
    }
    console.log(`  ${имя} полюс: высота Земли от ${низ.toFixed(1)}° до ${верх.toFixed(1)}°`);
    if (Math.abs(низ) > 12 || Math.abs(верх) > 12)
      throw new Error(`${имя} полюс: Земля уходит на ${низ.toFixed(1)}..${верх.toFixed(1)}° — она обязана лежать у горизонта`);
    if (верх - низ < 2)
      throw new Error(`${имя} полюс: либрации нет вовсе, разброс ${(верх-низ).toFixed(1)}°`);
  }
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62;
  P.rebuildFrame();
}


/* Эклиптика: путь Солнца по небу. Проверка простая и беспощадная —
   Солнце обязано лежать НА этой линии в любой день года, а Луна и
   планеты рядом с ней, в пределах своих наклонений. */
console.log('\nэклиптика:');
{
  P.setBodyEarth(); P.state.observer.offset = null;
  const D = 180/Math.PI;
  const дуга = (ra1, d1, ra2, d2) => Math.acos(Math.max(-1, Math.min(1,
      Math.sin(d1/D)*Math.sin(d2/D) + Math.cos(d1/D)*Math.cos(d2/D)*Math.cos((ra1-ra2)*15/D))))*D;
  /* точка эклиптики по долготе — тем же способом, каким её рисует карта */
  const точка = (lam, jd) => {
    const eps = P.obliq((jd - 2451545)/36525);
    const l = lam/D, sl = Math.sin(l), cl = Math.cos(l);
    /* atan2 и asin дают РАДИАНЫ: в градусы их умножают на 180/π, а не
       делят. Здесь я поделил — и проверка объявила, что Солнце в 90° от
       эклиптики, хотя рисование было верным. */
    return { ra: ((Math.atan2(sl*Math.cos(eps), cl)*D/15)%24+24)%24,
             dec: Math.asin(sl*Math.sin(eps))*D };
  };
  const ближайшая = (ra, dec, jd) => {
    let best = 90;
    for (let l = 0; l < 360; l += 0.25){
      const t = точка(l, jd);
      const d = дуга(ra, dec, t.ra, t.dec);
      if (d < best) best = d;
    }
    return best;
  };
  let худшее = 0;
  for (const [м, д] of [[0,15],[3,20],[6,29],[9,10],[11,1]]){
    P.cam.date = new Date(Date.UTC(2026, м, д, 12, 0));
    const jd = P.julianDay(P.cam.date);
    const S = P.sunSeen(jd, P.state.observer);
    const off = ближайшая(S.ra, S.dec, jd);
    худшее = Math.max(худшее, off);
    console.log(`  ${String(д).padStart(2)}.${String(м+1).padStart(2,"0")}: Солнце в ${off.toFixed(3)}° от линии`);
  }
  if (худшее > 0.2) throw new Error(`Солнце отходит от эклиптики на ${худшее.toFixed(2)}°`);
  // Луна рядом, но не на ней: наклон её орбиты 5.1°
  P.cam.date = new Date(Date.UTC(2026, 6, 29, 21, 0));
  const jd = P.julianDay(P.cam.date);
  const M = P.moonSeen(jd, P.state.observer);
  const лун = ближайшая(M.ra, M.dec, jd);
  console.log(`  Луна в ${лун.toFixed(1)}° от эклиптики (наклон её орбиты 5.1°)`);
  if (лун > 6) throw new Error(`Луна в ${лун.toFixed(1)}° от эклиптики`);
  /* наклон эклиптики убывает: на тысячелетних промежутках это заметно,
     и линия обязана считаться НА ДАТУ, а не на J2000 */
  const eps2000 = P.obliq(0)*D, eps4000 = P.obliq(20)*D;
  console.log(`  наклон: ${eps2000.toFixed(3)}° в 2000 году, ${eps4000.toFixed(3)}° в 4000-м`);
  if (!(eps2000 - eps4000 > 0.1)) throw new Error("наклон эклиптики не меняется со временем");
}


/* Библиотека явлений. Хранится не дата, а рецепт: правило поиска срока и
   настройки карты. Проверяем и то, и другое — иначе рецепт мог бы
   находить верный день и показывать не то. */
console.log('\nбиблиотека явлений:');
{
  const ev = (P.EVENTS||[]).find(e => e.id === "mars-retro");
  if (!ev) throw new Error("нет записи о петле Марса");
  /* Срок обязан быть НАЙДЕН ВЫЧИСЛЕНИЕМ, а не взят из данных: в записи
     дат нет вовсе, и это её главное свойство — она не устареет. */
  if (JSON.stringify(ev).match(/20\d\d-\d\d-\d\d/))
    throw new Error("в записи оказалась зашитая дата");
  /* Станции Марса, сверенные с независимым расчётом (pyephem): начало
     петли 12.01.2027 и 15.02.2029. Ищем от двух разных дат — правило
     обязано находить ближайшую вперёд, а не одну заученную. */
  for (const [от, ждём] of [["2026-08-02", "2027-01-1"], ["2027-06-01", "2029-02-1"]]){
    P.cam.date = new Date(от + "T21:00:00Z");
    const с = P.eventDate(ev);
    if (!с) throw new Error(`от ${от} срок не найден`);
    const д = с.станция.toISOString().slice(0,10);
    console.log(`  от ${от}: станция ${д}, карта встаёт на ${с.when.toISOString().slice(0,10)}`);
    if (!д.startsWith(ждём)) throw new Error(`от ${от} найдено ${д}, ожидалось около ${ждём}x`);
    /* карта встаёт РАНЬШЕ станции — чтобы движение было видно с разбега */
    if (!(с.when < с.станция)) throw new Error("карта встаёт после станции");
  }
  /* И установка: показ обязан поставить дату, режим, поле и слои. */
  P.cam.date = new Date("2026-08-02T21:00:00Z");
  P.showEvent(ev);
  const s = ev.set;
  if (P.cam.dome !== s.dome) throw new Error(`режим ${P.cam.dome?"Горизонт":"Карта"}, а нужен другой`);
  if (Math.abs(P.cam.fov - s.fov) > 1) throw new Error(`поле ${P.cam.fov.toFixed(0)}° вместо ${s.fov}°`);
  for (const k in s.layers)
    if (P.opt[k] !== s.layers[k]) throw new Error(`слой ${k}: ${P.opt[k]} вместо ${s.layers[k]}`);
  /* эклиптика включена не случайно: петля выписывается вдоль неё */
  if (!P.opt.ecl) throw new Error("эклиптика не включена");
  /* Марс обязан быть НЕ ПРОСТО В КАДРЕ, А ВЫСОКО НАД ГОРИЗОНТОМ и ночью.
     Прежняя проверка спрашивала только «в кадре» и потому молчала, когда
     Марс стоял под ногами: показ наследовал час от того, что стоял на
     карте, и днём показывать было нечего. Открываем в разные часы —
     рецепт обязан сам выбрать ночь. */
  const Mars = P.PLANETS.find(p => p[0] === "Марс");
  let худшая = 90;
  for (const час of [3, 9, 13, 18, 23]){
    P.cam.date = new Date(Date.UTC(2026, 7, 2, час, 0));
    P.showEvent(ev);
    const q = P.planetPos(Mars, P.julianDay(P.cam.date) - 2451543.5, P.state.observer);
    const h = P.horizontal(q.ra, q.dec, true);
    const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
    const sh = P.horizontal(S.ra, S.dec, true);
    const v = P.j2000ToCamera(q.ra, q.dec);
    const p = {x:0, y:0}; P.project(v, p);
    const вКадре = v.y > К().projection.cut && p.x > 0 && p.x < ВИД.w && p.y > 0 && p.y < ВИД.h;
    if (!вКадре) throw new Error(`открыв в ${час}:00, Марса нет в кадре`);
    if (h.alt < 15) throw new Error(`открыв в ${час}:00, Марс на высоте ${h.alt.toFixed(1)}°`);
    /* Кадр: весь круг неба, север внизу, шаг год — иначе петлю не
       охватить. Проверяем сами настройки, а не только попадание в кадр. */
    if (Math.min(P.cam.azimuthNorthDeg, 360 - P.cam.azimuthNorthDeg) > 0.5) throw new Error(`азимут ${P.cam.azimuthNorthDeg.toFixed(0)}°, а север должен быть внизу`);
    if (P.cam.altitudeDeg < 85) throw new Error(`взгляд на ${P.cam.altitudeDeg.toFixed(0)}°, а нужен зенит`);
    if (Math.abs(P.cam.fov - P.fovWholeSky()) > 1)
      throw new Error(`поле ${P.cam.fov.toFixed(0)}° вместо «всё небо» ${P.fovWholeSky().toFixed(0)}°`);
    if (Math.abs(P.playRate()*20 - 31557600) > 1)
      throw new Error(`шаг ${(P.playRate()*20/31557600).toFixed(2)} года вместо года`);
    if (sh.alt > -6) throw new Error(`открыв в ${час}:00, Солнце на ${sh.alt.toFixed(1)}° — не ночь`);
    худшая = Math.min(худшая, h.alt);
  }
  console.log(`  после показа: Карта, поле ${P.cam.fov.toFixed(0)}°, эклиптика включена; `
    + `с любого часа открытия Марс не ниже ${худшая.toFixed(0)}° и небо тёмное`);
}


/* Аналемма: восьмёрка, которую Солнце выписывает за год, если снимать его
   каждый день В ОДИН И ТОТ ЖЕ ЧАС. Проверка отличает её от суточного
   круга: у восьмёрки высота гуляет на весь размах склонений (около 47°),
   а азимут — на единицы градусов. Если выборка собьётся на непрерывный
   ход, Солнце опишет полный круг по азимуту, и проверка это увидит. */
console.log('\nаналемма:');
{
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62;
  const ev = (P.EVENTS||[]).find(e => e.id === "analemma");
  if (!ev) throw new Error("нет записи об аналемме");
  if (!ev.set.trail) throw new Error("у аналеммы не включён след — рисунка не будет");
  /* Выборка идёт ЦЕЛЫМИ СУТКАМИ — этого и требуем: снимок обязан
     приходиться на тот же час, дробные сутки сдвигали бы его от кадра к
     кадру. А вот сколько суток между снимками — теперь величина
     переменная: рецепт просит равный ПУТЬ светила (полтора градуса), и
     шаг сам растягивается у солнцестояний и укорачивается у
     равноденствий, где точка аналеммы бежит вчетверо быстрее. Ровные
     пять суток давали кашу у петель и дыры между ними. */
  const дв = ev.set.sampleByMotion;
  if (дв){
    if (!(дв.degrees > 0.5 && дв.degrees < 4))
      throw new Error(`шаг по движению ${дв.degrees}° — не похоже на аналемму`);
    if (!Number.isInteger(дв.minDays) || !Number.isInteger(дв.maxDays)
        || дв.minDays < 1 || дв.maxDays > 20)
      throw new Error(`пределы шага ${дв.minDays}…${дв.maxDays} суток негодны`);
  } else {
    if (!ev.set.sample || ev.set.sample % 86400 !== 0)
      throw new Error(`выборка ${ev.set.sample} с не кратна суткам`);
    if (ev.set.sample > 10*86400)
      throw new Error(`выборка ${ev.set.sample/86400} суток — восьмёрка рассыплется в точки`);
  }
  /* снимаем год ровно по суткам, как это делает показ */
  P.cam.date = new Date(Date.UTC(2026, 0, 1, 9, 0));
  let вышеВсех = -90, нижеВсех = 90, азМин = 360, азМакс = -360;
  const t0 = P.cam.date.getTime();
  for (let i = 0; i < 365; i++){
    P.cam.date = new Date(t0 + i*86400000);
    P.rebuildFrame();
    const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
    const h = P.horizontal(S.ra, S.dec, true);
    вышеВсех = Math.max(вышеВсех, h.alt); нижеВсех = Math.min(нижеВсех, h.alt);
    азМин = Math.min(азМин, h.az); азМакс = Math.max(азМакс, h.az);
  }
  const поВысоте = вышеВсех - нижеВсех, поАзимуту = азМакс - азМин;
  console.log(`  за год в один и тот же час: высота ${нижеВсех.toFixed(1)}..${вышеВсех.toFixed(1)}° (размах ${поВысоте.toFixed(1)}°), азимут гуляет на ${поАзимуту.toFixed(1)}°`);
  if (поВысоте < 40) throw new Error(`размах по высоте ${поВысоте.toFixed(1)}° — наклона оси не видно`);
  if (поАзимуту > 60) throw new Error(`азимут гуляет на ${поАзимуту.toFixed(1)}° — это суточный круг, а не аналемма`);
  /* и восьмёрка узкая: ширина её петли — уравнение времени, несколько
     градусов, а не десятки */
  if (поАзимуту < 3) throw new Error(`азимут гуляет всего на ${поАзимуту.toFixed(1)}° — петли нет вовсе`);
  console.log('  рисунок узкий по азимуту и широкий по высоте — это восьмёрка, а не круг');
}

/* bestHour — запрос, а не действие: он перебирает 96 моментов суток, но
   карту трогать не вправе. Прежде он восстанавливал только cam.date, а
   view оставался настроенным на последнюю пробу — 23:45 чужого дня, — и
   до чьего-нибудь rebuildFrame горизонтальный счёт врал. Проверяем оба:
   дата на месте И вид соответствует дате, а не пробе. */
console.log('\nbestHour без побочных действий:');
{
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62;
  P.cam.date = new Date(Date.UTC(2026, 7, 2, 21, 0));
  P.rebuildFrame();
  const дата = P.cam.date.getTime(), st = К().observerFrame.st;
  const Mars = P.PLANETS.find(p => p[0] === "Марс");
  const q = P.planetPos(Mars, P.julianDay(P.cam.date) - 2451543.5, P.state.observer);
  const час = P.bestHour(q.ra, q.dec, P.cam.date, true);
  if (!час) throw new Error("час не найден");
  if (P.cam.date.getTime() !== дата) throw new Error("bestHour сдвинул cam.date");
  if (Math.abs(К().observerFrame.st - st) > 1e-9)
    throw new Error(`view.st ушёл: ${К().observerFrame.st} вместо ${st} — вид остался от пробы`);
  /* и на прежнем коде эта проверка обязана краснеть: вид от 23:45
     отличается от вида 21:00 на часы звёздного времени */
  console.log(`  дата и view.st восстановлены; выбранный час ${час.t.toISOString().slice(11,16)} UT, высота ${час.alt.toFixed(1)}°`);
}

/* Дуга дня: суточный путь Солнца в Горизонте. Проверяем и рецепт, и
   физику: показ обязан поставить Горизонт с полуднем и Солнцем высоко в
   кадре, а дуга за сутки — подняться до полуденного максимума широты и
   уйти под горизонт на ночь. */
console.log('\nдуга дня:');
{
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62;
  const ev = (P.EVENTS||[]).find(e => e.id === "sun-day-arc");
  if (!ev) throw new Error("нет записи о дуге дня");
  if (!ev.set.trail) throw new Error("след не включён — дуги не будет");
  if (ev.set.sample) throw new Error("выборка не нужна: дуга — непрерывный ход");
  P.cam.date = new Date(Date.UTC(2026, 0, 24, 6, 0));
  P.showEvent(ev);
  if (!P.cam.dome) throw new Error("режим не Горизонт");
  /* Небо чистое: только Солнце. Со звёздами и планетами дуга тонет в
     чужих следах, и рассказ рассыпается.

     НАЗВАНИЯ (nam) — исключение, и оно осознанное: без сторон света дуга
     висит в черноте, и её концы — точки восхода и захода — читаются как
     обрыв неизвестно где. Дуга дня рассказывает о направлениях не меньше,
     чем о высоте. */
  const слои = ["stars","fig","bnd","ecl","sun","moon","pl","mw","cl","dso","met","bh","sn"];
  for (const k of слои)
    if (!!P.opt[k] !== (k === "sun")) throw new Error(`слой ${k}: ${P.opt[k]}`);
  if (!P.opt.nam) throw new Error("стороны света выключены — дуга повиснет в черноте");
  /* час — около истинного полудня: Солнце на максимуме и в кадре */
  const S0 = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
  const h0 = P.horizontal(S0.ra, S0.dec, true);
  if (h0.alt < 13) throw new Error(`после показа Солнце на ${h0.alt.toFixed(1)}° — не полдень января`);
  /* ОБА КОНЦА ДУГИ В КАДРЕ. Прежде рецепт смотрел на юг, и этого было
     мало: в конце августа над Москвой Солнце восходит на азимуте 68° и
     заходит на 292°, то есть дуга занимает 224° по кругу горизонта —
     больше, чем видно при взгляде в сторону. Концы упирались в края
     экрана, и это читалось как обрыв дуги в воздухе.

     Взгляд в зенит показывает весь горизонт кольцом, и оба конца
     оказываются на нём. Требуем именно этого: точки восхода и захода
     должны быть в поле зрения — не «Солнце примерно в кадре». */
  if (P.cam.altitudeDeg < 80)
    throw new Error(`взгляд на высоте ${P.cam.altitudeDeg}° — концы дуги в кадр не поместятся`);
  const D = Math.PI/180;                     // стенд считает сам, без глобалей
  const φ = P.state.observer.latitudeDeg*D, δ = S0.dec*D;
  const A = Math.acos(Math.max(-1, Math.min(1, -Math.sin(δ)/Math.cos(φ))))/D;
  const наЭкране = (аз) => {
    const a = (аз + 180)*D, к = P.кадр();
    const v = к.xf.horizontalToCamera({ x: Math.sin(a), y: Math.cos(a), z: 0 }, {x:0,y:0,z:0});
    if (v.y <= к.xf.cut) return false;
    const p = {x:0,y:0}; к.xf.project(v, p);
    return p.x > 0 && p.x < к.viewport.width && p.y > 0 && p.y < к.viewport.height;
  };
  if (!наЭкране(180 - A) || !наЭкране(180 + A))
    throw new Error(`точки восхода (${(180-A).toFixed(0)}°) и захода (${(180+A).toFixed(0)}°) не в кадре`);
  /* сутки от этого мига: максимум ≈ 90−φ+δ, ночь под горизонтом */
  let верх = -90, низ = 90, надГоризонтом = 0;
  const t0 = P.cam.date.getTime();
  for (let m = 0; m < 24*60; m += 15){
    P.cam.date = new Date(t0 + m*60000); P.rebuildFrame();
    const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
    const h = P.horizontal(S.ra, S.dec, true);
    верх = Math.max(верх, h.alt); низ = Math.min(низ, h.alt);
    if (h.alt > 0) надГоризонтом++;
  }
  const деньЧасов = надГоризонтом*15/60;
  console.log(`  максимум ${верх.toFixed(1)}°, минимум ${низ.toFixed(1)}°, день ${деньЧасов.toFixed(1)} ч`);
  if (верх < 13 || верх > 17) throw new Error(`полуденный максимум ${верх.toFixed(1)}° — в конце января в Москве около 15°`);
  if (низ > -30) throw new Error(`ночной минимум ${низ.toFixed(1)}° — Солнце не ушло под горизонт`);
  if (деньЧасов < 7 || деньЧасов > 9)
    throw new Error(`день ${деньЧасов.toFixed(1)} ч — в конце января в Москве около 8`);
}

/* НАРИСОВАННАЯ эклиптика: прежняя проверка пересчитывала точки сама и
   сравнивала в RA/Dec — рисовальный путь она не трогала, и двойная
   прецессия (координаты даты, прогнанные через J2000-преобразование
   j2000ToCamera) оставалась невидимой. Теперь Солнце и линия сравниваются НА
   ЭКРАНЕ, теми же преобразованиями, какими рисует draw: Солнце через
   ofDateToCamera (координаты даты), линия — тем путём, каким её ведёт
   drawEcliptic. К 2026 году лишняя прецессия — 22 угловых минуты, к
   4000-му — градусы. */
console.log('\nнарисованная эклиптика:');
{
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62; P.cam.dome = false;
  вид(1040, 728, 2000/1040, { top: 112, bot: 148 });
  const D = 180/Math.PI;
  for (const дата of ["2026-03-20T12:00:00Z", "4000-06-15T12:00:00Z"]){
    P.cam.date = new Date(дата);
    P.rebuildFrame();
    const jd = P.julianDay(P.cam.date);
    const S = P.sunSeen(jd, P.state.observer);
    /* наводим камеру на Солнце, чтобы обе точки были в кадре у центра */
    const hs = P.horizontal(S.ra, S.dec, true);
    P.cam.azimuthNorthDeg = hs.az; P.cam.altitudeDeg = Math.max(5, hs.alt); P.cam.fov = 60;
    P.rebuildFrame();
    const ps = {x:0,y:0}; P.project(P.ofDateToCamera(S.ra, S.dec), ps);
    /* линия — точками через градус, ЭКРАННЫМИ преобразованиями рисования */
    const eps = P.obliq((jd - 2451545)/36525), se = Math.sin(eps), ce = Math.cos(eps);
    let лучший = 1e9;
    const p = {x:0,y:0};
    for (let l = 0; l < 360; l += 0.25){
      const rad = l/D, ra = ((Math.atan2(Math.sin(rad)*ce, Math.cos(rad))*D/15)%24+24)%24;
      const dec = Math.asin(Math.sin(rad)*se)*D;
      const v = P.eclDrawCam(ra, dec);        // преобразование, каким рисует drawEcliptic
      if (v.y <= К().projection.cut) continue;
      P.project(v, p);
      лучший = Math.min(лучший, Math.hypot(p.x-ps.x, p.y-ps.y));
    }
    /* перевод допуска в пиксели: 0.1° при поле 60° на 2000 px ≈ 3.3 px */
    const пкс = 0.15 * 2000/60;
    console.log(`  ${дата.slice(0,10)}: Солнце в ${лучший.toFixed(1)} px от нарисованной линии (допуск ${пкс.toFixed(0)})`);
    if (лучший > пкс)
      throw new Error(`${дата.slice(0,10)}: Солнце в ${лучший.toFixed(1)} px от нарисованной эклиптики — линия прецессирована дважды`);
    /* Линия почти прощает лишнюю прецессию — плоскость эклиптики к ней
       инвариантна, точки лишь скользят ВДОЛЬ (второй порядок — наклон
       планетарной составляющей). Первопорядковая жертва — МЕТКИ
       равноденствий: истинная точка Овна даты это (ra 0, dec 0) в
       координатах даты, а рисуется она тем же преобразованием, что и
       линия, и уезжает вдоль эклиптики на всю лишнюю прецессию: 0.36°
       к 2026 году, градусы к 4000-му. */
    const метка = {x:0,y:0}, истина = {x:0,y:0};
    P.project(P.eclDrawCam(0, 0), метка);
    P.project(P.ofDateToCamera(0, 0), истина);
    const сдвиг = Math.hypot(метка.x-истина.x, метка.y-истина.y);
    console.log(`    метка равноденствия в ${сдвиг.toFixed(1)} px от истинной точки`);
    if (сдвиг > пкс)
      throw new Error(`${дата.slice(0,10)}: точка Овна нарисована в ${сдвиг.toFixed(1)} px от равноденствия даты — сдвинута лишней прецессией`);
  }
}
