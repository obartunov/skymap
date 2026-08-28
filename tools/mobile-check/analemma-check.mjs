/* Аналемма в настоящем браузере: расположение по настоящим rect и
   владение жестом по настоящему потоку событий указателя. Стенд на
   поддельном DOM о расположении не судит нарочно (нулевые
   прямоугольники), поэтому всё «где» и «кто владеет пальцем» — здесь.

   Часть гейта: числа печатаются, провалы роняют возврат. */
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";
const ЗДЕСЬ = dirname(fileURLToPath(import.meta.url));
const КОРЕНЬ = resolve(ЗДЕСЬ, "..", "..");
const СНИМКИ = resolve(КОРЕНЬ, "artifacts", "analemma");
async function бп(){ if (process.env.CHROME) return {путь:process.env.CHROME,args:[]};
  for (const и of ["chromium","chromium-browser","google-chrome"]) { try { const п=execFileSync("which",[и],{encoding:"utf8"}).trim(); if(п) return {путь:п,args:[]}; } catch {} }
  const { default:s } = await import("@sparticuz/chromium"); return { путь: await s.executablePath(), args: s.args }; }
function срв(корень){ const s=createServer(async(req,res)=>{ const п=resolve(корень,decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/,"")||"skymap.html");
    try{ const т=await readFile(п); res.writeHead(200,{"content-type":extname(п)===".html"?"text/html; charset=utf-8":"application/octet-stream"}); res.end(т);}catch{res.writeHead(404);res.end();}});
  return new Promise(ok=>s.listen(0,"127.0.0.1",()=>ok({url:`http://127.0.0.1:${s.address().port}/skymap.html`,закрыть:()=>new Promise(r=>s.close(r))}))); }

let провалов = 0;
const проверка = (имя, годно, чем="") => {
  console.log(`  ${имя.padEnd(46,".")} ${годно?"ok  ":"FAIL"} ${чем}`);
  if (!годно) провалов++;
};
const пересек = (a,b)=>(!a||!b)?0:Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))
                                 *Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));

const бр=await бп(), сер=await срв(resolve(КОРЕНЬ,"dist"));
await mkdir(СНИМКИ,{recursive:true});
const б=await puppeteer.launch({executablePath:бр.путь,headless:"new",
                                args:[...бр.args,"--no-sandbox"],protocolTimeout:120000});

/* Состояние карты одним куском: даты, камера, прямоугольники, кривая. */
const СОСТ = (стр) => стр.evaluate(() => {
  const r = id => { const э=document.getElementById(id); if(!э) return null;
    const с=getComputedStyle(э);
    if (э.hidden || с.display==="none" || с.visibility==="hidden") return null;
    const b=э.getBoundingClientRect();
    return {x:+b.x.toFixed(1),y:+b.y.toFixed(1),w:+b.width.toFixed(1),h:+b.height.toFixed(1)};};
  const п = показания(cam.date), дпр = devicePixelRatio, f = presented.frame.flat;
  const вр = state.analemma.врезка;
  return {
    дата: `${п.y}-${String(п.mo+1).padStart(2,"0")}-${String(п.dd).padStart(2,"0")}`,
    часы: `${String(п.h).padStart(2,"0")}:${String(п.mi).padStart(2,"0")}`,
    вкл: !!state.analemma.active, видна: аналеммаВидна(),
    камера: { az:+cam.azimuthNorthDeg.toFixed(2), alt:+cam.altitudeDeg.toFixed(2),
              zoom:+cam.zoom.toFixed(4), вид: state.camera.mode },
    кнопка: r("menu"), панель: r("panel"), док: r("timedock"),
    небо: { x:0, y:f.topInset/дпр, w:innerWidth, h:(f.h-f.topInset-f.botInset)/дпр },
    /* Врезка и кривая живут в пикселях холста; приёмка меряет ЭКРАН,
       поэтому переводим здесь и один раз. */
    врезка: вр ? {x:вр.rect.x/дпр, y:вр.rect.y/дпр,
                  w:вр.rect.width/дпр, h:вр.rect.height/дпр} : null,
    точки: вр ? вр.точки.map(т=>({x:+(т.x/дпр).toFixed(1), y:+(т.y/дпр).toFixed(1),
                                  parameter:т.parameter,знак:т.знак||null})) : [] };
});
const включить = async (стр) => { await стр.evaluate(()=>{ const п=document.getElementById("panel");
    if (п.hidden || getComputedStyle(п).display==="none") document.getElementById("menu").click(); });
  await new Promise(r=>setTimeout(r,250));
  await стр.evaluate(()=>document.getElementById("tAnalemma").click());
  await new Promise(r=>setTimeout(r,250)); };
const менюЗакрыть = async (стр) => { await стр.evaluate(()=>{ const п=document.getElementById("panel");
    if (!п.hidden && getComputedStyle(п).display!=="none") document.getElementById("menu").click(); });
  await new Promise(r=>setTimeout(r,350)); };
const менюОткрыть = async (стр) => { await стр.evaluate(()=>{ const п=document.getElementById("panel");
    if (п.hidden || getComputedStyle(п).display==="none") document.getElementById("menu").click(); });
  await new Promise(r=>setTimeout(r,350)); };
/* НАСТОЯЩИЙ поток событий: нажать, провести, отпустить. */
const жест = async (стр, путь) => {
  await стр.mouse.move(путь[0].x, путь[0].y);
  await стр.mouse.down();
  for (const т of путь.slice(1)){ await стр.mouse.move(т.x, т.y); await new Promise(r=>setTimeout(r,16)); }
  await стр.mouse.up();
  await new Promise(r=>setTimeout(r,250));
};
const тап = (стр, т) => жест(стр, [т, т]);
const дней = (a,b) => Math.abs(a-b)/86400e3;

for (const [имяКадра, w, h] of [["десктоп 1280×720",1280,720], ["телефон 412×850",412,850]]){
  const стр = await б.newPage(); const ош=[];
  стр.on("pageerror", e=>ош.push(e.message.split("\n")[0]));
  await стр.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<600,hasTouch:w<600});
  await стр.goto(сер.url,{waitUntil:"load"});
  await new Promise(r=>setTimeout(r,1100));
  console.log("\n" + имяКадра);

  /* ── A1 в браузере: включение из меню ─────────────────────────────── */
  const доВключения = await СОСТ(стр);
  await включить(стр);
  await менюЗакрыть(стр);
  await new Promise(r=>setTimeout(r,400));
  const вкл = await СОСТ(стр);
  if (!вкл.врезка) console.log("   диагностика:", JSON.stringify(await стр.evaluate(()=>({
    вкл: state.analemma.active, видна: аналеммаВидна(),
    панельHidden: document.getElementById("panel").hidden,
    ключ: state.analemma.ключВыборок, врезка: !!state.analemma.врезка }))));
  проверка("A1 включается из «Показать»", вкл.вкл && вкл.видна && вкл.точки.length === 365,
           `точек ${вкл.точки.length}`);
  проверка("A1 включение не тронуло дату",
           вкл.дата === доВключения.дата && вкл.часы === доВключения.часы,
           `${вкл.дата} ${вкл.часы}`);
  await стр.screenshot({path:resolve(СНИМКИ,`${w}-1-включена.png`)});

  /* ── A12: расположение по НАСТОЯЩИМ прямоугольникам ───────────────── */
  const вн = (a,b)=>a.x>=b.x-0.5 && a.y>=b.y-0.5 && a.x+a.w<=b.x+b.w+0.5 && a.y+a.h<=b.y+b.h+0.5;
  проверка("A12 врезка внутри логического неба", вн(вкл.врезка, вкл.небо),
           `врезка ${JSON.stringify(вкл.врезка)} небо ${JSON.stringify(вкл.небо)}`);
  проверка("A12 не наезжает на кнопку меню", пересек(вкл.врезка, вкл.кнопка) === 0,
           `${пересек(вкл.врезка, вкл.кнопка).toFixed(0)} px²`);
  проверка("A12 не наезжает на ось времени", пересек(вкл.врезка, вкл.док) === 0,
           `${пересек(вкл.врезка, вкл.док).toFixed(0)} px²`);

  /* ── A2/A3/A4 сквозным потоком событий ────────────────────────────── */
  /* Кривая перечитывается ПЕРЕД каждым жестом, а не берётся один раз:
     врезка теперь следует за кадром (сторона азимута — от него), и после
     поворота неба прежние экранные места устаревают. Тыкать по старым
     координатам — значит проверять не карту, а свою память. */
  const свежаяКривая = async () => (await СОСТ(стр)).точки;
  const кривая = вкл.точки;
  const цель = (await свежаяКривая())[Math.floor(кривая.length*0.15)];
  const доТапа = await СОСТ(стр);
  await тап(стр, цель);
  const послеТапа = await СОСТ(стр);
  const ждали = await стр.evaluate((t)=>{ const п=показания(new Date(t));
    return `${п.y}-${String(п.mo+1).padStart(2,"0")}-${String(п.dd).padStart(2,"0")}`; }, цель.parameter);
  проверка("A2 нажатие на кривую ставит её день", послеТапа.дата === ждали,
           `${доТапа.дата} → ${послеТапа.дата} (ждали ${ждали})`);
  проверка("A3 час карты не тронут", послеТапа.часы === доТапа.часы, послеТапа.часы);
  проверка("A4 камера не тронута",
           JSON.stringify(послеТапа.камера) === JSON.stringify(доТапа.камера),
           JSON.stringify(послеТапа.камера));

  /* ── A13: жест принадлежит навигатору, а не небу ──────────────────── */
  /* Взгляд поднят нарочно: при высоте 0° в куполе протяжка вверх упирается
     в зажим, небо не двигается — и проверка «жест не утёк» проходила бы
     даже при утёкшем жесте (замерено красной пробой). */
  await стр.evaluate(()=>{ cam.altitudeDeg = 30; renderNow(); });
  await new Promise(r=>setTimeout(r,200));
  const с0 = await СОСТ(стр);
  const к13 = await свежаяКривая();
  const п0 = к13[Math.floor(к13.length*0.30)];
  const п1 = к13[Math.floor(к13.length*0.36)];
  await жест(стр, [п0, {x:(п0.x+п1.x)/2, y:(п0.y+п1.y)/2}, п1]);
  const с1 = await СОСТ(стр);
  проверка("A13 ведение по кривой меняет дату", с1.дата !== с0.дата, `${с0.дата} → ${с1.дата}`);
  проверка("A13 небо при этом не поворачивается",
           JSON.stringify(с1.камера) === JSON.stringify(с0.камера), JSON.stringify(с1.камера));
  /* и обратное: рядом с врезкой, но мимо кривой, жест достаётся небу */
  const мимо = { x: вкл.врезка.x + вкл.врезка.w + 60, y: вкл.врезка.y + вкл.врезка.h/2 };
  const с2 = await СОСТ(стр);
  await жест(стр, [мимо, {x:мимо.x+70, y:мимо.y+30}]);
  const с3 = await СОСТ(стр);
  проверка("A13 мимо кривой небо поворачивается как прежде",
           JSON.stringify(с3.камера) !== JSON.stringify(с2.камера) && с3.дата === с2.дата,
           `${с2.камера.az}° → ${с3.камера.az}°`);

  /* ── A12b: при открытом меню жеста нет (тот же экранный пиксель) ──── */
  await менюОткрыть(стр);
  const доПризрака = await СОСТ(стр);
  проверка("A12 при открытом меню навигатор не показан", !доПризрака.видна,
           `панель ${JSON.stringify(доПризрака.панель)}`);
  await жест(стр, [п0, {x:п0.x+40, y:п0.y+20}]);
  const послеПризрака = await СОСТ(стр);
  проверка("A12 призрак не владеет жестом", послеПризрака.дата === доПризрака.дата,
           `${доПризрака.дата} → ${послеПризрака.дата}`);
  await менюЗакрыть(стр);
  const вернулась = await СОСТ(стр);
  проверка("A12 после закрытия меню место то же",
           JSON.stringify(вернулась.врезка) === JSON.stringify(вкл.врезка)
           && вернулась.дата === послеПризрака.дата, JSON.stringify(вернулась.врезка));

  /* ── Перекрестье: тап и ведение — РАЗНЫЕ договоры ─────────────────── */
  const кк = await свежаяКривая();
  let пара=null, лучшее=1e9;
  for (let i=0;i<кк.length;i++) for (let j=i+40;j<кк.length;j++){
    const d=Math.hypot(кк[i].x-кк[j].x, кк[i].y-кк[j].y);
    if (d<лучшее){ лучшее=d; пара=[i,j]; }
  }
  const [ia, ib] = пара;
  await тап(стр, кк[ia]);
  const тапКрест = await СОСТ(стр);
  const своя = дней(+new Date(тапКрест.дата+"T12:00:00Z"), кк[ia].parameter);
  const чужая = дней(+new Date(тапКрест.дата+"T12:00:00Z"), кк[ib].parameter);
  проверка("тап у перекрестья: побеждает геометрия",
           Math.min(своя, чужая) < 4,
           `ветви в ${лучшее.toFixed(1)} px, выбран ${тапКрест.дата}`
         + ` (до ветвей ${своя.toFixed(0)}/${чужая.toFixed(0)} сут)`);
  /* ведение СВОЕЙ ветвью через перекрестье */
  for (const [откуда, куда] of [[ia, ib], [ib, ia]]){
    const путь = [];
    for (let k=8;k>=0;k--) путь.push(кк[Math.max(0, откуда - k*2)]);
    await стр.mouse.move(путь[0].x, путь[0].y); await стр.mouse.down();
    let прыжок=0, прежняя=null;
    for (const т of путь.slice(1)){
      await стр.mouse.move(т.x, т.y); await new Promise(r=>setTimeout(r,16));
      const с = await стр.evaluate(()=>+cam.date);
      if (прежняя !== null) прыжок = Math.max(прыжок, дней(с, прежняя));
      прежняя = с;
    }
    await стр.mouse.up(); await new Promise(r=>setTimeout(r,150));
    const кон = await стр.evaluate(()=>+cam.date);
    проверка(`ведение через перекрестье (${откуда<куда?"ветвь 1":"ветвь 2"})`,
             прыжок < 30 && дней(кон, кк[откуда].parameter) < дней(кон, кк[куда].parameter),
             `наибольший шаг ${прыжок.toFixed(0)} сут; до своей ветви`
           + ` ${дней(кон, кк[откуда].parameter).toFixed(0)}, до чужой`
           + ` ${дней(кон, кк[куда].parameter).toFixed(0)} сут`);
  }

  /* ── Узловые точки как первый пользовательский сценарий ───────────── */
  const узлы = (await свежаяКривая()).filter(т=>т.знак);
  const выбраны = [];
  for (const у of узлы){
    await тап(стр, у);
    const с = await СОСТ(стр);
    выбраны.push(`${у.знак} ${с.дата}`);
    const ждём = await стр.evaluate((t)=>{ const п=показания(new Date(t));
      return `${п.y}-${String(п.mo+1).padStart(2,"0")}-${String(п.dd).padStart(2,"0")}`; }, у.parameter);
    проверка(`узел ${у.знак} выбирается нажатием`, с.дата === ждём, `${с.дата}`);
  }

  /* ── Двойной коридор: где на кривой 24 px захватывают две ветви ───── */
  const двойной = await стр.evaluate(()=>{
    const дпр = devicePixelRatio;
    const т = state.analemma.врезка.точки.map(п=>({...п, x:п.x/дпр, y:п.y/дпр}));
    let мин = Infinity, точекСДвойным = 0, б8 = 0, б3 = 0, где = null;
    for (let i=0;i<т.length;i++){
      let ближ = Infinity;
      for (let j=0;j<т.length-1;j++){
        if (Math.abs(j-i) < 12) continue;                 // соседи по кривой не в счёт
        const a=т[j], b=т[j+1], dx=b.x-a.x, dy=b.y-a.y, дл2=dx*dx+dy*dy;
        let q = дл2>0 ? ((т[i].x-a.x)*dx + (т[i].y-a.y)*dy)/дл2 : 0;
        q = Math.max(0, Math.min(1, q));
        const d = Math.hypot(a.x+q*dx-т[i].x, a.y+q*dy-т[i].y);
        if (d < ближ) ближ = d;
      }
      if (ближ < 24) точекСДвойным++;
      if (ближ < 8) б8++;
      if (ближ < 3) б3++;
      if (ближ < мин){ мин = ближ; где = i; }
    }
    return { мин:+мин.toFixed(1), точекСДвойным, б8, б3, всего: т.length,
             деньМинимума: (()=>{ const п=показания(new Date(т[где].parameter));
               return `${п.mo+1}-${п.dd}`; })() };
  });
  console.log(`  соседняя ветвь: ближе 24 px у ${двойной.точекСДвойным} точек из`
            + ` ${двойной.всего}, ближе 8 px у ${двойной.б8}, ближе 3 px (то есть`
            + ` действительно неразличимо) у ${двойной.б3}; наименьшее расстояние`
            + ` ${двойной.мин} px около ${двойной.деньМинимума}`);

  /* ── Продуктовый сценарий: ♈ вечер против ♎ вечера ───────────────── */
  const вечер = async () => стр.evaluate(()=>{
    /* ищем вечер тем же способом, что человек ползунком: шагаем по часу */
    for (let ч=15; ч<=23; ч++){
      cam.date = сВременем(cam.date, ч, 0, 0);
      rebuildFrame();
      const s = presented ? presented.frame.sky : frame.sky;
      if (s.sunAlt < -3 && s.sunAlt > -12) break;
    }
    renderNow();
    const к = presented.frame, м = к.sky.moon;
    return { sunAlt:+к.sky.sunAlt.toFixed(1), moonAlt:+м.alt.toFixed(1), час: показания(cam.date).h };
  });
  for (const знак of ["♈","♎"]){
    const у = узлы.find(т=>т.знак===знак);
    if (!у) continue;
    await тап(стр, у);
    const в = await вечер();
    const с = await СОСТ(стр);
    console.log(`  ${знак}: ${с.дата}, вечер ${в.час}:00 — Солнце ${в.sunAlt}°, Луна ${в.moonAlt}°`);
    await стр.screenshot({path:resolve(СНИМКИ,`${w}-2-${знак==="♈"?"март":"сентябрь"}.png`)});
  }
  /* ── Молодой месяц: помощник даты, и что из этого видно ──────────── */
  if (w > 600){                       // хватит одного кадра: это про небо, не про раскладку
    for (const [знак, имя] of [["♈","весна"], ["♎","осень"]]){
      const у = узлы.find(т=>т.знак===знак);
      await тап(стр, у);
      const доПерехода = await СОСТ(стр);
      const с = await стр.evaluate(()=>{ const было = +cam.date;
        const н = перейтиКМолодомуМесяцу();
        return { найдено: н, сдвиг: н === null ? null : (н - было)/86400e3 }; });
      await new Promise(r=>setTimeout(r,250));
      const после = await СОСТ(стр);
      проверка(`${имя}: помощник сдвинул дату`,
               после.дата !== доПерехода.дата && Math.abs(с.сдвиг) < 16,
               `${доПерехода.дата} → ${после.дата} (${с.сдвиг.toFixed(0)} сут)`);
      проверка(`${имя}: час карты не тронут`, после.часы === доПерехода.часы, после.часы);
      проверка(`${имя}: метка аналеммы переехала сама`,
               после.вкл && после.точки.length === 365, "хозяин даты один");
      /* Что из этого видно вечером: заход Солнца и высота настоящей Луны. */
      /* Мерка наблюдаемости — НЕ «высота в сумерках», а ЗАПАС ВРЕМЕНИ:
         насколько серп задерживается над горизонтом после Солнца. Если
         он садится раньше Солнца, вечернего окна нет вовсе, и никакая
         глубина сумерек его не создаст. */
      const небо = await стр.evaluate(()=>{
        const выс = (ч) => { cam.date = сВременем(cam.date, Math.floor(ч), Math.round((ч%1)*60), 0);
          rebuildFrame();
          return { sun: frame.sky.sunAlt, moon: frame.sky.moon.alt }; };
        const заход = (кого) => {                 /* час, когда высота проходит ноль вниз */
          let пред = выс(12)[кого];
          for (let ч = 12.25; ч <= 23.75; ч += 0.25){
            const a = выс(ч)[кого];
            if (пред >= 0 && a < 0){
              let lo = ч-0.25, hi = ч;
              for (let i=0;i<20;i++){ const m=(lo+hi)/2; if (выс(m)[кого] >= 0) lo=m; else hi=m; }
              return (lo+hi)/2;
            }
            пред = a;
          }
          return null;
        };
        const зС = заход("sun"), зЛ = заход("moon");
        const шаг = [];
        for (let ч = 15; ч <= 21; ч++){ const в = выс(ч);
          шаг.push({ ч, sun:+в.sun.toFixed(1), moon:+в.moon.toFixed(1) }); }
        renderNow();
        return { шаг, заходСолнца: зС, заходЛуны: зЛ,
                 запасМин: (зС !== null && зЛ !== null) ? Math.round((зЛ - зС)*60) : null };
      });
      console.log(`  ${имя} (${после.дата}): заход Солнца`
        + ` ${небо.заходСолнца !== null ? небо.заходСолнца.toFixed(2)+"ч" : "—"}, заход Луны`
        + ` ${небо.заходЛуны !== null ? небо.заходЛуны.toFixed(2)+"ч" : "—"},`
        + ` запас ${небо.запасМин} мин; по часам `
        + небо.шаг.map(з=>`${з.ч}ч ☉${з.sun} ☾${з.moon}`).join("  "));
      await стр.screenshot({path:resolve(СНИМКИ,`${w}-4-${имя}.png`)});
      if (имя === "весна")
        проверка("весной серп садится ПОСЛЕ Солнца — вечернее окно есть",
                 небо.запасМин !== null && небо.запасМин > 20, `запас ${небо.запасМин} мин`);
      else
        проверка("осенью тот же молодой серп садится РАНЬШЕ Солнца — окна нет",
                 небо.запасМин !== null && небо.запасМин < 20,
                 `запас ${небо.запасМин} мин`);
    }
  }

  const доВыкл = await СОСТ(стр);
  await менюОткрыть(стр);
  await стр.evaluate(()=>document.getElementById("tAnalemma").click());
  await менюЗакрыть(стр);
  const послеВыкл = await СОСТ(стр);
  проверка("A1 выключение не откатывает выбранную дату",
           послеВыкл.дата === доВыкл.дата && !послеВыкл.вкл, послеВыкл.дата);
  await стр.screenshot({path:resolve(СНИМКИ,`${w}-3-выключена.png`)});
  проверка("ошибок страницы нет", ош.length === 0, ош.join(" | "));
  await стр.close();
}
await б.close(); await сер.закрыть();
console.log(провалов ? `\nАНАЛЕММА: провалов ${провалов}` : "\nАНАЛЕММА: в порядке");
process.exit(провалов ? 1 : 0);
