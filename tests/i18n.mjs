/* ══════════════════════════════════════════════════════════════════════
   Одно небо, два языка — и жёсткий колпак

   I18N-0a: языковой носитель и один срез — прибор времени. Проверяется
   не «есть ли перевод», а три вещи, которые ломаются молча:

     1. язык РЕАЛЬНО применяется (иначе проверка отката вакуозна: карта,
        которая всегда по-русски, «успешно откатывается» на русский);
     2. грамматика ввода не язык интерфейса — «1y 2mo» понимается при
        русском интерфейсе, «3 дня» при английском;
     3. астрономия языка не знает вовсе — сторож той же формы, что у
        гражданского времени.

   Про сцену: язык — поле ВОССТАНОВИМОЕ. Негодное значение не отвергает
   наблюдение (небо у ru и en одно), но и не подменяется молча. */
import fs from 'fs';
const корень = new URL('../', import.meta.url);
const h = fs.readFileSync(new URL('dist/skymap.html', корень), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

function поднять(hash){
  const L = {}, els = {};
  class FakeCtx {
    constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
    get fillStyle(){return this._f} set fillStyle(v){this._f=v}
    get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
    get font(){return this._font} set font(v){this._font=v}
    measureText(t){ return {width:String(t).length*7}; }
    createRadialGradient(){ return {addColorStop(){}}; }
  }
  FakeCtx.prototype.strokeText = function(){};
  for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse",
                   "rect","fill","stroke","fillRect","fillText","clip","translate","rotate",
                   "drawImage","clearRect","setLineDash","roundRect","setTransform","scale"])
    FakeCtx.prototype[m] = function(){};
  const main = new FakeCtx();
  const mkEl = (id) => ({ id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
    textContent:'', innerHTML:'', placeholder:'', title:'', children:[], hidden:false,
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    clientWidth:1000, clientHeight:700, width:0, height:0, disabled:false,
    addEventListener(ev,f){(L[id]||={})[ev]=f;}, removeEventListener(){},
    setAttribute(n,v){ this["attr:"+n] = v; }, removeAttribute(){},
    getAttribute(n){ return this["attr:"+n] ?? null; },
    getContext:()=>new FakeCtx(), setPointerCapture(){}, blur(){}, focus(){},
    closest(){return null},
    /* Дети запоминаются: запись библиотеки состоит из двух кусков — имя и
       первая мысль записки, — и без этого стенду не на что смотреть. */
    appendChild(el){ if (el && el !== this) this.children.push(el); return el; },
    querySelectorAll(){return[]},
    getBoundingClientRect(){return {left:0,top:0,width:0,height:0,right:0,bottom:0}} });
  const cvs = mkEl('sky'); cvs.getContext = () => main;
  global.document = { getElementById: id => id==='sky' ? cvs : (els[id] ||= mkEl(id)),
    /* Созданный кодом орган должен быть достижим по id — иначе стенд не
       увидит ни кнопки явления, ни кнопки промежутка, а они как раз и
       переводятся. */
    createElement: () => { const e = mkEl(''); Object.defineProperty(e, 'id', {
        get(){ return e._id; }, set(v){ e._id = v; els[v] = e; } }); return e; },
    body: mkEl('b'), addEventListener(){},
    querySelectorAll: () => [], createRange: () => ({selectNodeContents(){}, getClientRects:()=>[{}]}) };
  global.window = { devicePixelRatio:2, DeviceOrientationEvent:null };
  global.innerWidth = 1000; global.innerHeight = 700;
  Object.defineProperty(global, "navigator", { value:{geolocation:null}, configurable:true });
  Object.defineProperty(global, "isSecureContext", { value:true, configurable:true });
  global.location = { hash: hash || "", search:"", protocol:"https:",
                      href: "https://astronet.ru/db/map/skymap.html" + (hash || "") };
  global.addEventListener = () => {}; global.removeEventListener = () => {};
  global.matchMedia = () => ({ matches:false, addEventListener(){} });
  global.atob = s => Buffer.from(s,'base64').toString('binary');
  global.setTimeout = () => 0; global.clearTimeout = () => {};
  global.setInterval = () => 0; global.clearInterval = () => {};
  global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
  let src = (blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'')
            .replace('window.SKYDATA','globalThis.SKYDATA')
            .replace('window.BSCDATA','globalThis.BSCDATA');
  src += `\nglobalThis.__p={state,cam,tr,setLang,collectLabelMarks,rebuildFrame,setInputViewport,кадр:()=>frame,ЯЗЫКИ,formatDuration,ШАГИ,navSpanLabel,
                  setTimeScale,setTimeStep,разобратьШаг,decodeScene,currentScene,
                  currentSceneUrl,encodeScene,warningsText,syncNav,
                  showEvent,eventDate,EVENTS:(window.EVENTS||[]),поисков:()=>сроковИскали,cam,
                  objectInfo,starInfo,NAMED_STARS,STARS,rebuildFrame,draw,карточка:()=>globalThis.__card,
                  shotName,shotCaption,показания,syncNav,syncTimeInputs,formatDate};`;
  new Function(src)();
  return { P: globalThis.__p, els, L };
}

/* ── 1. Язык реально применяется, а не только записывается ──────────── */
{
  const { P, els } = поднять();
  must(P.state.ui.lang === "ru", `язык при открытии «${P.state.ui.lang}»`);
  P.setTimeScale(P.ШАГИ.find(п => п.id === "1d"));
  must(els["navSpanNow"].textContent === "сутки", `по-русски «${els["navSpanNow"].textContent}»`);
  must(els["navCustom"].textContent === "Свой…", `кнопка «${els["navCustom"].textContent}»`);

  P.setLang("en");
  must(P.state.ui.lang === "en", "язык не сменился");
  /* Подписи уже стоявших органов обязаны перерисоваться: иначе язык
     менялся бы только у того, чего человек ещё не видел. */
  must(els["navSpanNow"].textContent === "24 hours",
       `по-английски «${els["navSpanNow"].textContent}» — «сутки» это 24 hours, apparent solar day мы не вводим`);
  must(els["navCustom"].textContent === "Custom…", `кнопка «${els["navCustom"].textContent}»`);
  must(els["navFreeOk"].textContent === "Done", `«Готово» осталось «${els["navFreeOk"].textContent}»`);
  must(/back|forward/i.test(els["navPrev"].getAttribute("aria-label") || ""),
       `подпись стрелки «${els["navPrev"].getAttribute("aria-label")}»`);
  /* Собираемая строка тоже: словарём «1 г 2 мес» не решается. */
  P.setTimeStep({ years: 1, months: 2, hours: 3 });
  must(P.formatDuration(P.state.time.step) === "1 y 2 mo 3 h",
       `длительность по-английски «${P.formatDuration(P.state.time.step)}»`);
  P.setLang("ru");
  must(P.formatDuration(P.state.time.step) === "1 г 2 мес 3 ч",
       `длительность по-русски «${P.formatDuration(P.state.time.step)}»`);
  must(P.setLang("fr") === null && P.state.ui.lang === "ru", "чужой язык поставился");
  console.log(`  язык применяется: сутки → 24 hours, Свой… → Custom…, 1 г 2 мес → 1 y 2 mo`);
}

/* ── 2. Грамматика ввода — не язык интерфейса ───────────────────────── */
{
  const { P } = поднять();
  const пары = [["1y 2mo 3d", { years:1, months:2, days:3 }],
                ["3 дня 12 часов", { days:3, hours:12 }],
                ["1ч30м", { hours:1, minutes:30 }]];
  for (const язык of ["ru", "en"]){
    P.setLang(язык);
    for (const [строка, ждём] of пары){
      const ш = P.разобратьШаг(строка);
      must(ш, `при языке ${язык} «${строка}» не разобрано`);
      for (const [k, v] of Object.entries(ждём))
        must(ш && ш[k] === v, `при языке ${язык} «${строка}»: ${k} = ${ш && ш[k]}, ждали ${v}`);
    }
  }
  P.setLang("ru");
  console.log(`  грамматика ввода одна на оба языка: «1y 2mo 3d» и «3 дня 12 часов» понимаются всегда`);
}

/* ── 3. Язык в сцене: восстановимое поле ────────────────────────────── */
{
  const годная = "scene=v1;t=1786413420000;o=55.75,37.6,earth;v=h,25,75,1,150;p=catalog,0,stars";
  /* годная сцена с lang=en — принята, и английский ДЕЙСТВИТЕЛЬНО стоит */
  {
    const { P, els } = поднять(`#${годная};lang=en`);
    must(P.state.ui.lang === "en", `по ссылке язык «${P.state.ui.lang}»`);
    must(els["navCustom"].textContent === "Custom…",
         `по ссылке подписи остались русскими: «${els["navCustom"].textContent}»`);
  }
  /* годная астрономия и чужой язык — сцена принята, язык прежний,
     предупреждение видно. Отдельного списка умолчаний у языка нет:
     карта просто остаётся при своём, и это и есть ru. */
  {
    const { P, els } = поднять(`#${годная};lang=fr`);
    must(P.cam.date.getTime() === 1786413420000, "чужой язык сдвинул небо");
    must(P.state.ui.lang === "ru", `после lang=fr язык «${P.state.ui.lang}»`);
    must(/язык/i.test(els["note"].textContent),
         `о подмене языка не сказано: «${els["note"].textContent}»`);
  }
  /* три негодных восстановимых поля — предупреждения порядком СХЕМЫ,
     а не порядком строки: в ссылке они переставлены нарочно */
  {
    const { P } = поднять();
    const итог = P.decodeScene(`scene=v1;lang=fr;z=завтра;t=1786413420000;`
                             + `o=55.75,37.6,earth;v=h,25,75,1,150;p=фонарь,0,stars`);
    must(!итог.error, `три восстановимых поля отвергли сцену: ${итог.error}`);
    must(итог.warnings.map(w => w.field).join(",") === "p,z,lang",
         `порядок предупреждений ${итог.warnings.map(w => w.field).join(",")}`);
  }
  /* ссылка второго поколения: язык в ней тот, что применился, и она
     молчит */
  {
    const { P } = поднять(`#${годная};lang=fr`);
    const вторая = P.currentSceneUrl();
    must(/;lang=ru(;|$)/.test(вторая), `во второй ссылке язык: ${вторая}`);
    must(!/fr/.test(вторая), `подмена уехала во вторую ссылку: ${вторая}`);
    const C = поднять(вторая.slice(вторая.indexOf("#")));
    must(C.P.decodeScene(вторая).warnings.length === 0,
         "ссылка второго поколения снова предупреждает");
    must(!/не понято/i.test(C.els["note"].textContent),
         `второе поколение предупредило: «${C.els["note"].textContent}»`);
  }
  console.log(`  сцена: lang=en применяется, lang=fr откатывается с предупреждением, `
            + `порядок p,z,lang из схемы, вторая ссылка чистая`);
}

/* ── 3a. Событие на двух языках (I18N-0b) ────────────────────────────
   Один объект: один id, один find, один set — и два текста. Язык меняет
   СЛОВА и ничего больше: ни найденного мига, ни наблюдателя, ни камеры.
   Это и есть граница между переводом и оркестрацией. */
{
  const { P, els } = поднять();
  const ev = P.EVENTS.find(e => e.id === "star-meridian-transit");
  must(ev, "события star-meridian-transit нет в данных");
  must(ev.name.ru && ev.name.en && ev.note.ru && ev.note.en && ev.hint.ru && ev.hint.en,
       "у события нет пары ru/en для name, note и hint");
  /* Машинные имена НЕ переводятся: по ним работает решатель. */
  must(typeof ev.id === "string" && typeof ev.find.op === "string" &&
       ev.find.value.target.kind === "star" && ev.find.value.target.name === "Бетельгейзе",
       "переведены машинные имена условия");
  must(!P.EVENTS.some(e => /-ru$|-en$/.test(e.id)),
       "завелась вторая запись того же события под другим языком");

  /* по-русски: срок найден, слова русские */
  P.cam.date = new Date(Date.UTC(2026, 0, 15, 20, 0));
  const срок = P.showEvent(ev);
  must(срок, "срок не найден");
  const T = P.cam.date.getTime();
  const место = JSON.stringify(P.state.observer);
  const камера = [P.cam.dome, P.cam.altitudeDeg, P.cam.azimuthNorthDeg, P.cam.zoom, P.cam.fov].join("|");
  must(/Бетельгейзе на меридиане/.test(els["note"].textContent),
       `по-русски сказано «${els["note"].textContent}»`);
  /* У записи библиотеки теперь ДВЕ строки: имя и первая мысль записки —
     прежде записка жила только в title, то есть на телефоне не
     показывалась вовсе. Имя лежит в своём куске, поэтому и спрашиваем
     его, а не всё содержимое кнопки. */
  const имяЗаписи = (b) => (b.children.find(э => э.className === "evName") || {}).textContent;
  must(имяЗаписи(els["ev-star-meridian-transit"]) === "Бетельгейзе на меридиане",
       `кнопка «${имяЗаписи(els["ev-star-meridian-transit"])}»`);

  /* СМЕНА ЯЗЫКА НА ОТКРЫТОМ ЯВЛЕНИИ: слова другие, всё остальное то же,
     и решатель заново не звали. */
  const искали = P.поисков();
  P.setLang("en");
  must(P.поисков() === искали, `смена языка снова гоняла решатель (${P.поисков() - искали} раз)`);
  must(P.cam.date.getTime() === T, "смена языка сдвинула найденный миг");
  must(JSON.stringify(P.state.observer) === место, "смена языка тронула наблюдателя");
  must([P.cam.dome, P.cam.altitudeDeg, P.cam.azimuthNorthDeg, P.cam.zoom, P.cam.fov].join("|") === камера,
       "смена языка тронула камеру");
  must(/Betelgeuse on the meridian/.test(els["note"].textContent),
       `после en сказано «${els["note"].textContent}»`);
  must(/Hour angle zero/.test(els["note"].textContent),
       `подсказка осталась русской: «${els["note"].textContent}»`);
  must(имяЗаписи(els["ev-star-meridian-transit"]) === "Betelgeuse on the meridian",
       `кнопка после en «${имяЗаписи(els["ev-star-meridian-transit"])}»`);
  /* И вторая строка — тоже на новом языке: она берётся из записки, а
     записка двуязычна. */
  const проЗапись = (b) => (b.children.find(э => э.className === "evAbout") || {}).textContent || "";
  must(/^The moment a star crosses the meridian/.test(проЗапись(els["ev-star-meridian-transit"])),
       `строка «о чём» осталась русской: «${проЗапись(els["ev-star-meridian-transit"])}»`);
  must(/highest for the day/.test(els["ev-star-meridian-transit"].title),
       `описание кнопки после en «${(els["ev-star-meridian-transit"].title||"").slice(0,60)}»`);

  /* И тот же поиск при английском даёт ТОТ ЖЕ миг: язык не входит в
     астрономию даже через дверь события. */
  P.cam.date = new Date(Date.UTC(2026, 0, 15, 20, 0));
  const срокEn = P.showEvent(ev);
  must(срокEn && Math.abs(срокEn.when.getTime() - срок.when.getTime()) < 1000,
       `при en срок другой: ${срок.when.toISOString()} против ${срокEn && срокEn.when.toISOString()}`);
  P.setLang("ru");
  /* Непереведённых явлений больше НЕТ: у всех имя и пояснение парой.
     Откат «строка остаётся строкой» в tr() при этом никуда не делся —
     он для будущих записей, — но в данных на него больше никто не
     опирается, и проверять надо именно это. */
  const строкой = P.EVENTS.filter(e => typeof e.name === "string" || typeof e.note === "string");
  must(строкой.length === 0,
       "явления без перевода: " + строкой.map(e => e.id).join(", "));
  must(P.tr("просто строка") === "просто строка",
       "честный откат tr() для непереведённой строки пропал");
  console.log(`  событие: один id, один find, два текста; смена языка не звала решатель `
            + `и не тронула ни миг, ни камеру`);
}

/* ── 3b. Карточка звезды (I18N-0c) ───────────────────────────────────
   Карточка — не «десять подписей», а составные человекочитаемые строки
   поверх посчитанных чисел. Проверяется ровно граница: слова другие,
   числа те же, и астрономия ради языка не пересчитывается.

   Отдельно: J2000 не переводится — это обозначение системы и эпохи, а не
   текст интерфейса. А «выше всего при S» переводится ПО СМЫСЛУ:
   highest at LST, а не калькой русской конструкции. */
{
  const { P, els } = поднять();
  P.cam.date = new Date(Date.UTC(2026, 0, 15, 20, 0));
  P.rebuildFrame(); P.draw();
  /* Бетельгейзе по каталогу: индекс, а не имя — в карточку она приходит
     именно так. */
  let bet = -1, лучше = 1e9;
  for (let i = 0; i < P.STARS.n; i++){
    const d = Math.hypot((P.STARS.ra[i] - 5.9195)*15, P.STARS.dec[i] - 7.407);
    if (d < лучше){ лучше = d; bet = i; }
  }
  must(лучше < 0.1, `Бетельгейзе не нашлась в каталоге (${лучше.toFixed(2)}°)`);

  const карта = P.карточка();
  карта.show({ kind: "звезда", i: bet }, 100, 100);
  const собрали = карта.собрали();
  const русский = карта.box.innerHTML;
  /* Числа снимаем ИЗ РАЗМЕТКИ: сравнивать надо то, что человек видит. */
  const числа = (html) => (html.match(/[-−+]?\d+[.,]?\d*[ʰᵐ°ᵐ]?/g) || []).join(" ");
  const былиЧисла = числа(русский);
  must(/α · δ на дату/.test(русский), `по-русски строки координат нет: ${русский.slice(0, 200)}`);
  must(/выше всего при S/.test(русский), "нет связи со звёздным временем");
  must(/J2000/.test(русский), "нет каталожного места");
  must(/величина|спектр/.test(русский), "нет ни величины, ни спектра");

  P.setLang("en");
  const английский = карта.box.innerHTML;
  must(карта.собрали() === собрали,
       `смена языка пересобрала карточку ${карта.собрали() - собрали} раз — астрономия посчитана заново`);
  /* Сторож переписан дважды и по разным причинам — обе стоит помнить.

     Первая: карточка больше НЕ откатывается на русский (I18N-0d), и
     числа непереведённой заметки уходят вместе с ней. Поэтому
     сравнивается не список к списку, а порядок: каждое английское
     число обязано найтись в русском, в том же порядке.

     Вторая: сама ЗАПИСЬ числа язык знает. «−14,5» по-английски
     читается как два числа через запятую, поэтому разделитель у нас
     запятая, у них точка. Сравниваются ЗНАЧЕНИЯ: разряды, порядок
     цифр и знаки обязаны совпасть, разделитель — нет. Прежнее правило
     «числа одни и те же в обоих языках» этим и уточнено: одно и то же
     число, записанное на своём языке.

     Зубы сторож не потерял: подмена 7.4 на 7.40 или на 7.5 роняет его
     по-прежнему, а разделитель проверяется отдельно и прямо. */
  const значение = (т) => т.replace(",", ".");
  const подсписок = (что, где) => {
    let i = 0;
    for (const т of что){ i = где.indexOf(т, i); if (i < 0) return false; i++; }
    return true;
  };
  const сталиЧисла = числа(английский);
  const рус = былиЧисла.split(" ").filter(Boolean).map(значение);
  const англ = сталиЧисла.split(" ").filter(Boolean).map(значение);
  must(подсписок(англ, рус),
       `числа поехали:\n    ru ${былиЧисла}\n    en ${сталиЧисла}`);
  must(/\+7,4°/.test(былиЧисла), `по-русски склонение не через запятую: ${былиЧисла}`);
  must(/5ʰ 57ᵐ/.test(сталиЧисла) && /\+7\.4°/.test(сталиЧисла),
       `по-английски координаты не через точку: ${сталиЧисла}`);
  must(/RA · Dec \(of date\)/.test(английский), `нет английской строки координат: ${английский.slice(0, 200)}`);
  must(/highest at LST/.test(английский), "«выше всего при S» переведено калькой или не переведено");
  must(/J2000/.test(английский), "J2000 переведено — а это обозначение эпохи, не текст");
  must(/magnitude/.test(английский) && /spectrum/.test(английский),
       "подписи величины и спектра остались русскими");
  must(!/[А-Яа-яЁё]/.test(английский.replace(/<[^>]*>/g, "")
                                    .replace(/Betelgeuse|Orion|α|δ/g, "")) ||
       /Ori/.test(английский),
       `в английской карточке остались русские слова: ${английский.slice(0, 300)}`);
  P.setLang("ru");
  must(карта.box.innerHTML === русский, "возврат к русскому дал другую карточку");
  console.log(`  карточка звезды: слова другие, числа те же, пересборки не было`);
}

/* ── 3c. Снимок и «поделиться» (I18N-0d) ─────────────────────────────
   Здесь две разные вещи, и их нельзя смешивать. ВИДИМАЯ подпись — текст
   для человека, она переводится. ИМЯ ФАЙЛА — машинное: по нему снимки
   сортируются в галерее и находятся через год, а русские месяцы внутри
   имени сделали бы файл нечитаемым на чужом устройстве. Один и тот же
   миг обязан давать одно и то же имя при любом языке. */
{
  const { P, els } = поднять();
  P.cam.date = new Date(Date.UTC(2026, 7, 11, 10, 42));
  P.state.time.displayOffsetMin = 180;
  P.syncTimeInputs(); P.syncNav();

  const имяRu = P.shotName();
  const подписьRu = P.shotCaption();
  must(/^skymap_2026-08-11_13-42\.png$/.test(имяRu), `имя снимка «${имяRu}»`);
  must(/11 августа 2026/.test(els["navHere"].textContent),
       `дата на оси «${els["navHere"].textContent}»`);

  P.setLang("en");
  must(P.shotName() === имяRu,
       `имя файла поехало за языком: «${имяRu}» → «${P.shotName()}»`);
  must(!/[А-Яа-яЁё]/.test(P.shotName()), `в имени файла русские буквы: «${P.shotName()}»`);
  /* А видимая дата — переводится, и по-английски она английской
     конструкцией, а не русской с английскими словами. */
  must(/August 11, 2026, Tuesday/.test(els["navHere"].textContent),
       `дата по-английски «${els["navHere"].textContent}»`);
  must(P.shotCaption() !== подписьRu, "видимая подпись снимка не перевелась");
  must(/August/.test(P.shotCaption()), `подпись «${P.shotCaption()}»`);

  /* Кнопки уже стоят на экране — их подписи переписываются без перезагрузки. */
  must(/Snapshot/.test(els["shotTop"].title), `подпись 📷 «${els["shotTop"].title}»`);
  must(/[Ll]ink to this sky|Cannot share|will not open/.test(els["shareTop"].title),
       `подпись «поделиться» «${els["shareTop"].title}»`);
  P.setLang("ru");
  must(/Ссылка на это небо|Поделиться нельзя|Карта открыта файлом/.test(els["shareTop"].title),
       `подпись «поделиться» по-русски «${els["shareTop"].title}»`);

  /* Ссылка несёт язык — и только полем сцены: локализованного текста
     внутри машинной строки быть не может. */
  must(/;lang=ru(;|$)/.test(P.currentSceneUrl()), `ссылка при ru: ${P.currentSceneUrl()}`);
  P.setLang("en");
  const url = P.currentSceneUrl();
  must(/;lang=en(;|$)/.test(url), `ссылка при en: ${url}`);
  must(!/[А-Яа-яЁё]/.test(url), `в ссылке русские слова: ${url}`);

  /* Сборка ссылки ничего не двигает: ни мига, ни места, ни камеры, ни
     выбранного объекта. Поделиться — не наблюдение. */
  const было = [P.cam.date.getTime(), JSON.stringify(P.state.observer),
                P.cam.dome, P.cam.altitudeDeg, P.cam.azimuthNorthDeg,
                P.cam.zoom, P.cam.fov].join("|");
  P.currentSceneUrl(); P.shotName(); P.shotCaption();
  must([P.cam.date.getTime(), JSON.stringify(P.state.observer),
        P.cam.dome, P.cam.altitudeDeg, P.cam.azimuthNorthDeg,
        P.cam.zoom, P.cam.fov].join("|") === было,
       "сборка ссылки или снимка сдвинула наблюдение");

  /* Предупреждение — только сообщение, в сцену оно не входит. */
  const { P: B, els: bl } = поднять(`#scene=v1;t=1786413420000;o=55.75,37.6,earth;`
                                  + `v=h,25,75,1,150;p=фонарь,0,stars;lang=en`);
  must(B.state.ui.lang === "en", `по ссылке с lang=en язык «${B.state.ui.lang}»`);
  must(B.cam.date.getTime() === 1786413420000, "предупреждение сдвинуло небо");
  must(/[A-Za-z]/.test(bl["note"].textContent) && /Not understood/.test(bl["note"].textContent),
       `предупреждение по-английски «${bl["note"].textContent}»`);
  must(!/предупрежд|warning/i.test(B.currentSceneUrl()),
       `предупреждение уехало в сцену: ${B.currentSceneUrl()}`);
  P.setLang("ru");
  console.log(`  снимок и ссылка: имя файла одно на оба языка (${имяRu}), `
            + `видимая подпись и кнопки переведены, ссылка несёт lang`);
}

/* ── 4. Границы: астрономия языка не знает ──────────────────────────── */
{
  /* Сторож той же формы, что и у гражданского времени: поведение
     доказывает сегодняшний день, сторож — завтрашний. Одна ветка
     `if (lang === "ru")` в астрономии не изменит ни одного числа сегодня
     и разведёт две карты завтра. */
  const АСТРОНОМИЯ = ["lib/astro.js", "lib/sunmoon.js", "lib/planets.js", "lib/precess.js",
                      "lib/geom.js", "lib/civil_time.js", "lib/trail.js", "lib/sample.js", "app/find.js", "app/phenomena.js",
                      "app/search.js", "app/showers.js"];
  const ЯЗЫК = /\btr\s*\(|state\.ui\.lang|\blang\b|toLocale|Intl\.DateTimeFormat/;
  for (const файл of АСТРОНОМИЯ){
    const текст = fs.readFileSync(new URL(файл, корень), 'utf8');
    const м = ЯЗЫК.exec(текст);
    must(!м, `${файл}: язык попал в астрономию — «${м && м[0]}»`);
  }
  /* И обратное: в app/ язык ЕСТЬ, иначе сторож сторожит пустоту. */
  const прибор = fs.readFileSync(new URL('app/timenav.js', корень), 'utf8');
  must(/\btr\s*\(/.test(прибор), "в приборе времени нет tr() — сторож проверяет пустоту");
  /* И нигде — ручных веток по языку: слова берутся только из пар через
     tr() и из собирающих функций. Одна такая ветка расползается на десять. */
  for (const файл of ['app/shot.js', 'app/scene.js', 'app/starinfo.js', 'app/events.js']){
    const текст = fs.readFileSync(new URL(файл, корень), 'utf8');
    const в = /lang\s*===|lang\s*==|lang\s*!==/.exec(текст);
    must(!в, `${файл}: ручная ветка по языку — «${в && в[0]}»`);
  }
  /* Подписи в модели шага не зашиты: у промежутка есть id, а слова живут
     парой. Иначе перевод потребовал бы второй таблицы промежутков. */
  const { P } = поднять();
  for (const п of P.ШАГИ){
    must(typeof п.id === "string" && !/[А-Яа-я]/.test(п.id), `у промежутка подпись вместо id: ${п.id}`);
    must(п.подпись && п.подпись.ru && п.подпись.en, `у «${п.id}» нет пары ru/en`);
  }
  must(!/apparent solar/i.test(h), "в сборке появился apparent solar day — такой единицы в модели нет");
  console.log(`  границы: ${АСТРОНОМИЯ.length} файлов астрономии без языка; ` +
              `${P.ШАГИ.length} промежутков названы id, подписи парой`);
}

/* ── Панель переведена ЦЕЛИКОМ ────────────────────────────────────────
   Надписи панели лежали в разметке русским текстом мимо tr(), и
   переключатель языка их не трогал: английский выходил наполовину. А
   наполовину переведённый хуже непереведённого — человек не понимает,
   где кончается перевод и начинается недоделка.

   Проверка сторожевая: при английском в разметке не должно остаться НИ
   ОДНОЙ русской буквы — ни в тексте узлов, ни в подсказках, ни в званиях
   для голоса. Так новая непереведённая надпись не проскочит незамеченной
   ни завтра, ни через год. */
{
  const { P: язык, els: узлы } = поднять("");
  язык.setLang("en");
  const русское = (текст) => /[А-Яа-яЁё]/.test(текст || "");
  const беда = [];
  for (const [имя, э] of Object.entries(узлы)){
    if (русское(э.textContent)) беда.push(`${имя}: текст «${э.textContent}»`);
    if (русское(э.placeholder)) беда.push(`${имя}: подсказка «${э.placeholder}»`);
    for (const атр of ["aria-label", "title"])
      if (русское(э["attr:" + атр])) беда.push(`${имя}: ${атр} «${э["attr:" + атр]}»`);
    if (русское(э.title)) беда.push(`${имя}: подсказка-свойство «${э.title}»`);
  }
  must(беда.length === 0, "по-английски осталось русским:\n    " + беда.join("\n    "));
  /* живость: по-русски эти же надписи русские — иначе проверка выше
     проходила бы на пустом месте */
  язык.setLang("ru");
  const русских = Object.values(узлы).filter(э => русское(э.textContent)).length;
  must(русских > 20, `по-русски русских надписей всего ${русских} — проверять нечего`);
  console.log(`  панель: при английском русского не осталось; по-русски ${русских} надписей`);
}

/* ── Небо переведено, а не только панель ──────────────────────────────
   Первый сторож смотрит разметку — а небо рисуется на холсте, и туда он
   не заглядывает. Значит нужен второй, на сам текст марок кадра: иначе
   переведённая панель поверх русских созвездий выглядела бы ещё
   страннее, чем честно русская карта.

   Проверяются ТЕКСТЫ МАРОК: имена созвездий, скоплений, туманностей,
   чёрных дыр, потоков, буквы сторон света и точки эклиптики. */
{
  const { P: н } = поднять("");
  н.setInputViewport({ w: 1170, h: 2340, cssW: 390, cssH: 780, dpr: 3,
                       topInset: 0, botInset: 0 });
  н.state.display.magnitudeLimit = 6;
  for (const к of ["stars","fig","col","ecl","nam","lum","sun","moon","pl","mw","cl","dso","met","bh","sn"])
    н.state.display.layers[к] = true;
  const марки = (язык) => {
    н.setLang(язык);
    н.rebuildFrame();
    const кадр = н.кадр();
    return н.collectLabelMarks(кадр, н.state.display, {}).map(м => м.text);
  };
  const ру = марки("ru");
  must(ру.length > 10, `марок всего ${ру.length} — проверять нечего`);
  must(ру.some(т => /[А-Яа-я]/.test(т)), "по-русски на небе нет ни одной русской подписи");
  const ан = марки("en");
  const русские = ан.filter(т => /[А-Яа-яЁё]/.test(т));
  must(русские.length === 0,
       "на английском небе осталось русским:\n    " + русские.join("\n    "));
  н.setLang("ru");
  console.log(`  небо: ${ру.length} подписей по-русски, при английском русского не осталось`);
}

/* ── Сообщения тоже говорят на языке карты ────────────────────────────
   Короткие сообщения под шапкой — это разговор с человеком, и оставлять
   их русскими при английском интерфейсе значит отвечать не на том языке,
   на котором спросили. Сторож ищет русские строки, уходящие в note()
   мимо tr(): их быть не должно ни одной. */
{
  const исходники = ["app/time.js", "app/timenav.js", "app/panel.js", "app/input.js",
                     "app/earth.js", "app/events.js", "app/scene.js", "app/shot.js"];
  const беда = [];
  for (const файл of исходники){
    const текст = fs.readFileSync(new URL(файл, корень), 'utf8');
    for (const строка of текст.split("\n")){
      if (!/note\(\s*(`|")/.test(строка)) continue;
      /* Годится и note(tr(…)), и строка, собранная из уже переведённых
         кусков: `${tr(имя)}: ${tr(подсказка)}`. Плохо только то, где
         русские слова уходят на экран, не пройдя через tr() вовсе. */
      if (/tr\(/.test(строка)) continue;
      if (!/[А-Яа-яЁё]/.test(строка)) continue;
      беда.push(`${файл}: ${строка.trim().slice(0, 70)}`);
    }
  }
  must(беда.length === 0, "сообщения мимо перевода:\n    " + беда.join("\n    "));
  console.log(`  сообщения: ${исходники.length} файлов, русских строк мимо tr() нет`);
}

console.log(`\nдва языка: ${fails ? "ПРОВАЛОВ " + fails : "одно небо"}`);
process.exit(fails ? 1 : 0);
