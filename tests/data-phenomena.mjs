import fs from 'fs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
  get font(){return this._font} set font(v){this._font=v}
  measureText(t){ return {width:String(t).length*7}; }
  createRadialGradient(){ return {addColorStop(){}}; }
}
FakeCtx.prototype.strokeText=function(){};
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse","rect",
                 "fill","stroke","fillRect","fillText","clip","translate","rotate","drawImage",
                 "clearRect","setLineDash","setTransform","scale"])
  FakeCtx.prototype[m]=function(){};
const main=new FakeCtx(); const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1000,clientHeight:700,
 width:0,height:0,disabled:false,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},
 setAttribute(){},removeAttribute(){},getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
 closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={}; const cvs=mkEl('sky'); cvs.getContext=()=>main;
global.document={getElementById:id=> id==='sky'?cvs:(els[id]||=mkEl(id)),
  createElement:()=>mkEl('x'),body:mkEl('b'),addEventListener(){},querySelectorAll:()=>[],
  documentElement:{clientWidth:1000,clientHeight:700}};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={state,cam,createEarthObserver,ОПИСАНИЯ,ОПИСАНИЯ_СПИСОК,ОПИСАНИЯ_ОТВЕРГНУТЫЕ,
        путиОписания,путиУзла,проверитьУзел,загрузитьОписания,setPhenomenon,путиЯвления,
        setTarget:e=>{target=e;},PHENOMENA:window.PHENOMENA,EVENTS:window.EVENTS};`;
new Function(src)();
const P=globalThis.__p;
let fails=0;
const must=(c,m)=>{ if(!c){ fails++; console.log('  ПРОВАЛ '+m); } };
const место = (шир, дол) => P.createEarthObserver({ latitudeDeg: шир, longitudeEastDeg: дол });
const М = место(55.75, 37.6);
const Д = new Date(Date.UTC(2026,5,21,12));

/* ── DATA-0: явления приходят описанием, а не кодом ───────────────────
   Проверяется не «есть ли файл», а что описание ИСПОЛНЯЕТСЯ: каждое из
   тринадцати доходит до смысловой траектории, негодное описание
   отвергается с причиной, а ошибка в описании гасит явление, а не кадр. */

/* 1. Все описания из файла разбираются и материализуются */
{
  const всего = (P.PHENOMENA.phenomena || []).length;
  must(всего >= 13, `в файле описаний ${всего}, ждали не меньше 13`);
  must(P.ОПИСАНИЯ_ОТВЕРГНУТЫЕ.length === 0,
       `отвергнуты описания: ${JSON.stringify(P.ОПИСАНИЯ_ОТВЕРГНУТЫЕ)}`);
  /* звезду выбирает человек: для star.one-night наводимся на Вегу */
  P.setTarget({ name: "Вега", ra: 18.615, dec: 38.784 });
  const итог = [];
  for (const оп of P.ОПИСАНИЯ_СПИСОК){
    let пути = null;
    try { пути = P.путиОписания(оп.id, { observer: М, instant: Д }); }
    catch (e){ must(false, `${оп.id}: ${e.message}`); continue; }
    must(Array.isArray(пути) && пути.length > 0, `${оп.id}: путей нет`);
    for (const п of пути){
      must(п.trace && Array.isArray(п.trace.samples) && Array.isArray(п.trace.segments),
           `${оп.id}: в канале не траектория`);
      must(п.trace.samples.length > 1, `${оп.id}: выборка из ${п.trace.samples.length} точек`);
      must(typeof п.styleRole === "string" && п.styleRole[0] !== "$",
           `${оп.id}: роль показа не разрешилась («${п.styleRole}»)`);
      /* В канале едет только форма показа: траектория, роль стиля и —
         если описание так сказало — чем рисовать (линией или точками).
         Ничего больше: канал не место для полуфабрикатов. */
      for (const ключ of Object.keys(п))
        must(["trace", "styleRole", "kind"].includes(ключ),
             `${оп.id}: в канале едет лишнее — «${ключ}»`);
      if (п.kind !== undefined)
        must(п.kind === "points" || п.kind === "line",
             `${оп.id}: неизвестный вид показа «${п.kind}»`);
    }
    итог.push(`${оп.id}:${пути.length}`);
  }
  console.log(`  тринадцать описаний исполнены — ${итог.join(", ")}`);
}

/* 2. Разные формы описаний дают разную геометрию, и это не совпадение */
{
  const п = (id) => P.путиОписания(id, { observer: М, instant: Д });
  must(п("sun.day").length === 1 && п("sun.seasons").length === 4
       && п("sun.year-fan").length === 12 && п("sun.latitude-ladder").length === 5,
       "перебор не даёт столько путей, сколько значений внешнего параметра");
  must(п("sun-moon.same-day").length === 2, "группа не дала двух путей");
  const роли = п("sun-moon.same-day").map(x => x.styleRole);
  must(роли[0] !== роли[1], "оба пути группы одной роли — второе тело не отличить");
  /* locus по ряду сроков: закат ищется решателем, снимок сдвинут на полчаса */
  const венера = п("venus.after-sunset")[0].trace;
  const шаги = венера.samples.slice(1).map((s,i) => s.parameter - венера.samples[i].parameter);
  must(шаги.every(ш => ш > 2.5*86400000 && ш < 3.5*86400000),
       "ряд закатов идёт не через трое суток");
  /* Луна в 21:00 — без решателя событий, ровно по местным суткам */
  const луна = п("moon.month-at-21")[0].trace;
  const сдвиг = (37.6/360)*86400000;
  const часы = new Set(луна.samples.map(s => (s.parameter + сдвиг) % 86400000));
  must(часы.size === 1 && [...часы][0] === 21*3600000, "снимки Луны не в местные 21:00");
  console.log(`  формы описаний: 1/4/12/5 путей, группа 2, закаты через 3 суток, Луна в 21:00`);
}

/* 3. Звезду выбирает человек, а не описание */
{
  const в = P.путиОписания("star.one-night", { observer: М, instant: Д })[0].trace;
  P.setTarget({ name: "Альтаир", ra: 19.846, dec: 8.868 });
  const а = P.путиОписания("star.one-night", { observer: М, instant: Д })[0].trace;
  must(JSON.stringify(в.samples[0]) !== JSON.stringify(а.samples[0]),
       "смена выбранной звезды не изменила явление — звезда зашита в описании или в ключе");
  P.setTarget(null);
  let погасло = false;
  try { P.путиОписания("star.one-night", { observer: М, instant: Д }); }
  catch (e){ погасло = /звезд/i.test(e.message); }
  must(погасло, "без выбранной звезды явление не сказало внятной причины");
  P.setTarget({ name: "Вега", ra: 18.615, dec: 38.784 });
  console.log(`  выбранная звезда: смена ведёт к другой траектории, без выбора — внятный отказ`);
}

/* 4. Негодное описание отвергается с причиной, а не рушит карту */
{
  const проба = (g) => P.проверитьУзел(g, "geometry");
  must(проба({ op: "нетакого" }), "неизвестный оператор принят");
  must(проба({ op: "trace", target: { kind: "квазар" },
               domain: { kind: "local-day" } }), "неизвестная цель принята");
  must(проба({ op: "trace", target: { kind: "body", name: "sun" },
               domain: { kind: "местное-лето" } }), "неизвестная область принята");
  must(проба({ op: "group", items: [] }), "пустая группа принята");
  must(!проба({ op: "trace", target: { kind: "body", name: "sun" },
                domain: { kind: "local-day" } }), "годное описание отвергнуто");
  /* причина читаемая: в ней есть имя того, что не описано */
  const б = проба({ op: "trace", target: { kind: "квазар" }, domain: { kind: "local-day" } });
  must(/квазар/.test(б), `причина отказа невнятна: «${б}»`);
  /* и загрузчик такое описание в реестр не пускает */
  const было = P.ОПИСАНИЯ_СПИСОК.length;
  const отказы = P.загрузитьОписания({ phenomena: [
    { id: "плохое", geometry: { op: "нетакого" } },
    ...P.PHENOMENA.phenomena ] });
  must(отказы.length === 1 && отказы[0].id === "плохое", `отвергнуто не то: ${JSON.stringify(отказы)}`);
  must(!P.ОПИСАНИЯ.has("плохое"), "негодное описание попало в реестр");
  must(P.ОПИСАНИЯ_СПИСОК.length === было, "годные описания потерялись при отказе");
  console.log(`  отказы: неизвестные оператор, цель, область и пустая группа названы по имени`);
}

/* 5. Ошибка описания гасит явление, а не кадр */
{
  P.setTarget(null);
  P.setPhenomenon("star.one-night");
  const пути = P.путиЯвления(М, Д);
  must(Array.isArray(пути) && пути.length === 0, "ошибка описания не погасила канал");
  must(P.путиЯвления(М, Д).length === 0, "после ошибки канал остался включённым");
  P.setTarget({ name: "Вега", ra: 18.615, dec: 38.784 });
  P.setPhenomenon("sun.day");
  must(P.путиЯвления(М, Д).length === 1, "после ошибки следующее явление не показывается");
  P.setPhenomenon(null);
  console.log(`  ошибка описания: канал гаснет, кадр живёт, следующее явление работает`);
}

/* 6. Два исполнения одного кирпича не делят изменяемых буферов */
{
  const a = P.путиУзла(P.ОПИСАНИЯ.get("sun.day").geometry, { observer: М, instant: Д },
                       { context: { observer: М, instant: Д } }, "проба-a");
  const снимок = JSON.stringify(a[0].trace.samples[0]);
  const b = P.путиУзла(P.ОПИСАНИЯ.get("sun.day").geometry,
                       { observer: место(-33.9, 151.2), instant: Д },
                       { context: { observer: место(-33.9, 151.2), instant: Д } }, "проба-b");
  must(a[0].trace !== b[0].trace, "два исполнения вернули один объект");
  must(JSON.stringify(a[0].trace.samples[0]) === снимок,
       "второе исполнение переписало выборки первого — общий изменяемый буфер");
  b[0].trace.samples[0].status = "invalid";
  must(a[0].trace.samples[0].status !== "invalid", "правка одной траектории задела другую");
  console.log(`  два исполнения кирпича независимы`);
}

/* 7. Сторож: в толкователе нет ветки по имени явления.
   Читаем ИСХОДНИК, а не сборку: границы толкователя размечены
   комментариями, а в поставку комментарии не едут (BUILD-CLEAN-0). */
{
  const тело = fs.readFileSync(new URL('../app/phenomena.js', import.meta.url), 'utf8');
  const н = тело.indexOf("Толкователь описаний явлений");
  const к = тело.length;
  must(н > 0 && к > н, "толкователь не найден в исходнике");
  const кусок = тело.slice(н, к);
  must(кусок.split("\n").length > 200, "срез толкователя подозрительно короток");
  for (const имя of (P.PHENOMENA.phenomena || []).map(о => о.id))
    must(!кусок.includes(`"${имя}"`) && !кусок.includes(`'${имя}'`),
         `толкователь знает явление «${имя}» по имени`);
  must(!/оп\.id\s*===|узел\.id\s*===|definition\.id\s*===/.test(кусок),
       "в толкователе есть ветка по имени описания");
  console.log(`  толкователь: ${кусок.split("\n").length} строк, ни одного имени явления`);
}

/* 8. Четырнадцатое явление: добавлено ТОЛЬКО правкой data/phenomena.json.
   Ни строки js, ни строки html — и оно доходит до смысловой траектории
   тем же путём, что и первые тринадцать. */
{
  const оп = P.ОПИСАНИЯ.get("moon.rise-points-month");
  must(оп, "четырнадцатое явление не разобралось");
  const т = P.путиОписания("moon.rise-points-month", { observer: М, instant: Д })[0].trace;
  must(т.samples.length >= 27 && т.samples.length <= 31,
       `восходов Луны за месяц ${т.samples.length}, ждали около тридцати`);
  const высоты = т.samples.map(s => s.position.altitude);
  must(Math.max(...высоты.map(Math.abs)) < 0.02,
       `точки восхода не на горизонте: до ${Math.max(...высоты.map(Math.abs)).toFixed(3)}°`);
  const аз = т.samples.map(s => s.position.azimuth);
  const размах = Math.max(...аз) - Math.min(...аз);
  must(размах > 40, `точки восхода Луны разбежались всего на ${размах.toFixed(0)}° за месяц`);
  must(т.segments.length >= 1 && т.samples.every(s => s.status === "visible"),
       "видимость always не сработала: часть точек скрыта");
  console.log(`  четырнадцатое (только json): ${т.samples.length} восходов Луны, `
            + `размах азимута ${размах.toFixed(0)}°`);
}

/* 9. ПОРОГ ВОСХОДА СОЛНЦА ЖИВЁТ ИМЕНЕМ, а не числом в семи местах.
      «sunrise» — это стандартные −0°50′ для истинной высоты ЦЕНТРА
      диска: 16′ радиуса плюс 34′ средней рефракции. Хозяин у числа один,
      в астрономии; в данных стоит имя.

      Проверяется обе стороны правила: у Солнца порог обязан быть именем,
      а у прочих тел — своим числом. Восход Луны, планеты или звезды не
      обязан наследовать солнечное определение: у них другой радиус и
      другой смысл «появился». */
{
  const солнечные = [], чужие = [];
  const обход = (у, ид) => {
    if (Array.isArray(у)) return у.forEach(x => обход(x, ид));
    if (!у || typeof у !== "object") return;
    const в = у.visibility, ц = у.target;
    if (в && в.kind === "altitude" && ц)
      (ц.kind === "body" && ц.name === "sun" ? солнечные : чужие).push({ ид, minDeg: в.minDeg });
    for (const к of Object.keys(у)) обход(у[к], ид);
  };
  for (const ф of (P.PHENOMENA.phenomena || [])) обход(ф, ф.id);
  must(солнечные.length >= 5, `солнечных порогов всего ${солнечные.length} — проверять нечего`);
  const числом = солнечные.filter(о => о.minDeg !== "sunrise");
  must(числом.length === 0,
       "у Солнца порог задан числом мимо имени: "
     + числом.map(о => `${о.ид} (${о.minDeg})`).join(", "));
  const именем = чужие.filter(о => typeof о.minDeg === "string");
  must(именем.length === 0,
       "чужому телу дали солнечное определение восхода: "
     + именем.map(о => `${о.ид} (${о.minDeg})`).join(", "));
  console.log(`  порог восхода: ${солнечные.length} солнечных узлов именем, `
            + `${чужие.length} чужих — своим числом`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nописания явлений: исполняются');
if (fails) process.exit(1);
