/* ── Сцена: новые восстановимые поля ──────────────────────────────────
 *
 * Сцена отвечает на вопрос «что передать, чтобы другой человек увидел ТО
 * ЖЕ осмысленное небо», а не «что сейчас лежит во всех объектах». Отсюда
 * и добор полей: рефракция и предел величин меняют видимое небо;
 * аналемма и полоса суток — часть выбранного показа; промежуток оси —
 * вид времени, сородич увеличения.
 *
 * Ход времени, скорость, политика выборки, лаборатория и учебная Луна в
 * сцену НЕ входят: это исполнение и опыт, а не небо.
 *
 * Отступление восстановимого поля — ОСТАВИТЬ КАК ЕСТЬ, а не «взять
 * заводское»: поля нет — автор о нём не говорил, молчим; поле негодное —
 * оставляем и говорим.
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
src += `\nglobalThis.__p={звёздныйПрофильПереключить,setLayer,opt,документ:(id)=>document.getElementById(id),state,cam,opt,rebuildFrame,setInputViewport,currentScene,encodeScene,
        decodeScene,applyScene,setRefraction,setMagnitudeLimit,setNavSpan,аналеммаПереключить,
        MAG_MIN,MAG_MAX,trailEngine,createEarthObserver,EVENTS:window.EVENTS,showEvent};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };

P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });
const видимое = () => ({
  рефракция: !!P.state.display.refraction,
  предел: P.state.display.magnitudeLimit,
  промежуток: `${P.state.time.navSpan.value}${P.state.time.navSpan.unit}`,
  аналемма: !!(P.state.analemma && P.state.analemma.active),
  полоса: !!(P.state.daynight && P.state.daynight.active),
});

/* ── E1: автор задал пять вещей — получатель получил их же ──────────── */
console.log('E1. пять независимых смыслов переезжают ссылкой:');
{
  /* Автор */
  P.setRefraction(false); P.setMagnitudeLimit(6.5);
  P.setNavSpan({ value: 3, unit: "day" });
  P.аналеммаПереключить(true);
  P.state.daynight = { ...P.state.daynight, active: true };
  P.rebuildFrame();
  const авторское = видимое();
  const строка = P.encodeScene(P.currentScene());
  /* Получатель НАРОЧНО грязный и по каждому полю отличается от автора:
     иначе совпадение могло бы прийти из умолчаний, а не из ссылки. */
  P.setRefraction(true); P.setMagnitudeLimit(3);
  P.setNavSpan({ value: 1, unit: "hour" });
  P.аналеммаПереключить(false);
  P.state.daynight = { ...P.state.daynight, active: false };
  P.rebuildFrame();
  const до = видимое();
  for (const k of Object.keys(авторское))
    must(до[k] !== авторское[k], `проба вакуумна: ${k} у получателя уже как у автора`);
  const разбор = P.decodeScene("#" + строка);
  must(разбор.scene && !разбор.error, `ссылка не разобралась: ${разбор.error}`);
  must(разбор.warnings.length === 0, `на годной ссылке предупреждения: ${JSON.stringify(разбор.warnings)}`);
  P.applyScene(разбор.scene);
  const после = видимое();
  for (const k of Object.keys(авторское))
    must(после[k] === авторское[k], `${k}: у получателя ${после[k]}, у автора ${авторское[k]}`);
  console.log(`  ${JSON.stringify(до)} → ${JSON.stringify(после)}`);
}

/* ── E2: поля НЕТ — молчим и ничего не трогаем ──────────────────────── */
/* Мало «состояние стало авторским»: поле обязано пройти СВОЕЙ дверью.
   Поставленное мимо неё оставит прибор рассогласованным — кнопка
   рефракции и ползунок величин покажут не то, что на небе. Проверено
   красной пробой: подмена двери прямым присваиванием стенд не роняла. */
{
  const кн = P.документ("refrTop");
  const пол = P.документ("mag");
  /* У кнопки смысл обратный: нажата — значит «геометрия», рефракция
     выключена. Сверяем с этим, а не с наивным равенством. */
  const нажата = кн && кн.getAttribute("aria-pressed");
  must(нажата === null || нажата === String(!P.state.display.refraction),
       `кнопка рефракции показывает ${нажата}, а на небе ${P.state.display.refraction}`);
  must(!пол || пол.value === String(P.state.display.magnitudeLimit),
       `ползунок величин показывает «${пол && пол.value}», а предел`
     + ` ${P.state.display.magnitudeLimit}`);
  console.log(`  приборы согласованы: рефракция ${P.state.display.refraction},`
            + ` предел ${P.state.display.magnitudeLimit}`);
}

console.log('\nE2. старая ссылка без новых полей ничего не переставляет:');
{
  const строка = P.encodeScene(P.currentScene())
    .split(";").filter(ч => !/^[rmsi]=/.test(ч)).join(";");
  P.setRefraction(true); P.setMagnitudeLimit(4.5);
  P.setNavSpan({ value: 6, unit: "hour" });
  P.аналеммаПереключить(false);
  const до = видимое();
  const разбор = P.decodeScene("#" + строка);
  must(разбор.scene && !разбор.error, `старая ссылка не разобралась: ${разбор.error}`);
  must(разбор.warnings.length === 0,
       `на отсутствие полей выдано предупреждение: ${JSON.stringify(разбор.warnings)}`);
  P.applyScene(разбор.scene);
  const после = видимое();
  for (const k of ["рефракция","предел","промежуток","аналемма","полоса"])
    must(после[k] === до[k], `${k} тронуто, хотя автор о нём не говорил: ${до[k]} → ${после[k]}`);
  console.log(`  всё осталось своим: ${JSON.stringify(после)}`);
}

/* ── E3: поле ЕСТЬ, но негодное — оставляем и ГОВОРИМ ───────────────── */
console.log('\nE3. испорченное поле не рушит ссылку, но о нём говорят:');
{
  const хорошая = P.encodeScene(P.currentScene());
  const порченая = хорошая.replace(/r=[01]/, "r=да").replace(/m=[\d.]+/, "m=999999")
                          .replace(/i=[01][01]/, "i=xy");
  P.setRefraction(true); P.setMagnitudeLimit(5); P.аналеммаПереключить(false);
  const до = видимое();
  const разбор = P.decodeScene("#" + порченая);
  must(разбор.scene && !разбор.error, `порченая ссылка отвергнута целиком: ${разбор.error}`);
  const поля = разбор.warnings.map(w => w.field).sort().join(",");
  must(поля === "i,m,r", `предупреждения о полях «${поля}», а ждали «i,m,r»`);
  P.applyScene(разбор.scene);
  const после = видимое();
  for (const k of ["рефракция","предел","аналемма"])
    must(после[k] === до[k], `${k} подменено вместо «оставить как есть»: ${до[k]} → ${после[k]}`);
  console.log(`  три предупреждения (${поля}), небо осталось своим`);
}

/* ── E4: чего в ссылке быть не должно ───────────────────────────────── */
console.log('\nE4. в ссылку не попадает исполнение и опыт:');
{
  P.trailEngine.append([{ id:"m@1", entityId:"moon", parameter:{kind:"time",value:1},
                          instantMs:1, sky:{x:0.1,y:0.2,z:0.3} }]);
  P.state.playback.running = true; P.state.playback.sampleStepSec = 700;
  /* Берём рассказ, у которого явление ДЕЙСТВИТЕЛЬНО есть: у опыта
     «Месяц и широта» имени явления нет вовсе, и «f в ссылке» на нём
     проверялось бы вхолостую. */
  const сЯвлением = (P.EVENTS || []).find(e => e.set && e.set.phenomenon);
  if (сЯвлением) P.showEvent(сЯвлением);
  const сц = P.currentScene(), строка = P.encodeScene(сц);
  const текст = JSON.stringify(сц) + "|" + строка;
  for (const запрет of ["running", "playRate", "sampleStep", "latlab", "lab",
                        "elongation", "sky\":{", "снимок"])
    must(!текст.includes(запрет), `в сцену попало «${запрет}»`);
  must(!сЯвлением || строка.includes(`f=${сЯвлением.set.phenomenon}`),
       `явление «${сЯвлением && сЯвлением.set.phenomenon}» в ссылку не попало: ${строка}`);
  /* Ход времени у получателя не запускается. */
  const разбор = P.decodeScene("#" + строка);
  P.state.playback.running = false;
  P.applyScene(разбор.scene);
  must(P.state.playback.running === false, "ссылка запустила часы у получателя");
  must(P.state.playback.sampleStepSec === 0, "ссылка привезла политику выборки");
  console.log(`  ни хода, ни выборки, ни лаборатории, ни точек следа; явление есть`);
}

/* ── E5: f — это «открыть явление с начала» ─────────────────────────── */
console.log('\nE5. явление в ссылке открывается с начала, а не с места автора:');
{
  const ev = (P.EVENTS || []).find(e => e.id === "moon-latitude");
  if (!ev) console.log("  рецепта нет — проверять нечего");
  else {
    P.showEvent(ev);
    P.state.latlab.latitudeDeg = -42;                // автор увёл опыт далеко
    const строка = P.encodeScene(P.currentScene());
    /* Ссылка несёт ИМЯ явления, а не состояние опыта. Здесь проверяется
       именно это: сколько бы автор ни водил ползунок, в ссылке его
       широты нет, и получателю она не поедет. Продолжить чужой опыт с
       того же места — другой продукт («поделиться опытом»), и обещать
       его этой ссылкой нельзя. */
    must(!строка.includes("-42"), `широта лаборатории автора уехала в ссылку: ${строка}`);
    must(!/latlab|lab=|elong/.test(строка), "в ссылку попало состояние лаборатории");
    console.log(`  автор увёл опыт на −42°; в ссылке этого нет:`
              + ` ${строка.split(";").filter(ч=>/^[fpi]=/.test(ч)).join(";") || "(полей опыта нет)"}`);
  }
}

/* ── E6: способ показа звёзд переносится ссылкой ────────────────────── */
console.log('\nE6. «как глазом» и «учебный вид» переносятся ссылкой:');
{
  for (const пр of ["learning", "eye"]){
    P.звёздныйПрофильПереключить(пр);
    const стр = P.encodeScene(P.currentScene());
    must(стр.includes(`sp=${пр}`), `в ссылке нет способа показа: ${стр}`);
    /* Получатель НАРОЧНО в другом виде: иначе совпадение пришло бы из
       его собственного состояния, а не из ссылки. */
    P.звёздныйПрофильПереключить(пр === "eye" ? "learning" : "eye");
    const р = P.decodeScene("#" + стр);
    must(р.scene && !р.error, "сцена не разобралась");
    P.applyScene(р.scene);
    must(P.state.display.starProfile === пр,
         `после ссылки «${пр}» у получателя «${P.state.display.starProfile}»`);
    must(р.warnings.length === 0, `на годной ссылке предупреждения: ${JSON.stringify(р.warnings)}`);
  }
  /* СТАРАЯ ССЫЛКА — из эпохи до профилей, а тогда карта выглядела ровно
     как нынешний «учебный вид». Поэтому молчание ссылки означает не
     «оставить как есть у получателя», а «показать то, что видел её
     автор». Получатель нарочно сидит в «как глазом». */
  P.звёздныйПрофильПереключить("eye");
  const без = P.encodeScene(P.currentScene()).replace(/;sp=[a-z]+/, "");
  P.звёздныйПрофильПереключить("eye");
  const р2 = P.decodeScene("#" + без);
  P.applyScene(р2.scene);
  must(P.state.display.starProfile === "learning",
       `старая ссылка дала «${P.state.display.starProfile}», а её автор видел учебный вид`);
  must(р2.warnings.length === 0, "на отсутствие поля выдано предупреждение");
  /* Негодное значение — оставить как есть и СКАЗАТЬ. */
  const плох = P.decodeScene("#" + P.encodeScene(P.currentScene()).replace(/sp=[a-z]+/, "sp=мусор"));
  must(плох.scene && !плох.error, "негодный способ показа уничтожил всю ссылку");
  must(плох.warnings.some(w => w.field === "sp"), "о негодном способе показа не сказано");
  console.log(`  оба вида переносятся; ссылка без поля молчит, негодное поле — предупреждение`);
}

/* ── C6, C7: названия созвездий в ссылке и старые ссылки ────────────── */
console.log('\nC6, C7. фигуры и названия созвездий: ссылка и миграция:');
{
  const пара = () => `${P.opt.fig?1:0}/${P.opt.figNam?1:0}`;
  const поставить = (f, n) => { P.setLayer("fig", f, "человек");
                                P.setLayer("figNam", n, "человек"); };
  /* C6: воля автора переносится дословно, и получатель нарочно начинает
     с обратного — иначе совпадение пришло бы из его состояния. */
  for (const [f, n] of [[true, false], [false, true]]){
    поставить(f, n);
    const стр = P.encodeScene(P.currentScene());
    must(/(^|;)cn=[01]/.test(стр), `в ссылке нет поля названий созвездий: ${стр}`);
    поставить(!f, !n);
    const р = P.decodeScene("#" + стр);
    must(р.scene && !р.error, "сцена не разобралась");
    P.applyScene(р.scene);
    must(P.opt.fig === f && P.opt.figNam === n,
         `ссылка ${f?1:0}/${n?1:0} дала ${пара()}`);
    must(р.warnings.length === 0, `предупреждения на годной ссылке: ${JSON.stringify(р.warnings)}`);
  }
  /* C7: старая ссылка про названия созвездий не знала — их видимость
     СЧИТАЛАСЬ как fig && nam, и миграция восстанавливает наблюдавшееся
     небо, а не наши догадки. Проверяем все четыре старых сочетания. */
  for (const [f, nm, ждём] of [[true,true,true], [true,false,false],
                               [false,true,false], [false,false,false]]){
    поставить(f, true);
    P.setLayer("nam", nm, "человек");
    const старая = P.encodeScene(P.currentScene()).replace(/;cn=[01]/, "");
    поставить(!f, !ждём);                       // получатель нарочно иной
    P.setLayer("nam", !nm, "человек");
    const р = P.decodeScene("#" + старая);
    P.applyScene(р.scene);
    must(P.opt.figNam === ждём,
         `старая ссылка fig=${f?1:0} nam=${nm?1:0}: названия ${P.opt.figNam?1:0}, ждали ${ждём?1:0}`);
    must(р.warnings.length === 0, "старая ссылка выдала предупреждение");
  }
  /* И явное «выключено» не должно приниматься за молчание старой ссылки. */
  поставить(true, false);
  const явное = P.encodeScene(P.currentScene());
  must(явное.includes("cn=0"), `явное «выключено» не записалось: ${явное}`);
  P.setLayer("nam", true, "человек"); поставить(true, true);
  P.applyScene(P.decodeScene("#" + явное).scene);
  must(P.opt.figNam === false,
       "явное «названий нет» истолковано как молчание старой ссылки");
  console.log(`  воля автора переносится, четыре старых сочетания мигрируют,`
            + ` явный ноль не путается с молчанием`);
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nсцена: новые поля переезжают, а исполнение и опыт — нет');
if (провалов) process.exit(1);
