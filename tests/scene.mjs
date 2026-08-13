import fs from 'fs';
const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

/* Стенд уровня браузера: карта поднимается ЦЕЛИКОМ и с нуля, как при
   открытии файла, — со своим документом, своими обработчиками и своим
   адресом. Ссылку проверяем не разбором строки в отрыве, а вторым,
   чистым экземпляром, которому дан только адрес. */
function поднять(hash, пояс){
  if (пояс !== undefined) process.env.TZ = пояс;
  const L = {};
  class FakeCtx {
    constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
    get fillStyle(){return this._f} set fillStyle(v){this._f=v}
    get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
    get font(){return this._font} set font(v){this._font=v}
    measureText(t){ return {width:String(t).length*7}; }
    createRadialGradient(){ return {addColorStop(){}}; }
  }
  FakeCtx.prototype.strokeText = function(){};
  /* подписи ловим прямо с холста: «читаемо» значит нарисовано */
  FakeCtx.prototype.fillText = function(t){ (globalThis.__тексты ||= []).push(String(t)); };
  for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse",
                   "rect","fill","stroke","fillRect","clip","translate","rotate",
                   "drawImage","clearRect","setLineDash","radii","setTransform","scale"])
    FakeCtx.prototype[m] = function(){};
  const main = new FakeCtx();
  const els = {};
  const mkEl = (id) => ({ id, dataset:{}, style:{setProperty(){},removeProperty(){}},
    value:'', textContent:'', innerHTML:'', children:[], hidden:false,
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    clientWidth:1000, clientHeight:700, width:0, height:0, disabled:false,
    addEventListener(ev,f){ (L[id] ||= {})[ev] = f; }, removeEventListener(){},
    setAttribute(){}, removeAttribute(){}, getAttribute(){return null},
    getContext:()=>new FakeCtx(), setPointerCapture(){}, blur(){}, focus(){},
    closest(){return null}, appendChild(){}, querySelectorAll(){return[]} });
  const cvs = mkEl('sky'); cvs.getContext = () => main;
  global.document = { getElementById: id => id==='sky' ? cvs : (els[id] ||= mkEl(id)),
    createElement: () => mkEl('x'), body: mkEl('b'), addEventListener(){},
    querySelectorAll: () => [], documentElement:{clientWidth:1000, clientHeight:700} };
  global.window = { devicePixelRatio:2, DeviceOrientationEvent:null };
  Object.defineProperty(global, "navigator", { value:{geolocation:null}, configurable:true });
  Object.defineProperty(global, "isSecureContext", { value:true, configurable:true });
  Object.defineProperty(global, "location", {
    value: { href: "https://astronet.ru/db/map/skymap.html" + (hash || ""), hash: hash || "" },
    configurable: true, writable: true });
  global.addEventListener = () => {}; global.removeEventListener = () => {};
  global.matchMedia = () => ({matches:false});
  global.atob = s => Buffer.from(s,'base64').toString('binary');
  global.setTimeout = () => 0; global.clearTimeout = () => {};
  global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
  let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m,'')
              .replace('window.SKYDATA','globalThis.SKYDATA');
  src += `\nglobalThis.__p={state,cam,opt,currentScene,encodeScene,decodeScene,warningsText,applyScene,
          currentSceneUrl,applySceneFromLocation,setPhenomenon,путиЯвления,ОПИСАНИЯ,кадр:()=>frame,
          syncTimeInputs,показания,
          rebuildFrame,draw,note:(t)=>t,последняяЗаметка:()=>_заметка,EVENTS:window.EVENTS,
          showEvent,SCENE_LAYER_KEYS};`;
  new Function(src)();
  return { P: globalThis.__p, els, L };
}

let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
/* Сравниваем СМЫСЛ, а не порядок полей: запись и разбор вправе
   раскладывать ключи по-своему. */
const слепок = (v) => JSON.stringify(v, (k, зн) =>
  (зн && typeof зн === "object" && !Array.isArray(зн))
    ? Object.fromEntries(Object.keys(зн).sort().map(k2 => [k2, зн[k2]]))
    : зн);

/* ── 1. Запись и разбор: смысл переживает дорогу ──────────────────── */
{
  const { P } = поднять();
  /* ставим сцену руками, как это делает человек органами карты */
  Object.assign(P.state.observer, { latitudeDeg: 43.7364, longitudeEastDeg: 42.6675 });
  P.cam.date = new Date(Date.UTC(2026, 7, 9, 1, 57));
  P.cam.dome = true; P.cam.altitudeDeg = 22.5; P.cam.azimuthNorthDeg = 78.25;
  P.cam.zoom = 1.25; P.cam.fov = 92;
  P.opt.stars = true; P.opt.nam = true; P.opt.pl = true; P.opt.moon = true;
  P.opt.grid = 2; P.opt.trail = false;
  P.state.display.lighting = "night";
  const A = P.currentScene();
  const строка = P.encodeScene(A);
  const итог = P.decodeScene(строка);
  must(!итог.error, `разбор своей же записи не удался: ${итог.error}`);
  must(итог.scene && слепок(итог.scene) === слепок(A),
       `сцена не пережила дорогу:\n    было ${слепок(A)}\n    стало ${слепок(итог.scene)}`);
  must(!/[(){}$`]|=>|function|javascript:/.test(строка),
       `в записи сцены код или выражение: ${строка}`);
  must(!/screen|anchor|alt(itude)?Px|ra=|dec=/.test(строка),
       `в записи сцены вычисленное или экранное: ${строка}`);
  console.log(`  запись: ${строка.length} знаков, разбор возвращает то же`);
}

/* ── 2. Чужая и негодная ссылка карту не роняют ───────────────────── */
{
  const { P } = поднять();
  const было = слепок(P.currentScene());
  const плохие = [
    /* сцена во всём остальном годная — отвергнуть её обязана именно
       версия, иначе чужой формат однажды покажет чужое небо молча */
    ["scene=v2;t=0;o=43.7364,42.6675,earth;v=h,25,75,1,150;p=catalog,0,stars", "версия"],
    ["scene=v1;t=нет;o=0,0,earth;v=h,0,0,1,90;p=catalog,0,stars", "миг"],
    ["scene=v1;t=0;o=99,0,earth;v=h,0,0,1,90;p=catalog,0,stars", "широта"],
    ["scene=v1;t=0;o=0,0,марс;v=h,0,0,1,90;p=catalog,0,stars", "тело"],
    ["scene=v1;t=0;o=0,0,earth;v=x,0,0,1,90;p=catalog,0,stars", "вид"],
    ["scene=v1;t=0;o=0,0,earth;v=h,0,0,1,900;p=catalog,0,stars", "поле"],
    ["scene=v1;t=0", "не хватает"],
    ["мусор", "нет сцены"],
  ];
  for (const [строка, что] of плохие){
    const итог = P.decodeScene(строка);
    must(итог.error, `негодная ссылка принята: ${строка}`);
    must(итог.error && итог.error.length > 3, `причина отказа пуста: ${строка}`);
    must(итог.scene === null, `отказ вернул сцену: ${что}`);
    must(слепок(P.currentScene()) === было, `разбор «${что}» тронул карту`);
  }
  /* неизвестное ПОЛЕ — не беда: ссылка из будущей версии открывается тем,
     что нынешняя понимает */
  const свои = P.encodeScene(P.currentScene());
  const сбудущим = P.decodeScene(свои + ";q=42;мода=яркая");
  must(!сбудущим.error && слепок(сбудущим.scene) === слепок(P.decodeScene(свои).scene),
       `неизвестное поле сломало разбор: ${сбудущим.error}`);
  console.log(`  негодные ссылки: ${плохие.length} отвергнуты с причиной, карта цела; лишнее поле пропущено`);
}

/* ── 2a. Восстановимые поля: сцена едет, о подмене говорят (SCENE-0.2) ─
   Граница не «физика против интерфейса», а можно ли без поля показать ТО
   ЖЕ наблюдение. Сломанный зум — уже другое наблюдение; сломанное
   освещение — то же небо другим цветом. Поэтому t, o, v, f отвергают
   сцену целиком, а p и z заменяются умолчанием — но НЕ молча: миг и
   астрономия не меняются, а показанные час и дата меняются. */
{
  const годная = "scene=v1;t=1786413420000;o=55.75,37.6,earth;v=h,25,75,1,150";
  /* негодный показ при годной астрономии: сцена принята, предупреждение */
  {
    const P = поднять().P;
    const итог = P.decodeScene(`${годная};p=фонарь,0,stars;z=180`);
    must(!итог.error, `негодное освещение отвергло сцену: ${итог.error}`);
    must(итог.warnings.length === 1 && итог.warnings[0].field === "p",
         `предупреждений ${JSON.stringify(итог.warnings)}`);
    must(итог.scene.instant === 1786413420000 && итог.scene.displayOffsetMin === 180,
         "восстановимое поле утащило за собой годные");
    must(/освещение/.test(P.warningsText(итог.warnings)) && P.warningsText(итог.warnings).length > 20,
         `предупреждение словами: «${P.warningsText(итог.warnings)}»`);
  }
  /* негодные часы: небо то же, показания — устройства, и об этом сказано */
  {
    const B = поднять(`#${годная};p=catalog,0,stars;z=завтра`, "Europe/Moscow");
    must(B.P.cam.date.getTime() === 1786413420000, "негодные часы сдвинули небо");
    must(B.P.state.time.displayOffsetMin === null, "негодные часы применились");
    must(/часы/i.test(B.els["note"].textContent),
         `о подмене часов не сказано: «${B.els["note"].textContent}»`);
  }
  /* КРАСНАЯ ГРАНИЦА: годный показ и негодный миг — отказ целиком, и показ
     остаётся прежним. Полусцена хуже отказа: это чужое небо, которого не
     просил никто. */
  {
    const B = поднять();
    B.P.opt.mw = false; B.P.opt.grid = 2; B.P.state.display.lighting = "red";
    const было = [B.P.opt.mw, B.P.opt.grid, B.P.state.display.lighting].join("|");
    const итог = B.P.decodeScene("scene=v1;t=нет;o=55.75,37.6,earth;v=h,25,75,1,150;p=catalog,1,stars.mw");
    must(итог.error, "негодный миг при годном показе не отверг сцену");
    B.P.applyScene(итог.scene);            // приговор без сцены ничего не делает
    must([B.P.opt.mw, B.P.opt.grid, B.P.state.display.lighting].join("|") === было,
         `отказ всё же поставил показ: ${[B.P.opt.mw, B.P.opt.grid, B.P.state.display.lighting].join("|")}`);
  }
  /* негодны оба: atomic сильнее, и это отказ, а не «приняли с оговоркой» */
  {
    const P = поднять().P;
    const итог = P.decodeScene("scene=v1;t=0;o=0,0,марс;v=h,0,0,1,90;p=фонарь,0,stars;z=завтра");
    must(итог.error && /тело/.test(итог.error), `отказ не по atomic-полю: ${итог.error}`);
    must(итог.scene === null, "при отказе вернулась сцена");
  }
  /* порядок предупреждений — из схемы, а не из строки: поля в ссылке
     переставлены, а говорим о них всё равно p, потом z */
  {
    const P = поднять().P;
    const итог = P.decodeScene(`scene=v1;z=завтра;t=1786413420000;o=55.75,37.6,earth;`
                             + `v=h,25,75,1,150;p=фонарь,0,stars`);
    must(итог.warnings.map(w => w.field).join(",") === "p,z",
         `порядок предупреждений ${итог.warnings.map(w => w.field).join(",")}`);
  }
  /* ССЫЛКА ВТОРОГО ПОКОЛЕНИЯ: после подмены поделиться можно чистым — в
     новой ссылке стоит то, что применилось, и следов предупреждения в ней
     нет. Иначе оговорка ездила бы за небом из рук в руки. */
  {
    const B = поднять(`#${годная};p=catalog,0,stars;z=завтра`, "Europe/Moscow");
    const вторая = B.P.currentSceneUrl();
    must(!/завтра/.test(вторая), `подмена уехала в новую ссылку: ${вторая}`);
    must(/;z=180(;|$)/.test(вторая), `часы второй ссылки: ${вторая}`);
    const C = поднять(вторая.slice(вторая.indexOf("#")), "Europe/Moscow");
    must(C.P.decodeScene(вторая).warnings.length === 0,
         "ссылка второго поколения снова предупреждает");
    must(!/не понято/i.test(C.els["note"].textContent),
         `второе поколение предупредило: «${C.els["note"].textContent}»`);
  }
  console.log(`  восстановимые: негодные p и z заменены умолчанием с предупреждением; `
            + `atomic отвергает целиком; порядок из схемы; вторая ссылка чистая`);
}

/* ── 3. Второй, чистый экземпляр открывает ту же сцену ────────────── */
{
  const A = поднять();
  Object.assign(A.P.state.observer, { latitudeDeg: 43.7364, longitudeEastDeg: 42.6675 });
  A.P.cam.date = new Date(Date.UTC(2026, 7, 9, 1, 57));
  A.P.cam.dome = true; A.P.cam.altitudeDeg = 22.5; A.P.cam.azimuthNorthDeg = 78.25;
  A.P.cam.zoom = 1.25; A.P.cam.fov = 92; A.P.opt.grid = 1;
  A.P.opt.mw = false; A.P.opt.dso = false;
  A.P.state.display.lighting = "realistic";
  const сценаA = A.P.currentScene();
  const url = A.P.currentSceneUrl();
  must(url.includes("#scene=v1;"), `ссылка не та: ${url}`);

  const B = поднять(url.slice(url.indexOf("#")));
  const сценаB = B.P.currentScene();
  must(слепок(сценаB) === слепок(сценаA),
       `второй экземпляр открыл не ту сцену:\n    ждали ${слепок(сценаA)}\n    вышло ${слепок(сценаB)}`);
  /* и это именно ЗАГРУЗКА: адрес — единственное, что было дано */
  must(B.P.state.observer.latitudeDeg === 43.7364 &&
       B.P.cam.date.getTime() === Date.UTC(2026, 7, 9, 1, 57),
       'место или миг не восстановились');
  must(B.P.cam.dome === true && Math.abs(B.P.cam.azimuthNorthDeg - 78.25) < 1e-9 &&
       Math.abs(B.P.cam.zoom - 1.25) < 1e-9,
       'взгляд не восстановился');
  must(B.P.opt.grid === 1 && B.P.opt.mw === false && B.P.opt.dso === false &&
       B.P.state.display.lighting === "realistic",
       'показ не восстановился');
  /* ссылка — начальное состояние, а не замок: время после неё двигается */
  const до = B.P.cam.date.getTime();
  B.P.cam.date = new Date(до + 3600000); B.P.rebuildFrame(); B.P.draw();
  must(B.P.cam.date.getTime() === до + 3600000, 'после ссылки время не двигается');
  console.log(`  чистый экземпляр по адресу: место, миг, взгляд и показ те же; время двигается`);
}

/* ── 4. Явление восстанавливается обычным каналом ─────────────────── */
{
  const A = поднять();
  A.P.setPhenomenon("sun.analemma");
  const url = A.P.currentSceneUrl();
  must(url.includes("f=sun.analemma"), `явление не попало в ссылку: ${url}`);
  const B = поднять(url.slice(url.indexOf("#")));
  const пути = B.P.путиЯвления(B.P.state.observer, B.P.cam.date);
  must(пути.length === 1 && пути[0].trace && typeof пути[0].styleRole === "string",
       `по ссылке явление пришло не общим каналом: ${JSON.stringify(пути.length)}`);
  /* и ссылка без явления его гасит, а не тащит из прежней сессии */
  const C = поднять(A.P.currentSceneUrl().replace(";f=sun.analemma", "").slice(
                      A.P.currentSceneUrl().indexOf("#")));
  must(C.P.путиЯвления(C.P.state.observer, C.P.cam.date).length === 0,
       'ссылка без явления оставила явление на небе');
  console.log(`  явление: sun.analemma уехало и вернулось общим каналом`);
}

/* ── 5. Адрес без сцены — прежнее поведение ───────────────────────── */
{
  const обычный = поднять();
  const схвостом = поднять("#что-то-своё");
  /* миг у двух запусков — «сейчас», и он у них разный на миллисекунды;
     сравниваем всё остальное, поставив обоим один и тот же */
  const т = new Date(Date.UTC(2026, 7, 9, 1, 57));
  обычный.P.cam.date = new Date(т); схвостом.P.cam.date = new Date(т);
  must(слепок(обычный.P.currentScene()) === слепок(схвостом.P.currentScene()),
       'чужой хвост в адресе изменил карту');
  must(обычный.P.applySceneFromLocation() === null, 'без адреса сцена всё же применилась');
  console.log(`  адрес без сцены: карта открывается как прежде`);
}

/* ── 6. Одна дверь: рецепт явления ставит сцену тем же applyScene ─── */
{
  const тело = blocks[0] + blocks[1];
  const н = тело.indexOf("function applyScene");
  must(н > 0, 'applyScene не найдена');
  const срез = тело.slice(н, тело.indexOf("\nfunction ", н + 10));
  for (const фаза of ["applyFrame(", "applyGaze(", "applyLayers("])
    must(срез.includes(фаза), `applyScene не зовёт ${фаза} — установка разошлась надвое`);
  const шоу = тело.slice(тело.indexOf("function showEvent"),
                         tailIndex(тело, "function showEvent"));
  must(!/cam\.dome\s*=|cam\.zoom\s*=|cam\.fov\s*=/.test(шоу),
       'showEvent ставит камеру мимо общих фаз');
  console.log(`  установка сцены одна на ссылку и на рецепт`);
}
function tailIndex(t, имя){
  const н = t.indexOf(имя);
  const к = t.indexOf("\n}", н);
  return к < 0 ? t.length : к;
}

/* ── 7. Настоящий случай: утро 9 августа 2026 над КГО ─────────────────
   Луна, Марс, Плеяды и Телец в одном поле. Никакого нового явления для
   этого не нужно — это обычное небо, и вся ценность в том, что его можно
   передать ссылкой. Миг 01:57 UTC: в московском поясе он и показывается
   как 04:57. */
{
  const A = поднять();
  Object.assign(A.P.state.observer, { latitudeDeg: 43.7364, longitudeEastDeg: 42.6675 });
  A.P.cam.date = new Date(Date.UTC(2026, 7, 9, 1, 57));
  A.P.cam.dome = true; A.P.cam.altitudeDeg = 25; A.P.cam.azimuthNorthDeg = 75;
  A.P.cam.zoom = 1;
  const url = A.P.currentSceneUrl();

  const B = поднять(url.slice(url.indexOf("#")));
  globalThis.__тексты = [];
  B.P.rebuildFrame(); B.P.draw();
  const тексты = globalThis.__тексты || [];
  for (const [что, чем] of [["Луна", /Луна/], ["Марс", /Марс/],
                            ["Плеяды", /Плеяд/], ["Телец", /Тел[ье]ц/]])
    must(тексты.some(t => чем.test(t)),
         `9 августа: на карте по ссылке не читается ${что} (подписей ${тексты.length})`);
  const f = B.P.кадр();
  must(f.sky.sun.alt < 0, `9 августа: Солнце уже взошло (${f.sky.sun.alt.toFixed(1)}°)`);
  must(f.sky.moon.alt > 20, `9 августа: Луна низко (${f.sky.moon.alt.toFixed(1)}°)`);
  console.log(`  9 августа над КГО: Луна ${f.sky.moon.alt.toFixed(0)}°, Солнце `
            + `${f.sky.sun.alt.toFixed(0)}°, все четыре подписи на месте`);
  console.log(`  ссылка: ${url}`);
}

/* ── 8. Часы автора едут вместе с небом (SCENE-0.1) ───────────────────
   Ссылка переносит миг — небо у всех одно. Но инструкция «9 августа в
   04:57» — про ЧАСЫ, и без них читатель в другом поясе увидел бы другое
   число, а поправив его руками, сдвинул бы само небо. Поэтому в сцене
   едет и сдвиг часов автора. Никакой базы поясов: сохраняется ровно то,
   чем пользовался автор. */
{
  /* автор в поясе UTC+3 ставит время органами карты */
  const A = поднять(undefined, "Europe/Moscow");
  A.els["date"].value = "09.08.2026"; A.L["date"].change({ target: A.els["date"] });
  A.els["time"].value = "04:57"; A.L["time"].change({ target: A.els["time"] });
  must(A.P.cam.date.getTime() === Date.UTC(2026, 7, 9, 1, 57),
       `автор: миг ${A.P.cam.date.toISOString()}, ждали 01:57Z`);
  const url = A.P.currentSceneUrl();
  must(/;z=180(;|$)/.test(url), `сдвиг часов автора не попал в ссылку: ${url}`);

  /* читатель в поясе UTC+2 открывает ту же ссылку */
  const B = поднять(url.slice(url.indexOf("#")), "Europe/Amsterdam");
  must(B.P.cam.date.getTime() === A.P.cam.date.getTime(), 'небо у читателя другое');
  must(B.els["date"].value === "09.08.2026",
       `читатель видит дату «${B.els["date"].value}»`);
  must(B.els["time"].value === "04:57",
       `читатель видит время «${B.els["time"].value}», а не 04:57`);

  /* и когда он ставит 05:57, небо сдвигается ровно на час, а не на
     разницу поясов */
  const до = B.P.cam.date.getTime();
  B.els["time"].value = "05:57"; B.L["time"].change({ target: B.els["time"] });
  must(B.P.cam.date.getTime() - до === 3600000,
       `час прибавил ${(B.P.cam.date.getTime() - до)/60000} минут`);
  must(B.els["time"].value === "05:57",
       `после правки показано «${B.els["time"].value}»`);

  /* граница суток: у читателя далеко на западе полночь по часам сцены
     всё равно остаётся полуночью того же дня */
  const C = поднять(url.slice(url.indexOf("#")), "America/Los_Angeles");
  C.els["time"].value = "00:30"; C.L["time"].change({ target: C.els["time"] });
  C.P.syncTimeInputs();
  must(C.els["time"].value === "00:30" && C.els["date"].value === "09.08.2026",
       `за границей суток показано «${C.els["date"].value} ${C.els["time"].value}»`);
  must(C.P.cam.date.getTime() === Date.UTC(2026, 7, 8, 21, 30),
       `полночь по часам сцены — это ${C.P.cam.date.toISOString()}, ждали 08T21:30Z`);
  /* обратно через полночь: 23:30 того же дня показаний */
  C.els["time"].value = "23:30"; C.L["time"].change({ target: C.els["time"] });
  C.P.syncTimeInputs();
  must(C.els["date"].value === "09.08.2026" && C.els["time"].value === "23:30",
       `после 23:30 показано «${C.els["date"].value} ${C.els["time"].value}»`);
  must(C.P.cam.date.getTime() === Date.UTC(2026, 7, 9, 20, 30),
       `23:30 по часам сцены — это ${C.P.cam.date.toISOString()}`);

  /* старая ссылка без часов открывается как прежде — по часам устройства */
  const без = url.replace(/;z=-?\d+/, "");
  const D = поднять(без.slice(без.indexOf("#")), "Europe/Moscow");
  must(D.P.state.time.displayOffsetMin === null, 'ссылка без часов навязала свои часы');
  must(D.els["time"].value === "04:57",
       `старая ссылка в поясе автора показала «${D.els["time"].value}»`);
  const E = поднять(без.slice(без.indexOf("#")), "Europe/Amsterdam");
  must(E.els["time"].value === "03:57",
       `старая ссылка обязана идти по часам устройства, а показала «${E.els["time"].value}»`);
  process.env.TZ = "UTC";
  console.log(`  часы автора: UTC+3 → читатель в UTC+2 видит 09.08.2026 04:57, `
            + `час прибавляет ровно час, через полночь считает верно; ссылка без z — как прежде`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nсцена: доезжает');
if (fails) process.exit(1);
