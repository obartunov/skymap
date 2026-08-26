/* ── Область разбора даты равна области движка ────────────────────────
 *
 * Парсер не вправе быть уже движка. Движок считает и год 1, и год 0, и
 * отрицательные (кадр строится, Солнце считается), а ввести их человек
 * не мог: всё, что по модулю меньше сотни, отвергалось из опасения, что
 * 26 молча станет 1926. Опасение относилось к конструктору Date(y,…);
 * дверь записи года (сДатой) пишет через setFullYear, который века не
 * достраивает.
 *
 * Нумерация астрономическая: год 0 существует. Разбор и ПОКАЗ здесь не
 * смешиваются — как писать «1 до н. э.» человеку, решается отдельно.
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
src += `\nglobalThis.__p={cam,rebuildFrame,setInputViewport,показания,сДатой,parseDMY,
        кадр:()=>frame,julianDay,sunPos,p2:(n)=>String(n).padStart(2,"0")};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };

P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });
const ГОДЫ = [2026, 1987, 100, 26, 1, 0, -1, -100, -2000];

/* ── Y1: движок принимает каждый из этих годов ──────────────────────── */
console.log('Y1. движок считает во всех этих годах:');
{
  const строки = [];
  for (const y of ГОДЫ){
    P.cam.date = P.сДатой(new Date(Date.UTC(2026, 0, 15, 12, 0)), y, 6, 29);
    const п = P.показания(P.cam.date);
    must(п.y === y, `год ${y}: показания вернули ${п.y}`);
    let ладно = true;
    try { P.rebuildFrame(); const f = P.кадр();
          const s = P.sunPos(P.julianDay(f.time.instant));
          ладно = Number.isFinite(s.ra) && Number.isFinite(s.dec); }
    catch(e){ ладно = false; }
    must(ладно, `год ${y}: кадр или эфемерида не построились`);
    строки.push(String(y));
  }
  console.log(`  ${строки.join(", ")} — все считаются`);
}

/* ── Y2: парсер принимает ровно то же ───────────────────────────────── */
console.log('\nY2. область разбора равна области движка:');
{
  for (const y of ГОДЫ){
    const текст = `29.07.${y}`;
    const v = P.parseDMY(текст);
    must(v && v.y === y && v.mo === 7 && v.dd === 29,
         `«${текст}» разобрано как ${JSON.stringify(v)}`);
  }
  console.log(`  все ${ГОДЫ.length} годов разбираются буквально, включая 0 и отрицательные`);
}

/* ── Y3: круговой ход разбор ↔ запись ───────────────────────────────── */
console.log('\nY3. написанное движком читается им же:');
{
  let худ = null;
  for (const y of ГОДЫ){
    const t = P.сДатой(new Date(Date.UTC(2026, 0, 15, 12, 0)), y, 6, 29);
    const п = P.показания(t);
    /* Ровно та строка, которую карта пишет в поле даты (syncTimeInputs). */
    const текст = `${P.p2(п.dd)}.${P.p2(п.mo+1)}.${п.y}`;
    const v = P.parseDMY(текст);
    if (!v || v.y !== п.y || v.mo !== п.mo+1 || v.dd !== п.dd) худ = худ || текст;
  }
  must(худ === null, `круг не сошёлся на «${худ}»`);
  console.log(`  ${ГОДЫ.length} годов: разбор(запись(t)) вернул тот же день`);
}

/* ── Y4: враньё по-прежнему отвергается ─────────────────────────────── */
console.log('\nY4. неверное остаётся неверным:');
{
  const плохие = ["29.13.2026", "32.07.2026", "0.07.2026", "29.07.", "abc",
                  "29.07.2026x", "29..2026", "29.07.1e3"];
  for (const т of плохие) must(P.parseDMY(т) === null, `«${т}» разобрано, а не должно`);
  /* Минус не должен съедаться разделителем: на этом уже обжигались. */
  const м = P.parseDMY("29.07.-7974");
  must(м && м.y === -7974, `«29.07.-7974» разобрано как ${JSON.stringify(м)}`);
  console.log(`  ${плохие.length} негодных строк отвергнуты; минус не съеден разделителем`);
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nразбор даты: область совпадает с движком');
if (провалов) process.exit(1);
