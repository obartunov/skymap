/* ── Жизненный цикл явления: что вернуть, а что оставить человеку ─────
 *
 * Договор один: при закрытии исчезает только то, чем явление ЕЩЁ
 * владеет. Тронул человек — область его навсегда. Камера в снимок не
 * входит вовсе: рецепт наводит один раз, дальше взгляд принадлежит
 * человеку.
 *
 * Каждая проба сперва доказывает, что состояния РАЗНЫЕ: сравнение
 * одинакового прошло бы и на сломанном коде.
 */
import fs from 'fs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: 7 });
    return () => {}; }, set: () => true });
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], hidden:true,
  classList:{ add(){}, remove(){}, toggle(){}, contains(){return false} },
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false,
  addEventListener(){}, removeEventListener(){}, setAttribute(){}, removeAttribute(){},
  getAttribute(){return null}, getContext:()=>ctx, setPointerCapture(){}, closest(){return null},
  appendChild(){}, querySelectorAll(){return[]},
  getBoundingClientRect(){ return {x:0,y:0,left:0,top:0,right:0,bottom:0,width:0,height:0}; } }; }
const els = {};
global.document = { getElementById: id => (els[id] ||= mkEl(id)), createElement: () => mkEl('x'),
  body: mkEl('b'), addEventListener(){}, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, "navigator", { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.getComputedStyle = () => ({ display: "none", visibility: "hidden", opacity: "1" });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
            .replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,opt,LAYER_KEYS,rebuildFrame,setInputViewport,показания,
        начатьЯвление,закрытьЯвление,жцРецептТронул,жцЧеловекТронул,жцСлой,жцОткрыто,
        trailEngine,setRefraction,setNavSpan,createEarthObserver,applyCoords,setLayer,opt,
        кУмолчаниям,currentScene,encodeScene,decodeScene,applyScene,
        EVENTS:window.EVENTS,showEvent,опВыйти,setPhenomenon};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };
P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });

const точка = (id, п) => ({ id, entityId: "moon", parameter: { kind: "time", value: п },
                            instantMs: п, sky: { x: п/1e4, y: 0.2, z: 0.3 }, styleRole: "primary" });
const состояние = () => ({
  дата: +P.cam.date,
  место: `${P.state.observer.latitudeDeg.toFixed(3)}/${P.state.observer.longitudeEastDeg.toFixed(3)}`,
  рефракция: !!P.state.display.refraction,
  промежуток: `${P.state.time.navSpan.value}${P.state.time.navSpan.unit}`,
  слои: P.LAYER_KEYS.map(k => P.opt[k] ? "1" : "0").join(""),
  след: P.trailEngine.snapshot().map(т => т.id).sort().join(","),
});
/* Рецепт, сыгранный руками: так проба говорит ровно то, что проверяет,
   и не зависит от того, какой сюжет сегодня лежит в библиотеке. */
function рецептСтавит({ дата, место, слои = {}, рефракция, промежуток, след }){
  if (дата !== undefined){ P.жцРецептТронул("дата"); P.cam.date = new Date(дата); }
  if (место){ P.жцРецептТронул("место");
    Object.assign(P.state.observer, P.createEarthObserver(место)); }
  for (const k in слои){ P.жцРецептТронул(P.жцСлой(k)); P.opt[k] = слои[k]; }
  if (рефракция !== undefined){ P.жцРецептТронул("рефракция"); P.setRefraction(рефракция); }
  if (промежуток){ P.жцРецептТронул("промежуток"); P.setNavSpan(промежуток); }
  if (след){ P.жцРецептТронул("след"); P.trailEngine.restore(след); }
}

/* ── L1: без действий человека возвращается всё ─────────────────────── */
console.log('L1. рецепт поставил — закрытие вернуло:');
{
  P.cam.date = new Date(Date.UTC(1987, 4, 3, 21, 0));
  Object.assign(P.state.observer, P.createEarthObserver({ latitudeDeg: 59.94, longitudeEastDeg: 30.31 }));
  P.opt.fig = false; P.opt.mw = true; P.setRefraction(true);
  P.setNavSpan({ value: 6, unit: "hour" });
  const до = состояние();
  P.начатьЯвление();
  рецептСтавит({ дата: Date.UTC(2026, 7, 26, 12, 0),
                 место: { latitudeDeg: 0, longitudeEastDeg: 0 },
                 слои: { fig: true, mw: false }, рефракция: false,
                 промежуток: { value: 1, unit: "day" } });
  const внутри = состояние();
  for (const k of Object.keys(до))
    if (k !== "след") must(до[k] !== внутри[k], `проба вакуумна: ${k} не изменилось рецептом`);
  P.закрытьЯвление();
  const после = состояние();
  for (const k of ["дата","место","рефракция","промежуток","слои"])
    must(после[k] === до[k], `${k}: ${до[k]} → ${после[k]}`);
  console.log(`  дата, место, рефракция, промежуток и слои вернулись`);
}

/* ── L2: камера НЕ возвращается — и это сознательно ─────────────────── */
console.log('\nL2. камера остаётся человеку:');
{
  P.state.camera.azimuthNorthDeg = 10; P.state.camera.altitudeDeg = 20; P.state.camera.zoom = 1;
  const C0 = JSON.stringify({ az: P.state.camera.azimuthNorthDeg, alt: P.state.camera.altitudeDeg });
  P.начатьЯвление();
  P.state.camera.azimuthNorthDeg = 200; P.state.camera.altitudeDeg = 5;   // наводка рецепта
  const C1 = JSON.stringify({ az: P.state.camera.azimuthNorthDeg, alt: P.state.camera.altitudeDeg });
  must(C0 !== C1, "проба вакуумна: наводка не изменила камеру");
  P.закрытьЯвление();
  must(JSON.stringify({ az: P.state.camera.azimuthNorthDeg,
                        alt: P.state.camera.altitudeDeg }) === C1,
       "камера откатилась к тому, что было до явления");
  console.log(`  наводка ${C1} пережила закрытие, ${C0} не вернулось`);
}

/* ── L3: человек тронул дату — она его ──────────────────────────────── */
console.log('\nL3. дата, тронутая человеком, не откатывается:');
{
  const D0 = Date.UTC(1990, 0, 1, 12, 0);
  P.cam.date = new Date(D0);
  P.начатьЯвление();
  рецептСтавит({ дата: Date.UTC(2026, 5, 1, 12, 0) });
  P.жцЧеловекТронул("дата");                       // так отмечают поля даты и часов
  const D2 = Date.UTC(2001, 8, 11, 3, 0);
  P.cam.date = new Date(D2);
  P.закрытьЯвление();
  must(+P.cam.date === D2, `дата ${new Date(+P.cam.date).toISOString()} вместо выбранной человеком`);
  console.log(`  ${new Date(D2).toISOString().slice(0,10)} осталась`);
}

/* ── L4: владение по КЛЮЧУ слоя, а не по слоям вообще ───────────────── */
console.log('\nL4. одно нажатие человека не оставляет чужие слои:');
{
  P.opt.fig = false; P.opt.mw = true; P.opt.bnd = false;
  P.начатьЯвление();
  рецептСтавит({ слои: { fig: true, mw: false } });
  must(P.opt.fig === true && P.opt.mw === false, "проба вакуумна: рецепт слои не изменил");
  /* Человек берёт слой, которого рассказ НЕ КАСАЛСЯ, и ставит его иначе,
     чем было при входе. Иначе проба вакуумна: если человек лишь вернёт
     слою прежнее значение, откат «всех слоёв разом» даст тот же ответ и
     останется незамеченным (проверено красной пробой). */
  P.жцЧеловекТронул(P.жцСлой("bnd"));  P.opt.bnd = true;
  P.закрытьЯвление();
  must(P.opt.bnd === true, "слой человека откатили — владение взято на все слои разом");
  must(P.opt.mw === true, "слой рассказа не вернулся");
  must(P.opt.fig === false, "слой рассказа fig не вернулся к тому, что было при входе");
  console.log(`  bnd остался человеческим (вкл), mw вернулся (вкл)`);
}

/* ── L5, L6: след ───────────────────────────────────────────────────── */
console.log('\nL5, L6. след человека переживает, забранный — остаётся:');
{
  const U = [точка("u1", 1000), точка("u2", 2000)];
  P.trailEngine.restore(U);
  P.начатьЯвление();
  рецептСтавит({ след: [точка("p1", 7000)] });
  must(состояние().след === "p1", "проба вакуумна: рецепт след не заменил");
  P.закрытьЯвление();
  must(состояние().след === "u1,u2", `после закрытия след «${состояние().след}»`);
  /* L6: человек сам распорядился следом — нынешний остаётся ему */
  P.trailEngine.restore(U);
  P.начатьЯвление();
  рецептСтавит({ след: [точка("p1", 7000)] });
  P.жцЧеловекТронул("след");
  P.trailEngine.restore([точка("q1", 9000), точка("q2", 9500)]);
  P.закрытьЯвление();
  must(состояние().след === "q1,q2", `забранный человеком след откатили: «${состояние().след}»`);
  console.log(`  без действий человека вернулся u1,u2; после его действия остался q1,q2`);
}

/* ── L7: явление → явление ──────────────────────────────────────────── */
console.log('\nL7. переход A → B не тащит хвост A:');
{
  P.opt.bnd = false;
  P.начатьЯвление();                                   // A
  рецептСтавит({ слои: { bnd: true } });
  must(P.opt.bnd === true, "проба вакуумна: A слой не включил");
  /* Открытие B: прежний цикл закрывается с откатом, и снимок B видит
     ИСХОДНОЕ небо человека, а не навязанное рассказом A. */
  P.закрытьЯвление(); P.начатьЯвление();               // B
  must(P.opt.bnd === false, "B начался с неба, поставленного A");
  P.закрытьЯвление();
  must(P.opt.bnd === false, "закрытие B вернуло слой A");
  console.log(`  B увидел исходный bnd=выкл, и закрытие B его не воскресило`);
}

/* ── L8: сцена заменяет мир без отката ──────────────────────────────── */
console.log('\nL8. применение сцены бросает цикл без отката:');
{
  P.opt.dso = false;
  P.trailEngine.restore([точка("u1", 1000)]);
  P.начатьЯвление();
  /* След нарочно: сцена его НЕ переносит, поэтому по нему и видно, был
     ли откат. Слои и дата тут не годятся — их сцена ставит сама, и
     откат перед применением остался бы незаметным (красная проба). */
  рецептСтавит({ слои: { dso: true }, дата: Date.UTC(2030, 0, 1, 12, 0),
                 след: [точка("p1", 7000)] });
  const строка = P.encodeScene(P.currentScene());
  const разбор = P.decodeScene("#" + строка);
  must(разбор.scene && !разбор.error, "сцена не разобралась");
  P.applyScene(разбор.scene);
  must(!P.жцОткрыто(), "после применения сцены цикл остался открытым");
  must(P.opt.dso === true, "сцена откатила состояние прежнего явления");
  const п = P.показания(P.cam.date);
  must(п.y === 2030, `год после сцены ${п.y}`);
  must(состояние().след === "p1",
       `сцена откатила след прежнего явления: «${состояние().след}»`);
  console.log(`  мир заменён сценой (2030, dso вкл), прежний снимок отброшен без отката`);
}

/* ── L9: умолчания владения не спрашивают ───────────────────────────── */
console.log('\nL9. «К умолчаниям» сильнее любого владения:');
{
  P.cam.date = new Date(Date.UTC(1999, 0, 1));
  P.начатьЯвление();
  рецептСтавит({ слои: { mer: true } });
  P.жцЧеловекТронул("дата"); P.cam.date = new Date(Date.UTC(1888, 0, 1));
  P.кУмолчаниям();
  must(!P.жцОткрыто(), "после умолчаний цикл остался открытым");
  const п = P.показания(P.cam.date);
  must(п.y >= 2025, `год после умолчаний ${п.y} — взяли пользовательский, а не «сейчас»`);
  console.log(`  забранная человеком дата 1888 уступила умолчаниям (${п.y})`);
}

/* ── L10: закрытие настоящего опыта убирает лабораторию ─────────────── */
console.log('\nL10. закрытие опыта уносит лабораторию, но не камеру:');
{
  const ev = (P.EVENTS || []).find(e => e.id === "moon-latitude");
  if (!ev){ console.log("  рецепта опыта нет — проверять нечего"); }
  else {
    P.showEvent(ev);
    must(P.state.lab.active && P.state.latlab.active, "опыт не открылся — проба вакуумна");
    const C = JSON.stringify({ az: P.state.camera.azimuthNorthDeg,
                               alt: P.state.camera.altitudeDeg, zoom: P.state.camera.zoom });
    P.опВыйти();
    must(!P.state.lab.active && !P.state.latlab.active, "лаборатория пережила закрытие");
    must(!P.жцОткрыто(), "цикл явления остался открытым после выхода");
    must(JSON.stringify({ az: P.state.camera.azimuthNorthDeg,
                          alt: P.state.camera.altitudeDeg,
                          zoom: P.state.camera.zoom }) === C, "камера откатилась при выходе");
    console.log(`  лаборатория закрыта, учебной Луны нет, камера осталась ${C}`);
  }
}

/* ── C5: фигуры и названия созвездий — два независимых владения ─────── */
console.log('\nC5. владение по ключу: фигуры и названия созвездий:');
{
  P.setLayer("fig", false, "человек"); P.setLayer("figNam", false, "человек");
  P.начатьЯвление();
  рецептСтавит({ слои: { fig: true, figNam: true } });
  must(P.opt.fig && P.opt.figNam, "проба вакуумна: рассказ ключи не включил");
  P.жцЧеловекТронул(P.жцСлой("figNam"));  P.opt.figNam = false;
  P.закрытьЯвление();
  must(P.opt.figNam === false, "названия созвездий, взятые человеком, откатили");
  must(P.opt.fig === false, "фигуры не вернулись к тому, что было до рассказа");
  console.log(`  fig вернулся рассказом, figNam остался человеческим`);
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nжизненный цикл: возвращается только своё');
if (провалов) process.exit(1);
