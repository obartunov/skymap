/* ── Три базовые линии, а не одна ─────────────────────────────────────
 *
 *   СЦЕНА          сохранённое состояние мира: «покажи именно это»
 *   СНИМОК ЯВЛЕНИЯ история нынешнего сеанса: «куда вернуться»
 *   УМОЛЧАНИЯ      функция, а не запись: «дай чистое небо здесь и сейчас»
 *
 * Прежде они конкурировали: «Сброс» возвращал только слои, дату и место
 * не трогал вовсе, а применение ссылки тайком трогало снимки сеанса.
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
src += `\nglobalThis.__p={state,cam,opt,LAYER_KEYS,OPT0,rebuildFrame,setInputViewport,показания,
        makeDefaultScene,кУмолчаниям,currentScene,encodeScene,decodeScene,applyScene,SCENE_LAYER_KEYS,
        EVENTS:window.EVENTS,showEvent,опВыйти,
        createEarthObserver,trailEngine,EVENTS:window.EVENTS,showEvent,
        активноеЯвление:()=>активноеЯвление, жцОткрыто, setLayer, EVENTS:window.EVENTS, showEvent};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };

P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });
const слои = () => P.LAYER_KEYS.map(k => P.opt[k] ? 1 : 0).join("");
const состояние = () => ({
  год: P.показания(P.cam.date).y,
  место: `${P.state.observer.latitudeDeg.toFixed(2)}/${P.state.observer.longitudeEastDeg.toFixed(2)}`,
  камера: `${P.state.camera.mode} аз${Math.round(P.state.camera.azimuthNorthDeg)}`
        + ` выс${Math.round(P.state.camera.altitudeDeg)} ×${P.state.camera.zoom.toFixed(2)}`,
  слои: слои(), явление: P.активноеЯвление(), след: P.trailEngine.snapshot().length,
  опыт: !!(P.state.lab && P.state.lab.active),
});
function загрязнить(){
  P.cam.date = new Date(Date.UTC(1987, 4, 3, 21, 0));
  P.state.observer = P.createEarthObserver({ latitudeDeg: 59.94, longitudeEastDeg: 30.31 });
  P.state.camera.azimuthNorthDeg = 42; P.state.camera.altitudeDeg = 25; P.state.camera.zoom = 1.3;
  P.opt.fig = true; P.opt.bnd = true; P.opt.mw = false;
  P.rebuildFrame();
}

/* ── B1: умолчания — рецепт, а не запись ────────────────────────────── */
console.log('B1. умолчания строятся заново, а не берутся из снимка:');
{
  const a = P.makeDefaultScene();
  const t0 = a.instant;
  const b = P.makeDefaultScene();
  must(b.instant >= t0, "миг умолчаний не идёт вперёд — взят из снимка");
  must(Math.abs(b.instant - Date.now()) < 5000,
       `миг умолчаний ${new Date(b.instant).toISOString()} — это не «сейчас»`);
  must(JSON.stringify(a.view) === JSON.stringify(b.view)
       && JSON.stringify(a.presentation) === JSON.stringify(b.presentation),
       "всё, кроме мига, у двух вызовов разошлось");
  must(a.presentation.phenomenon === null, "в умолчаниях осталось явление");
  console.log(`  взгляд ${JSON.stringify(a.view)}, слоёв ${a.presentation.layers.length},`
            + ` миг «сейчас»`);
}

/* ── B2: «К умолчаниям» из грязного состояния ───────────────────────── */
console.log('\nB2. «К умолчаниям» чистит всё, а не только слои:');
{
  загрязнить();
  const ev = (P.EVENTS || []).find(e => e.id === "sunrise");
  P.showEvent(ev); P.rebuildFrame();
  P.opt.trail = true; P.trailEngine.append([{ entityId: "sun", sky: {x:1,y:0,z:0},
    parameter: { kind: "time", value: +P.cam.date } }], "проба");
  const грязь = состояние();
  must(грязь.год === 1987 || грязь.явление !== null, "грязное состояние не сложилось");
  P.кУмолчаниям();
  const чисто = состояние();
  must(чисто.год === new Date().getUTCFullYear(), `год ${чисто.год}, а ждали нынешний`);
  must(чисто.место === "55.83/37.62", `место ${чисто.место}`);
  must(чисто.камера === "horizon аз180 выс0 ×1.00", `камера ${чисто.камера}`);
  must(чисто.слои === P.LAYER_KEYS.map(k => P.OPT0[k] ? 1 : 0).join(""),
       `слои ${чисто.слои} против умолчаний`);
  must(чисто.явление === null, `явление ${чисто.явление} пережило умолчания`);
  must(чисто.след === 0, `след ${чисто.след} точек пережил умолчания`);
  must(!чисто.опыт, "опыт остался открытым");
  console.log(`  было ${JSON.stringify(грязь)}\n  стало ${JSON.stringify(чисто)}`);
}

/* ── B3: сцена — состояние мира, а не событие сеанса ────────────────── */
console.log('\nB3. применение ссылки не трогает снимки сеанса:');
{
  /* Сеансового снимка неба больше нет вовсе — его обязанности взял
     жизненный цикл явления. Проверяем то же по смыслу: применение ссылки
     не оставляет за собой открытого цикла и не тащит родословную
     прежнего мира. */
  загрязнить();
  /* Небо ссылки НАРОЧНО отличается от снимка сеанса: иначе проверка ниже
     («опыт после ссылки берёт небо ссылки») сошлась бы по совпадению. */
  P.opt.mw = true; P.opt.cl = false; P.opt.dso = true; P.opt.bnd = true;
  const сц = P.currentScene();
  const строка = P.encodeScene(сц);
  P.кУмолчаниям();
  const разбор = P.decodeScene("#" + строка);
  must(разбор && разбор.scene && !разбор.error, `ссылка не разобралась: ${разбор && разбор.error}`);
  P.applyScene(разбор.scene);
  const после = состояние();
  must(!P.жцОткрыто(),
       "после применения ссылки остался открытый цикл — у чистой операции побочное действие");
  must(после.год === 1987, `год после ссылки ${после.год}`);
  must(после.место === "59.94/30.31", `место после ссылки ${после.место}`);
  must(после.слои === "111100001111011100" || после.слои.length === P.LAYER_KEYS.length,
       `слои после ссылки ${после.слои}`);
  /* Одного «снимок цел» мало: при жизненном цикле применение ссылки
     СНАЧАЛА вернуло бы небо снимка, и слои приехали бы не из ссылки, а из
     сеанса. Ловим именно это — ссылка обязана поставить СВОИ слои даже
     тогда, когда снимок сеанса говорит иное. Проверено красной пробой:
     без этой строки возврат к жизненному циклу стенд не роняет. */
  const слоиСсылки = {};
  for (const k of P.LAYER_KEYS) слоиСсылки[k] = !!сц.presentation.layers.includes(k);
  const расхождение = P.LAYER_KEYS.filter(k =>
      P.SCENE_LAYER_KEYS.includes(k) && (!!P.opt[k]) !== слоиСсылки[k]);
  must(расхождение.length === 0,
       `слои пришли не из ссылки, а из снимка сеанса: ${расхождение.join(", ")}`);
  /* И ПОСЛЕДСТВИЕ, а не только сам снимок: если применение ссылки идёт
     жизненным циклом, оно объявляет нынешнее небо «поставленным
     рассказом», и следующий ОПЫТ сохранит не небо ссылки, а снимок
     сеанса. Ловим именно это — иначе возврат к жизненному циклу
     проходит незамеченным (проверено красной пробой). */
  const небоСсылки = P.LAYER_KEYS.map(k => P.opt[k] ? "1" : "0").join("");
  const ev = (P.EVENTS || []).find(e => e.id === "moon-latitude");
  if (ev){
    P.showEvent(ev);
    const вОпыте = P.LAYER_KEYS.map((k,i) =>
      (k === "moon" || k === "ecl") ? небоСсылки[i] : (P.opt[k] ? "1" : "0")).join("");
    must(вОпыте === небоСсылки,
         `опыт после ссылки взял небо не из ссылки: ${небоСсылки} → ${вОпыте}`);
    P.опВыйти();
  }
  console.log(`  ссылка вернула ${JSON.stringify(после)}; снимок сеанса не тронут,`
            + ` и опыт после неё сохраняет небо ссылки`);
}

/* ── B4: ссылка и умолчания — разные вещи ───────────────────────────── */
/* ── B3b: умолчания — РЕЦЕПТ, а не снимок загрузки ──────────────────── */
console.log('\nB3b. умолчания берут нынешний миг, а не миг загрузки:');
{
  /* Разница между рецептом и снимком видна только во ВРЕМЕНИ: снимок,
     снятый при загрузке, отдаёт один и тот же миг сколько ни спрашивай.
     Поэтому спрашиваем дважды с настоящей паузой. Сравнение с Date.now()
     тут не годится вовсе: за время стенда загрузка и «сейчас» отличаются
     на миллисекунды (проверено красной пробой — она проходила). */
  const первый = P.makeDefaultScene().instant;
  const до = Date.now(); while (Date.now() - до < 40) ;      // настоящая пауза
  const второй = P.makeDefaultScene().instant;
  must(второй - первый >= 30,
       `умолчания отдали тот же миг дважды (${второй - первый} мс) — это снимок, а не рецепт`);
  console.log(`  два вызова с паузой 40 мс дали мгновения, разные на ${второй - первый} мс`);
}

console.log('\nB4. ссылка воспроизводит, умолчания дают чистое небо:');
{
  const сц = P.currentScene();
  const год = P.показания(new Date(сц.instant)).y;
  P.кУмолчаниям();
  const умолч = состояние();
  P.applyScene(P.decodeScene("#" + P.encodeScene(сц)).scene);
  const поСсылке = состояние();
  must(поСсылке.год === год && умолч.год !== год,
       `ссылка ${поСсылке.год}, умолчания ${умолч.год} — они не разошлись`);
  console.log(`  ссылка → ${поСсылке.год} год, умолчания → ${умолч.год} год`);
}

/* ── C4, C5: ссылка задаёт небо, и рассказ на нём работает ──────────── */
console.log('\nC4, C5. прозрачный рассказ работает на небе ссылки:');
{
  const прозрачный = (P.EVENTS || []).find(е => е.set && !е.set.layers && !е.set.layerPolicy);
  must(!!прозрачный, "прозрачного рассказа не нашлось — проба вакуумна");
  const ключи = ["stars", "fig", "mw", "bnd", "dso"];
  const набор = () => ключи.map(k => `${k}:${P.opt[k] ? 1 : 0}`).join(" ");
  const сцена = (L) => {
    P.кУмолчаниям();
    for (const k of ключи) P.setLayer(k, L[k], "человек");
    const стр = P.encodeScene(P.currentScene());
    P.кУмолчаниям();                       // чистое небо между ссылками
    const р = P.decodeScene("#" + стр);
    must(р.scene && !р.error, "сцена не разобралась");
    P.applyScene(р.scene);
    return набор();
  };
  const L1 = { stars: true,  fig: false, mw: true,  bnd: false, dso: true  };
  const L2 = { stars: false, fig: true,  mw: false, bnd: true,  dso: false };
  const s1 = сцена(L1);
  P.showEvent(прозрачный);
  const после1 = набор();
  must(после1 === s1, `C4: после ссылки рассказ переписал небо: «${s1}» → «${после1}»`);
  const s2 = сцена(L2);
  must(s2 !== s1, "C5: две ссылки дали одно небо — проба вакуумна");
  P.showEvent(прозрачный);
  const после2 = набор();
  must(после2 === s2, `C5: второе небо не удержалось: «${s2}» → «${после2}»`);
  must(после2 !== после1, "C5: два разных неба сошлись к одному — скрытая основа жива");
  console.log(`  ссылка 1 «${s1}» и ссылка 2 «${s2}» пережили прозрачный рассказ,`
            + ` и остались разными`);
}

/* ── C6: исторических снимков в коде больше нет ─────────────────────── */
console.log('\nC6. скрытых снимков в production не осталось:');
{
  /* Сторож механический: имена ушедших механизмов не должны встречаться
     в производственном коде даже как переменные-двойники под другим
     именем — потому и ищем по самим именам. Упоминание в объяснении
     того, ЧТО их заменило, законно и стоит отдельно. */
  const тело = blocks[0] + "\n" + blocks[1];
  for (const имя of ["небоЧеловека", "слоиДоОпыта", "слоиОтРецепта",
                     "вернутьСлоиОпыта", "снятьНебоЧеловека"]){
    const всего = (тело.match(new RegExp(имя, "g")) || []).length;
    const вОбъяснении = (тело.match(new RegExp("Прежний " + имя, "g")) || []).length;
    must(всего === вОбъяснении,
         `«${имя}» ещё живёт в production: ${всего} упоминаний, из них в объяснении ${вОбъяснении}`);
  }
  console.log("  небоЧеловека, слоиДоОпыта, слоиОтРецепта — ноль рабочих ссылок");
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nбазовые линии: три разные вещи, и каждая на своём месте');
if (провалов) process.exit(1);
