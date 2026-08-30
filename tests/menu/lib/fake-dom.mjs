/* Поддельный мир для стендов панели: холст, разметка, окно, таймеры.

   Вынесен из tests/menu.mjs слово в слово (TEST-SPLIT, Stage 1). Ничего
   не улучшено по дороге нарочно: сначала перенос с доказательством, что
   поведение то же, и только потом — разрезание самих проверок.

   Счётчики холста (arcs, texts, radii…) вывезены сюда вместе с FakeCtx,
   который их и наполняет. Читать их можно прямо: связка модуля живая,
   и стенд видит нынешнее значение. А вот ПРИСВАИВАТЬ извне нельзя — в
   модулях импортированное имя только для чтения, — поэтому обнуление
   идёт через сброс(): обнулять счётчики перед куском проверки стенды
   продолжают так же часто, как раньше. */
import fs from 'fs';
/* Разметка без комментариев: закомментированное — не живое. Иначе
   проверка покрытия требовала бы обработчик у выключенного элемента, а
   структурные проверки видели бы то, чего на странице нет. */
export const htmlRaw = fs.readFileSync(new URL('../../../dist/skymap.html', import.meta.url), 'utf8');
/* Исходники читаем здесь же, до подъёма карты: она подменяет глобальный
   URL, и внутри проверок new URL уже не работает. */
export const исходникInput = fs.readFileSync(new URL('../../../app/input.js', import.meta.url), 'utf8');
/* Опись проверок — тоже здесь и по той же причине: всё чтение файлов
   делается ДО подъёма карты, потому что карта подменяет глобальный URL.
   Бегунок сверяет с ней число выполненных проверок. */
export const именаОписи =
  [...fs.readFileSync(new URL('../MANIFEST.md', import.meta.url), 'utf8')
        .matchAll(/^- .+? · (.+)$/gm)].map(m => m[1]);
export const html = htmlRaw.replace(/<!--[\s\S]*?-->/g, '');
export const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

/* ── что вообще есть в разметке ── */
export const ids = new Set();
for (const m of html.matchAll(/<(?:input|button|select)[^>]*\sid="([^"]+)"/g)) ids.add(m[1]);
/* промежутки хода живут в списке #span, а не в россыпи чипов */
export const rateChips = [...html.matchAll(/data-span="(\d+)"/g)].map(m => +m[1]);

/* ── заглушки ── */
export let arcs = 0, texts = [], images = 0, strokes = 0, moves = 0, styles = [], fonts = [];
export let clears = 0, radii = [], alphas = [];   // очистки буфера следа, радиусы дуг и прозрачность точек
/* Овалы отдельно от дуг: с REFRACTION-3 диск Солнца у горизонта рисуется
   ellipse, и «нарисовано ли Солнце» нельзя больше мерить одними дугами.
   Отдельный список, а не общий с radii: по radii считаются точки следа и
   кольца, и подмешивать туда эллипсы галактик значило бы менять чужие
   проверки. */
export let ovals = [];
export class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; this._ga=1; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v; styles.push(v)}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v; styles.push(v)}
  get font(){return this._font} set font(v){this._font=v; fonts.push(v)}
  get globalAlpha(){return this._ga} set globalAlpha(v){this._ga=v}
  measureText(t){ return {width:String(t).length*7}; }
  createRadialGradient(){ return {addColorStop(){}}; }
  /* хвост кометы гаснет к концу — линейный градиент */
  createLinearGradient(){ return {addColorStop(){}}; }
  arc(x,y,r){ arcs++; radii.push(r); if (r > 0 && r <= 3) alphas.push(this._ga); }
  ellipse(x,y,rx){ ovals.push(rx); }
  clearRect(){ clears++; }
  fillText(t){ texts.push(String(t)); }
  drawImage(){ images++; }
}
FakeCtx.prototype.strokeText=function(){};
FakeCtx.prototype.stroke=function(){ strokes++; };
FakeCtx.prototype.moveTo=function(){ moves++; };
FakeCtx.prototype.lineTo=function(){ moves++; };
for (const m of ["save","restore","beginPath","closePath","rect",
                 "fill","fillRect","clip","translate","rotate","setTransform","clearRect","scale",
                 /* пунктир: им рисуются тропики и полярные круги на глобусе */
                 "setLineDash"])
  FakeCtx.prototype[m]=function(){};
/* счётчик рисующих вызовов — обёрткой поверх готовых, чтобы не отнять у
   стенда его собственные счётчики точек, обводок и подписей */
export let ops = 0, fills = 0, заливок = 0;
{ /* заливки холста считаем отдельно: по ним видно, стирается ли кадр */
  const prev = FakeCtx.prototype.fillRect || function(){};
  FakeCtx.prototype.fillRect = function(...a){ fills++; return prev.apply(this, a); };
}
for (const m of ["fill","fillRect","stroke","drawImage","arc","fillText"]){
  const prev = FakeCtx.prototype[m] || function(){};
  FakeCtx.prototype[m] = function(...a){ ops++; return prev.apply(this, a); };
}
{ /* заливки фигур считаем отдельно от заливок холста: точками рисуют
     именно ими, и по их числу видно, сколько точек показано */
  const prev = FakeCtx.prototype.fill;
  FakeCtx.prototype.fill = function(...a){ заливок++; return prev.apply(this, a); };
}
export const main = new FakeCtx();

export const listeners = {}, attrs = {}, classes = new Set();
export let созданных = 0;
export function mkEl(id){
  return {
    id, dataset:{}, style:{setProperty(){},removeProperty(){}},
    value:'', textContent:'', innerHTML:'', children:[], hidden:false, disabled:false,
    /* className держится на самом элементе: кнопки прибора созданы кодом
       и общего id не имеют, так что реестр по id их не различил бы. */
    className:'',
    classList:{ add(c){ classes.add(id+':'+c); this.__свои.add(c); },
                remove(c){ classes.delete(id+':'+c); this.__свои.delete(c); },
                toggle(c,on){ on ? this.add(c) : this.remove(c); },
                contains(c){ return classes.has(id+':'+c) || this.__свои.has(c); },
                __свои: new Set() },
    clientWidth:1000, clientHeight:700, width:0, height:0,
    /* Прямоугольник элемента: карта спрашивает его у разметки (кнопка
       меню, подвал опыта, панель), и поддельный DOM обязан уметь
       ответить. Нули честны: в стенде вёрстки нет, и всякий, кто ставит
       что-то ОТНОСИТЕЛЬНО органа, получает здесь начало координат. */
    getBoundingClientRect(){ return { x:0, y:0, left:0, top:0, right:0, bottom:0,
                                      width:0, height:0 }; },
    toBlob(cb){ cb({ size: 1, type: "image/png" }); },
    click(){}, remove(){},
    addEventListener(ev,f){ (listeners[id] ||= {})[ev]=f;
                            if (ev === "click") this.__click = f; },
    removeEventListener(){}, setAttribute(k,v){ (attrs[id] ||= {})[k]=v; },
    getAttribute(k){ return (attrs[id]||{})[k] ?? null },
    getContext:()=>new FakeCtx(), setPointerCapture(){}, blur(){},
    closest(){ return null },
    /* Дети запоминаются: прибор величин и цветов строится кодом, и без
       этого стенду не на что было бы нажимать. */
    appendChild(el){ if (el && el !== this){ const i = this.children.indexOf(el);
                                            if (i >= 0) this.children.splice(i, 1);
                                            this.children.push(el); } return el; },
    insertBefore(el, до){ const i = this.children.indexOf(до);
                          if (i >= 0) this.children.splice(i, 0, el);
                          else this.children.push(el);
                          return el; },
    /* строки выпадающего списка ищут через querySelectorAll по data-span */
    querySelectorAll(sel){ return sel === "[data-span]" ? spanOpts
                         : sel === "[data-light]" ? lightOpts
                         : sel === "[data-comet]" ? cometOpts : [] },
    removeAttribute(k){ delete (attrs[id]||{})[k]; },
  };
}
export const els = {}, cvs = mkEl('sky');
/* Строки выпадающего списка промежутков. Своих id у них нет — их находят
   через querySelectorAll по data-span, — поэтому макет заводит их сам из
   разметки и даёт каждой имя spanOpt<секунды>, чтобы стенд мог нажать. */
export const spanOpts = [...html.matchAll(/<button class="t" data-span="(\d+)"[^>]*>([^<]+)</g)]
  .map(m => { const e = mkEl("spanOpt"+m[1]); e.dataset.span = m[1]; e.textContent = m[2]; return e; });
/* освещение и ночной режим — один выбор из трёх; жмём нужную строку */
export const lightOpts = [...html.matchAll(/data-light="(\w+)"[^>]*>([^<]+)</g)]
  .map(m => { const e = mkEl("light_"+m[1]); e.dataset.light = m[1]; e.textContent = m[2]; return e; });
/* кометы — тот же приём: кнопки списка находят через data-comet, и своё
   имя у каждой есть, поэтому берём их по id из разметки */
export const cometOpts = [...html.matchAll(/data-comet="([^"]+)"(?:\s+data-apparition="([^"]+)")?\s+id="(\w+)"([^>]*)>/g)]
  .map(m => { const e = mkEl(m[3]); e.dataset.comet = m[1];
              if (m[2]) e.dataset.apparition = m[2];
              if (/disabled/.test(m[4] || "")) e.disabled = true;
              return e; });
export function setLight(mode){
  const el = lightOpts.find(o => o.dataset.light === mode);
  if (!el) throw new Error(`нет режима ${mode}`);
  (listeners["light_"+mode]||{}).click({ target: el, preventDefault(){}, stopPropagation(){} });
}
cvs.getContext = () => main;
cvs.getBoundingClientRect = () => ({left:0, top:0});
els['sky'] = cvs;
export const fsCalls = [];
global.document = {
  getElementById: id => id==='sky' ? cvs : (els[id] ||= mkEl(id)),
  /* У КАЖДОГО созданного элемента своё имя. Прежде все они звались «tmp»,
     а classes — общий набор с ключом «имя:класс»: пометка одного узла
     читалась у всех остальных. Держалось это на случайности — прибор
     последним проходом по цветам стирал общий ключ, и цифры величин
     начинали отвечать правду. Стоило спектральный ряд убрать, как ложь
     вылезла: у цифры «3» оказался класс «off», поставленный цифрой «6». */
  createElement: () => mkEl('tmp' + (++созданных)), body: mkEl('body'),
  addEventListener(){},
  /* кнопки комет прибор ищет у ДОКУМЕНТА, а не внутри элемента */
  querySelectorAll: (sel) => sel === "[data-comet]" ? cometOpts : [],
  documentElement: { requestFullscreen(){ fsCalls.push("request"); } },
  exitFullscreen(){ fsCalls.push("exit"); },
  fullscreenElement: null,
};
global.window = { devicePixelRatio:2, DeviceOrientationEvent:null };
/* Буфер обмена в поддельном браузере есть: без него кнопка «поделиться»
   законно гаснет, и проверять было бы нечего. Что она гаснет БЕЗ него —
   отдельная проверка, она подменяет navigator сама. */
export let скопировано = null;
/* Адрес у поддельного браузера сетевой: с file:// делиться нечем — такая
   ссылка у другого человека не откроется, и это отдельная проверка. */
Object.defineProperty(global, "location", { configurable: true, writable: true,
  value: { href: "https://astronet.ru/db/map/skymap.html", hash: "", protocol: "https:" } });
Object.defineProperty(global,"navigator",{configurable:true,
  value:{geolocation:null,
         clipboard:{ writeText:(t)=>{ скопировано = t; return Promise.resolve(); } }}});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
/* глобальные слушатели запоминаем: клавиатура карты висит на window, и
   без этого стенд не мог проверить, что она молчит в полях ввода */
export const winL = {};
global.addEventListener=(ev,f)=>{ (winL[ev] ||= []).push(f); };
global.removeEventListener=()=>{};
globalThis.__win = winL;
global.matchMedia=()=>({matches:true});
/* карточка объекта держится в пределах окна — значит окно ей нужно */
global.innerWidth=1000; global.innerHeight=700;
global.atob = s => Buffer.from(s,'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
/* таймеры собираются, а не глотаются: тап по небу выполняет действие
   с задержкой (различение одинарного и двойного), и стенд обязан уметь
   эту задержку "промотать" */
export const timers=new Map(); let timerId=0;
global.setTimeout=(f)=>{ timers.set(++timerId,f); return timerId; };
global.clearTimeout=(id)=>{ timers.delete(id); };
export function flushTimers(){ const fs=[...timers.values()]; timers.clear(); fs.forEach(f=>f()); }
export let frames=[]; global.requestAnimationFrame=f=>{frames.push(f);return 1;};
global.URL={createObjectURL:()=>"blob:x", revokeObjectURL(){}};
global.cancelAnimationFrame=()=>{};


/* Обнуление счётчиков — единственная дверь: присвоить импортированное имя
   снаружи модуль не даст, а обнулять их стендам нужно постоянно.
   Таблица явная: пусть лучше новое имя придётся вписать руками, чем
   опечатка в строке молча ничего не обнулит. */
const УСТАНОВЩИКИ = {
  arcs: { уст: (v) => arcs = v, пусто: () => 0 },
  images: { уст: (v) => images = v, пусто: () => 0 },
  strokes: { уст: (v) => strokes = v, пусто: () => 0 },
  moves: { уст: (v) => moves = v, пусто: () => 0 },
  clears: { уст: (v) => clears = v, пусто: () => 0 },
  ops: { уст: (v) => ops = v, пусто: () => 0 },
  fills: { уст: (v) => fills = v, пусто: () => 0 },
  заливок: { уст: (v) => заливок = v, пусто: () => 0 },
  texts: { уст: (v) => texts = v, пусто: () => [] },
  styles: { уст: (v) => styles = v, пусто: () => [] },
  fonts: { уст: (v) => fonts = v, пусто: () => [] },
  radii: { уст: (v) => radii = v, пусто: () => [] },
  alphas: { уст: (v) => alphas = v, пусто: () => [] },
  ovals: { уст: (v) => ovals = v, пусто: () => [] },
  frames: { уст: (v) => frames = v, пусто: () => [] },
  скопировано: { уст: (v) => скопировано = v, пусто: () => null }
};
function найти(имя){
  const у = УСТАНОВЩИКИ[имя];
  if (!у) throw new Error(`нет такого счётчика: ${имя}`);
  return у;
}
export function положить(имя, значение){ найти(имя).уст(значение); }
/* Числа обнуляются нулём, списки — пустым списком; каждый знает своё. */
export function сброс(...имена){ for (const имя of имена) найти(имя).уст(найти(имя).пусто()); }
