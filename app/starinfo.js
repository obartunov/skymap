/* Дверь для стендов объявлена ЗДЕСЬ, а не в time.js: карточка живёт в
   этом файле, и объявление в другом попадало бы во временную мёртвую
   зону — сборка склеивает файлы в одну область, и порядок исполнения
   решает. */
let показатьКарточку = () => {};
let обновитьЗакреплённуюКарточку = () => {};
let карточкаМодель = () => null;
let закрепитьКарточку = () => null;
/* Имя тела парой языков — одной дверью для всех, кто о теле говорит.
   Планеты берутся из того же списка, каким карта подписывает их на небе
   (PLANET_IDS/PLANET_NAMES в lib/planets.js), Солнце, Луна и Земля
   названы здесь: у них своего списка нет. */
/* Родительный падеж для заголовка «След кого»: список короткий и
   закрытый — восемь тел, — поэтому таблица честнее правил. */
function падеж(имя){
  return { "Солнце": "Солнца", "Луна": "Луны", "Земля": "Земли",
           "Меркурий": "Меркурия", "Венера": "Венеры", "Марс": "Марса",
           "Юпитер": "Юпитера", "Сатурн": "Сатурна", "Уран": "Урана",
           "Нептун": "Нептуна", "тело": "тела" }[имя] || имя;
}
function ИМЯ_ТЕЛА(id){
  const i = (typeof PLANET_IDS !== "undefined") ? PLANET_IDS.indexOf(id) : -1;
  if (i >= 0) return PLANET_NAMES[i];
  return { sun:   { ru: "Солнце", en: "the Sun" },
           moon:  { ru: "Луна",   en: "the Moon" },
           earth: { ru: "Земля",  en: "the Earth" } }[id]
      || { ru: "тело", en: "the body" };
}
/* Метаданные звёзд из BSC5 — распаковка data/bsc.js и сборка карточки.
   Соответствие с STARS по индексу: и то и другое — один и тот же
   каталог, доказательство тождества в tools/bsc_check.py. */

const GREEK = ["α","β","γ","δ","ε","ζ","η","θ","ι","κ","λ","μ",
               "ν","ξ","ο","π","ρ","σ","τ","υ","φ","χ","ψ","ω"];
const SUP   = ["","¹","²","³","⁴","⁵","⁶","⁷","⁸","⁹"];
/* Цвет по спектральному классу — человеку, а не машине: сам класс (O, B,
   A…) остаётся как есть, переводится только слово. */
const СПЕКТР_ЦВЕТ = {
  O: { ru: "голубая",      en: "blue" },
  B: { ru: "бело-голубая", en: "blue-white" },
  A: { ru: "белая",        en: "white" },
  F: { ru: "желто-белая",  en: "yellow-white" },
  G: { ru: "желтая",       en: "yellow" },
  K: { ru: "оранжевая",    en: "orange" },
  M: { ru: "красная",      en: "red" },
};

const BSC = (()=>{
  /* без префикса, как читается SKYDATA: в браузере window.BSCDATA и есть
     глобальная переменная, а стенды подменяют присваивание на globalThis */
  const D = typeof BSCDATA === "undefined" ? null : BSCDATA;
  if (!D) return null;
  const raw = k => b64(D[k]);
  /* HR: зигзаг-варинт по разностям — порядок bs.bin почти возрастающий */
  const hb = new Uint8Array(raw("hr").buffer);
  const hr = new Uint16Array(STARS.n);
  for (let p=0, i=0, acc=0, sh=0, prev=0; p<hb.length; p++){
    acc |= (hb[p] & 0x7f) << sh;
    if (hb[p] & 0x80){ sh += 7; continue; }
    prev += (acc >>> 1) ^ -(acc & 1);
    hr[i++] = prev; acc = 0; sh = 0;
  }
  const spv = raw("sp"), sp = new Uint16Array(STARS.n);
  for (let i=0;i<STARS.n;i++) sp[i] = spv.getUint16(i*2, true);
  const spTab = new TextDecoder().decode(new Uint8Array(raw("spTab").buffer)).split("\n");
  /* обозначения и параллаксы лежат разрежённо: они есть у трети звёзд */
  const nv = raw("name"), names = new Map();
  for (let k=0, n=nv.getUint16(0,true); k<n; k++){
    const o = 2 + 5*k, i = nv.getUint16(o,true), pk = nv.getUint16(o+2,true);
    names.set(i, {bay: pk & 31, sup: (pk>>5) & 15, cns: pk>>9, flam: nv.getUint8(o+4)});
  }
  /* собственные движения: разрежённо в файле, плотно в памяти — так
     цикл отрисовки читает массив, а не ищет по таблице */
  const pmr = new Float32Array(STARS.n), pmd = new Float32Array(STARS.n);
  const mv = raw("pm");
  for (let k=0, n=mv.getUint16(0,true); k<n; k++){
    const o = 2 + 6*k, i = mv.getUint16(o,true);
    pmr[i] = mv.getInt16(o+2,true)/1000;      // мю_альфа·cos(дельта), "/год
    pmd[i] = mv.getInt16(o+4,true)/1000;      // мю_дельта, "/год
  }
  const pv = raw("plx"), plx = new Map();
  for (let k=0, n=pv.getUint16(0,true); k<n; k++)
    plx.set(pv.getUint16(2+4*k,true), pv.getUint16(4+4*k,true));
  const fb = new Uint8Array(raw("flags").buffer);
  return {hr, sp, spTab, names, plx, pmr, pmd,
          flag: i => (fb[i>>2] >> (2*(i&3))) & 3,
          cns: D.cns.split(","), cnsRu: D.cnsRu.split(","),
          cnsLat: D.cnsLat.split(",")};
})();

/* Поправки к BSC по индексу звезды. Величина, если задана, подменяет
   каталожную сразу при загрузке: она решает, рисуется звезда или нет.
   Каталожную запоминаем — карточка показывает обе. */
const AMENDED = (()=>{
  const m = new Map();
  if (!BSC || typeof AMEND === "undefined") return m;
  const byHr = new Map();
  for (let i=0;i<STARS.n;i++) byHr.set(BSC.hr[i], i);
  for (const a of AMEND){
    const i = byHr.get(a[1]);
    if (i === undefined) continue;
    const rec = {name:a[0], mag:a[2], note:a[3], src:a[4], year:a[5], url:a[6],
                 bscMag: STARS.mag[i]};
    if (a[2]) STARS.mag[i] = a[2];
    m.set(i, rec);
  }
  return m;
})();

/* Народные названия: по коду созвездия, по HR звезды, по обозначению
   скопления. Показываются в карточке отдельной строкой. */
const FOLK_CNS = new Map(), FOLK_STAR = new Map(), FOLK_CL = new Map();
if (typeof FOLK !== "undefined") for (const f of FOLK){
  const rec = {trad:f[0], name:f[3], mean:f[4], note:f[5], src:f[6], year:f[7], url:f[8]};
  if (f[1] === "созвездие") FOLK_CNS.set(f[2], rec);
  else if (f[1] === "звезда") FOLK_STAR.set(f[2], rec);
  else if (f[1] === "скопление") FOLK_CL.set(f[2], rec);
}
/* «Долан бурхн · Семь будд», а если калмыцкое написание не сообщено —
   один перевод, без выдумывания слова */
function folkLabel(f){
  return f.name ? (f.mean ? `${f.name} · ${f.mean}` : f.name) : f.mean;
}

/* Народные заметки по индексу звезды: одна заметка может висеть на
   нескольких звёздах — у пары Мицар и Алькор она общая. */
const LORE_BY_STAR = (()=>{
  const m = new Map();
  if (!BSC || typeof LORE === "undefined") return m;
  const byHr = new Map();
  for (let i=0;i<STARS.n;i++) byHr.set(BSC.hr[i], i);
  for (const l of LORE){
    for (const hr of (Array.isArray(l[1]) ? l[1] : [l[1]])){
      const i = byHr.get(hr);
      if (i !== undefined) m.set(i, {note:l[2], src:l[3], year:l[4], url:l[5]});
    }
  }
  return m;
})();

/* ── Слова карточки ───────────────────────────────────────────────────
   Строки карточки хранятся ПАРАМИ и переводятся при печати: смена
   языка перерисовывает карточку из тех же строк, и разрешённое заранее
   слово застряло бы в прежнем языке.

   слить — склейка пары из кусков: часть может быть строкой (число,
   обозначение, знак градуса) или парой.

   дробь — десятичный разделитель. Само ЧИСЛО языка не знает: его
   считает астрономия, и оно одно на оба языка. А вот запись числа
   язык знает: «−14,5» по-английски читается как перечисление двух
   чисел, а не как одно. Поэтому меняется ровно разделитель, и только
   он: разряды, порядок цифр и знаки остаются теми же. */
function слить(...части){
  const бок = (я) => части.map(ч => (ч && typeof ч === "object") ? (ч[я] ?? ч.ru ?? "") : String(ч)).join("");
  return { ru: бок("ru"), en: бок("en") };
}
/* Строка созвездия для точки: русское имя, латинское и народное. */
/* Координаты объекта — прямое восхождение и склонение. Без них по карте
   не ответить на вопрос «когда он будет выше всего»: для этого нужно
   сравнить α со звёздным временем S из шапки. Склонение отвечает на
   второй вопрос — насколько высоко он вообще поднимается с этой широты.
   Координаты каталожные (эпоха J2000), кроме звёзд: у тех берутся на
   эпоху кадра, потому что собственные движения карта считает. */
function fmtRA(raH){
  const ч = Math.floor(raH), м = Math.round((raH - ч)*60);
  const цч = м === 60 ? ч + 1 : ч, цм = м === 60 ? 0 : м;
  return `${цч}ʰ${String(цм).padStart(2, "0")}ᵐ`;
}
function дробь(x, знаков){
  const s = Number(x).toFixed(знаков);
  return { ru: s.replace(".", ","), en: s };
}
function fmtDec(decDeg){
  return слить((decDeg >= 0 ? "+" : "−"), дробь(Math.abs(decDeg), 1), "°");
}
/* Строка координат. Числа языка не знают: их считает астрономия, и они
   одни и те же в обоих языках. Переводится ТОЛЬКО обрамление — и по
   смыслу, а не калькой: «выше всего при S» это «highest at LST», а не
   пословный перевод русской конструкции. */
function координатыRow(raH, decDeg){
  return { k: { ru: "α · δ", en: "RA · Dec" },
           v: слить(fmtRA(raH), " · ", fmtDec(decDeg)),
           v2: { ru: `выше всего при S ${fmtRA(raH)}`,
                 en: `highest at LST ${fmtRA(raH)}` } };
}

function constelRow(raH, decDeg){
  const code = constellationAt(raH, decDeg);
  const k = BSC ? BSC.cns.indexOf(code) : -1;
  const ru = k >= 0 ? BSC.cnsRu[k] : code, lat = k >= 0 ? BSC.cnsLat[k] : code;
  const f = FOLK_CNS.get(ru);
  /* По-английски — латинское имя, и только оно: русских имён созвездий в
     каталоге два (русское и латинское), английских нет вовсе, и выдумывать
     их здесь нельзя. Латинское — то, под которым созвездие значится у IAU. */
  return {k: { ru: "созвездие", en: "constellation" },
          v: { ru: `${ru} · ${lat}`, en: lat }, v2: f ? folkLabel(f) : ""};
}

/* Обозначение звезды: «α CMa» либо «9 CMa», иначе «HR 2491».
   Родительный падеж не строим — русское имя идёт отдельной строкой. */
function starLabel(i){
  const n = BSC && BSC.names.get(i);
  if (n && n.cns){
    const code = BSC.cns[n.cns-1];
    if (n.bay) return GREEK[n.bay-1] + SUP[n.sup] + " " + code;
    if (n.flam) return n.flam + " " + code;
  }
  return BSC ? "HR " + BSC.hr[i] : "";
}

/* Строки карточки для звезды с индексом i. */
function starInfo(i){
  const out = [];
  const named = NAMED_BY_STAR.get(i);
  const label = starLabel(i);
  /* Имя звезды в каталоге парой: русское первым, международное вторым.
     По-английски оно и есть заголовок, и повторять его второй строкой
     незачем — там остаётся одно обозначение. */
  out.push({head: named ? { ru: named[0], en: named[1] || named[0] } : label,
            sub: named ? { ru: label + " · " + named[1], en: label } : ""});
  if (!BSC) return out;
  const n = BSC.names.get(i);
  /* Созвездие берётся из границ, а не из обозначения: обозначение есть
     лишь у трети звёзд, и у остальных строки созвездия не было вовсе.
     К тому же обозначение может расходиться с положением — ро Орла
     собственным движением ушла в Дельфина, оставшись «ро Орла».
     Русское имя и латинское — то, под которым созвездие значится у IAU
     и стоит в обозначении. Народное имя идёт второй строкой той же
     ячейки: отдельной строкой оно спорило бы с собственным именем
     объекта, у которого пометка та же. */
  /* координаты на эпоху кадра: скрытого шага «обновить движения» нет */
  const лет = frame.time.yearsFromJ2000;
  out.push(constelRow(starRAAt(i, лет), starDecAt(i, лет)));
  /* Координаты НА ДАТУ: именно с ними сравнивают звёздное время, и
     именно их использует поиск сроков. Каталожные J2000 идут второй
     строкой той же ячейки — они постоянны и потому годятся для сверки с
     каталогами, но кульминация считается не по ним. */
  {
    const нд = j2000ToOfDate(starRAAt(i, лет), starDecAt(i, лет), frame.precession.jd);
    const стр = координатыRow(нд.ra, нд.dec);
    стр.k = { ru: "α · δ на дату", en: "RA · Dec (of date)" };
    /* Второй строкой — ИСХОДНОЕ каталожное место, без собственного
       движения и без прецессии. Прежде тут стояли starRAAt/starDecAt,
       то есть каталог с уже приложенным движением к эпохе, — среднее
       состояние, которое называлось J2000 и им не было. Человеку нужны
       два конца цепочки, а не её середина:

         каталог J2000 → собственное движение → прецессия → α, δ даты  */
    /* J2000 не переводится: это обозначение системы и эпохи, а не текст
       интерфейса. Переводится только слово вокруг него. */
    const каталог = слить(`J2000: ${fmtRA(STARS.ra[i])} · `, fmtDec(STARS.dec[i]));
    стр.v2 = слить({ ru: `выше всего при S ${fmtRA(нд.ra)} · `,
                     en: `highest at LST ${fmtRA(нд.ra)} · ` }, каталог);
    out.push(стр);
  }
  const own = NAMED_BY_STAR.get(i);
  const fh = own && FOLK_STAR.get(own[0]);
  if (fh) out.push({k: fh.trad, v: folkLabel(fh)});
  out.push({k: { ru: "величина", en: "magnitude" }, v: STARS.mag[i].toFixed(1) + "\u1D50"});
  const sp = BSC.spTab[BSC.sp[i]];
  if (sp){
    const cl = СПЕКТР_ЦВЕТ[sp[0]];
    out.push({k: { ru: "спектр", en: "spectrum" },
              v: cl ? { ru: `${sp} · ${cl.ru}`, en: `${sp} · ${cl.en}` } : sp});
  }
  const p = BSC.plx.get(i);
  if (p){
    /* параллакс в BSC догиппарховский: у далёких звёзд ошибка сравнима
       с величиной, поэтому за 25 mas расстояние даём округлённо */
    const ly = 3261.6/p;
    const число = (ly < 100 ? ly.toFixed(1)
                            : Math.round(ly/(ly<1000?10:100))*(ly<1000?10:100));
    out.push({k: { ru: "расстояние", en: "distance" },
              v: { ru: `${число} св. лет${p < 25 ? " (грубо)" : ""}`,
                   en: `${число} light years${p < 25 ? " (rough)" : ""}` }});
  }
  const f = BSC.flag(i);
  const am = AMENDED.get(i);
  if ((f & 1) || (am && am.mag === 0))
    out.push({k:"", v: { ru: "кратная", en: "multiple" }});
  if (f & 2) out.push({k:"", v: { ru: "переменная", en: "variable" }});
  out.push({k:"HR", v: String(BSC.hr[i])});
  if (am){
    if (am.mag) out.push({k: { ru: "в BSC", en: "in BSC" },
                          v: am.bscMag.toFixed(1) + "\u1D50"});
    out.push({note: am.note, src: am.src, year: am.year, url: am.url});
  }
  const lore = LORE_BY_STAR.get(i);
  if (lore) out.push({note: lore.note, src: lore.src, year: lore.year, url: lore.url});
  const code = constellationAt(starRAAt(i, лет), starDecAt(i, лет));
  const ki = BSC ? BSC.cns.indexOf(code) : -1;
  const fn = fh || (ki >= 0 && FOLK_CNS.get(BSC.cnsRu[ki]));
  if (fn) out.push({note: fn.note, src: fn.src, year: fn.year, url: fn.url});
  return out;
}

/* Именованные звёзды пришиваются к индексу каталога один раз: у них
   в NAMED_STARS только координаты, а величина и спектр — в BSC. */
const NAMED_BY_STAR = (()=>{
  const m = new Map();
  for (const s of NAMED_STARS){
    let best = -1, bd = 1e9;
    for (let i=0;i<STARS.n;i++){
      if (Math.abs(STARS.dec[i]-s[3]) > 0.1) continue;
      const dra = (STARS.ra[i]-s[2])*15*Math.cos(s[3]*Math.PI/180);
      const d = Math.hypot(dra, STARS.dec[i]-s[3]);
      if (d < bd){ bd = d; best = i; }
    }
    if (best >= 0 && bd < 0.06) m.set(best, s);
  }
  return m;
})();

/* ── что под указателем: ближайший объект в экранных координатах ──
   Кандидаты — звёзды до предела неба, дипскай, планеты, Солнце и Луна.
   Радиус захвата растёт с яркостью: у Сириуса кружок больше. */
/* V1b: единственное место, где точка события превращается в пиксели
   холста. Договор: наружу — CSS-пиксели окна, внутрь — backing-пиксели
   кадра; ни один слой сам DOM об этом не спрашивает. */
function canvasPointFromClient(clientX, clientY, viewport){
  const dpr = viewport ? viewport.dpr : dprNow();
  const r = (cvs.getBoundingClientRect && cvs.getBoundingClientRect()) || {left:0, top:0};
  return { x: (clientX - r.left)*dpr, y: (clientY - r.top)*dpr };
}
function pickObject(cx, cy){
  /* точка события переводится в систему координат ПОКАЗАННОГО кадра */
  if (!presented) return null;
  const т = canvasPointFromClient(cx, cy, presented.frame.viewport);
  return pickObjectAt(т.x, т.y, presented);
}
/* Указатель по пикселям холста — уже без DOM. */
/* какой карточкой отвечает надпись: род объекта по префиксу entityId */
const ОБЪЕКТ_ПО_ПРЕФИКСУ = { cluster: "скопление", dso: "dso",
  hole: "чёрная дыра", sn: "сверхновая", figure: "созвездие",
  ecliptic: "точка эклиптики" };
function pickObjectAt(x, y, показ){
  /* V4d: указатель работает только со снимком показанной сцены —
     кадром, снимком display и зонами надписей той же презентации. */
  const frame = показ.frame, display = показ.display;
  const зоныПодписей = показ.labelBoxes;
  const dpr = frame.viewport.dpr;
  const lim = frame.xf.px(18, 0.16);
  let best = null, bd = lim*lim, bestExtra = 0;
  const p = {x:0, y:0};
  const test = (v, cand, extra) => {
    /* Отбор ПО ТОЙ ЖЕ ВЫСОТЕ, по которой рисует слой звёзд, — по
       altView. Прежде здесь стояла истинная, и в полосе от нуля до
       −0.57° звезда была нарисована, но не нажималась: воздух поднял
       её изображение над горизонтом, слой её положил (sky_bright,
       отсев по altView с 812ca27), а указатель отбрасывал по телу.
       Ровно на этом спотыкался сюжет про Альферац — звезду видно, а
       карточки нет.

       Астрономии это не касается: alt остаётся синусом истинной, и всё,
       что отвечает на вопрос «где тело», по-прежнему спрашивает её.
       Указатель отвечает на другой вопрос — «во что я ткнул на экране»,
       а на экране лежит изображение.

       Единственный потребитель этого отбора — звёзды (у скоплений,
       дипская, сверхновых и дыр цели приходят из сцены со своими
       воротами), поэтому расхождение чинится ровно там, где оно есть. */
    if (v.altView < 0 || v.y <= frame.xf.cut) return;
    frame.xf.project(v, p);
    const d = (p.x-x)*(p.x-x) + (p.y-y)*(p.y-y);
    const lim2 = (lim + (extra||0))*(lim + (extra||0));
    if (d < lim2 && d < bd){ bd = d; best = cand; bestExtra = extra||0; }
  };
  /* звёзды — по тем же правилам, что и слой (аудит предела величины):
     пользовательский предел из display, эпоха собственных движений из
     кадра, проекция кадра; общих настроек указателю больше не видно. Сумеречное угасание на кликабельность не влияет —
     так вело себя легаси. */
  const предел = display.magnitudeLimit;
  const лет = frame.time.yearsFromJ2000, scratch=createCameraVector();
  for (let i=0;i<STARS.n;i++){
    const m = STARS.mag[i];
    if (!starPassesUserLimit(m, предел)) continue;
    test(frame.xf.j2000ToCamera(starRAAt(i, лет), starDecAt(i, лет), scratch),
         {kind:"звезда", i}, starRadius(m, display.starProfile ?? frame.render.starProfile)*dpr);
  }
  /* галактика ловится по всему пятну: у Туманности Андромеды это три
     градуса, точкой в неё не попасть */
  /* DSO — из сцены кадра (D3): указатель не проецирует каталог и не
     решает границы; ворота слоя dso — дословно легаси */
  for (const ц of deriveDsoObjectTargets(frame.scene.dso, display)){
    const d2 = (ц.anchor.x-x)*(ц.anchor.x-x) + (ц.anchor.y-y)*(ц.anchor.y-y);
    const lim2 = (lim + ц.hitRadiusPx)*(lim + ц.hitRadiusPx);
    if (d2 < lim2 && d2 < bd){ bd = d2; best = {kind:"dso", entityId: ц.entityId};
      bestExtra = ц.hitRadiusPx; }
  }
  /* скопление ловится по всему пятну: у Плеяд это градусы, и захват
     размером со звезду означал бы, что мимо них нельзя не промахнуться */
  /* скопления — из сцены кадра (K3): указатель не пересчитывает
     границы; ворота слоя cl — дословно легаси */
  for (const ц of deriveClusterObjectTargets(frame.scene.clusters, display)){
    const d = (ц.anchor.x-x)*(ц.anchor.x-x) + (ц.anchor.y-y)*(ц.anchor.y-y);
    const lim2 = (lim + ц.hitRadiusPx)*(lim + ц.hitRadiusPx);
    if (d < lim2 && d < bd){ bd = d; best = {kind:"скопление", entityId: ц.entityId};
      bestExtra = ц.hitRadiusPx; }
  }
  const jd = frame.time.jd !== undefined ? frame.time.jd : julianDay(frame.time.instant);
  /* планеты — из сцены кадра (P5b): указатель не пересчитывает
     эфемериды и не решает границы заново */
  for (const ц of derivePlanetObjectTargets(frame.scene.planets)){
    const d = (ц.anchor.x-x)*(ц.anchor.x-x) + (ц.anchor.y-y)*(ц.anchor.y-y);
    const lim2 = (lim + ц.hitRadiusPx)*(lim + ц.hitRadiusPx);
    if (d < lim2 && d < bd){ bd = d; best = {kind:"планета", id: ц.id,
      name: ц.name, mag: ц.magnitude}; bestExtra = ц.hitRadiusPx; }
  }
  /* сверхновые: рисуются, а карточки не было — тот же пропуск, что был
     у скоплений и галактик */
  /* сверхновые — из сцены кадра (SN4): указатель не проецирует каталог */
  for (const ц of deriveSupernovaObjectTargets(frame.scene.supernovae, display)){
    const d2 = (ц.anchor.x-x)*(ц.anchor.x-x) + (ц.anchor.y-y)*(ц.anchor.y-y);
    const lim2 = (lim + ц.hitRadiusPx)*(lim + ц.hitRadiusPx);
    if (d2 < lim2 && d2 < bd){ bd = d2; best = {kind:"сверхновая", entityId: ц.entityId};
      bestExtra = ц.hitRadiusPx; }
  }
  /* ТОЧКИ СЛЕДА. Аналемма — это снимки Солнца, у каждого свой день, и
     человек вправе спросить «а это когда?». Прежде спросить было не у
     кого: след рисовался, но указателю о нём не рассказывали.

     Точки хранятся направлениями и проецируются заново, поэтому и
     ловим их так же — проекцией нынешнего кадра. Радиус попадания
     БОЛЬШЕ нарисованной крапинки: сама точка в пару пикселей, пальцем в
     неё не попасть, да и мышью неудобно. */
  /* У точек следа СВОЙ, широкий коридор попадания. Точка нарисована в
     пару пикселей, и общий радиус в восемнадцать backing-пикселей (это
     около пяти на экране) требовал снайперской руки: замерено, что
     карточка появлялась в трёх пикселях от точки и пропадала в шести.
     Со стороны это выглядит так, будто точки уворачиваются.

     Соревнование при этом честное: победитель по-прежнему определяется
     РАССТОЯНИЕМ, поэтому звезда под самым остриём указателя перебьёт
     точку следа в десяти пикселях, а не наоборот. */
  const limСлед = frame.xf.px(12, 0.16);
  if (display.layers.trail && показ.trail)
    for (const т of показ.trail){
      const в = frame.xf.horizontalToCamera(т.sky, {x:0,y:0,z:0});
      if (в.y <= frame.xf.cut) continue;
      const p2 = frame.xf.project(в, {x:0,y:0});
      const d2 = (p2.x-x)*(p2.x-x) + (p2.y-y)*(p2.y-y);
      /* Соревнование идёт не по голому расстоянию, а по ЗАПАСУ: насколько
         указатель вне объекта с учётом его собственного радиуса захвата.
         Иначе звезда в девяти пикселях перебивала точку следа в десяти —
         и тут же сама не проходила последнюю проверку, потому что её
         радиус мал. Со стороны это и выглядело как «ничего не нажимается»:
         обе цели рядом, а карточки нет. */
      const запас = (d2, r) => d2 - r*r;
      if (d2 < limСлед*limСлед
          && (best === null || запас(d2, limСлед) < запас(bd, bestExtra))){
        bd = d2; best = { kind: "точка следа", instantMs: т.instantMs,
                          entityId: т.entityId, знак: т.знак || null,
                          узел: т.узел || null };
        /* bestExtra — СОБСТВЕННЫЙ радиус захвата объекта: последняя
           проверка указателя принимает попадание в пределах
           bestExtra + 3 CSS-пикселя. Ноль здесь и означал «попади в
           крапинку», из-за чего точки следа казались уворачивающимися. */
        bestExtra = limСлед;
      }
    }
  /* Солнце и Луна — точки СЦЕНЫ показанного кадра, а не пересчёт */
  const сцС = frame.scene.luminaries.sun, сцЛ = frame.scene.luminaries.moon;
  /* чёрные дыры: рисуются, а карточки не было — тот же пропуск, что был
     у скоплений, галактик и сверхновых. Ловим по нарисованному кольцу */
  /* чёрные дыры — из сцены кадра (S4): указатель не проецирует каталог */
  for (const ц of deriveHoleObjectTargets(frame.scene.holes, display)){
    const d2 = (ц.anchor.x-x)*(ц.anchor.x-x) + (ц.anchor.y-y)*(ц.anchor.y-y);
    const lim2 = (lim + ц.hitRadiusPx)*(lim + ц.hitRadiusPx);
    if (d2 < lim2 && d2 < bd){ bd = d2; best = {kind:"чёрная дыра", entityId: ц.entityId};
      bestExtra = ц.hitRadiusPx; }
  }
  for (const [сц, вид] of [[сцС, "солнце"], [сцЛ, "луна"]]){
    if (!сц.inProjection) continue;
    const d2 = (сц.screen.x-x)*(сц.screen.x-x) + (сц.screen.y-y)*(сц.screen.y-y);
    const r = frame.xf.px(14, 0.12);
    if (d2 < (lim+r)*(lim+r) && d2 < bd){
      bd = d2; best = { kind: вид, jd, entityId: вид }; bestExtra = r;
    }
  }
  /* Земля ловится указателем там же, где рисуется — когда наблюдатель не
     на ней. С Луны она главное, что есть на небе, а карточки не было:
     тот же пропуск, что был у скоплений, галактик, сверхновых и дыр. */
  /* Земля — из сцены кадра: и точка, и радиус захвата уже посчитаны
     там, где она рисуется (ловим по всему диску: с Луны Земля почти
     вчетверо шире нашей Луны, мимо такого не промахнёшься). */
  const земля = frame.scene.luminaries.earth;
  if (земля && земля.glyph !== "hidden"){
    const d2 = (земля.screen.x-x)*(земля.screen.x-x) + (земля.screen.y-y)*(земля.screen.y-y);
    const r = Math.max(frame.xf.px(14,0.12), земля.glyphRadiusPx);
    if (d2 < (lim + r)*(lim + r) && d2 < bd){
      bd = d2; best = {kind:"земля", jd, entityId:"earth"}; bestExtra = r;
    }
  }
  /* Точки эклиптики ловят нажатие САМИ, а не только через подпись:
     подпись движок вправе отбросить — например, когда рядом Солнце, — и
     тогда знак стоит на небе, а нажать на него нечем. Так и вышло у
     равноденствия, где Солнце по определению лежит на самом знаке.

     И знак берёт верх над Солнцем, если палец попал прямо в него: диск
     Солнца при увеличении занимает пол-экрана, и по нему можно попасть
     где угодно, а знак — точка, и другого способа его достать нет.
     Правило общее для указателя: мелкая цель выигрывает у крупной,
     когда попали именно в мелкую. */
  if (display.layers.ecl){
    const близко = frame.xf.px(12, 0.12);
    for (const т of эклиптическиеТочки(frame)){
      const v = frame.xf[ECLIPTIC_SYSTEM](т.ra, т.dec);
      if (v.alt < 0 || v.y <= frame.xf.cut) continue;
      frame.xf.project(v, p);
      if (Math.hypot(p.x - x, p.y - y) <= близко)
        return { kind: "точка эклиптики", entityId: "ecliptic:" + т.l, name: т.name };
    }
  }

  /* Указатель ВНУТРИ самого объекта — на диске звезды, в пятне скопления
     или галактики — сильнее подписи созвездия: раньше проход по именам
     стоял выше и возвращал созвездие сразу, не глядя на найденное, и
     указатель на Арктуре отдавал карточку Волопаса, потому что подпись
     накрыла звезду. Но поле захвата вокруг объекта (те же 18 px) подписи
     не перебивает: там человек целился в надпись, а звезда просто рядом. */
  if (best && bd <= (bestExtra + frame.xf.px(3,0.03))*(bestExtra + frame.xf.px(3,0.03))) return best;
  /* Надпись объекта — тоже цель. Внутри большого пятна (Туманность
     Ориона на увеличении — радиус в пол-экрана) всегда выигрывал
     ближайший ЦЕНТР, то есть мелкий сосед вроде Верха Меча, и объемлющий
     объект был недостижим вовсе. Если человек попал в саму надпись —
     отдаём её объект: он целился в слово. Пятна проверены выше и уже не
     подошли. */
  for (const б of зоныПодписей){
    if (Math.abs(x - б.x) > б.w/2 + 4 || Math.abs(y - б.y) > б.h*0.8) continue;
    const вид = ОБЪЕКТ_ПО_ПРЕФИКСУ[б.entityId.split(":")[0]];
    if (вид) return { kind: вид, entityId: б.entityId, name: б.text };
  }
  /* надписи созвездий — из сцены кадра (F3); измеритель ширины
     передаётся явно, шрифт держит холст */
  for (const ц of deriveFigureObjectTargets(frame.scene.figures, display,
         имя => { ctx.font = `${frame.xf.labelPx(13)}px ui-sans-serif,system-ui,sans-serif`; return ctx.measureText(имя).width; })){
    if (Math.abs(x - ц.anchor.x) > ц.boxPx.w/2 + 4 ||
        Math.abs(y - ц.anchor.y) > ц.boxPx.h*0.8) continue;
    return {kind:"созвездие", entityId: ц.entityId, name: ц.name};
  }
  return null;
}

/* Счётчик сборок карточки. Он здесь ради доказательства: смена языка
   обязана переписать слова, НЕ пересчитывая астрономию заново. Иначе это
   не поймать — числа детерминированы, и повторный счёт дал бы те же
   значения, оставшись незамеченным. */
let карточекСобрали = 0;

/* Строки карточки для любого объекта. */
function objectInfo(o){
  карточекСобрали++;
  if (o.kind === "звезда") return starInfo(o.i);
  if (o.kind === "точка следа"){
    /* Точка следа — снимок: тело было ЗДЕСЬ в такой-то день. Аналемма
       из них и состоит, и первый вопрос к ней всегда один — «а это
       когда?». Отвечаем днём, а не мгновением: снимки идут в один и тот
       же час, и минуты тут ничего не добавляют.

       Узловой день назван вслух: равноденствия и солнцестояния — концы и
       перекрестье восьмёрки, и знак на карте должен получить имя в
       карточке. */
    const д = new Date(o.instantMs);
    const УЗЛЫ = { "\u2648": { ru: "весеннее равноденствие", en: "March equinox" },
                   "\u264B": { ru: "летнее солнцестояние",   en: "June solstice" },
                   "\u264E": { ru: "осеннее равноденствие",  en: "September equinox" },
                   "\u2651": { ru: "зимнее солнцестояние",   en: "December solstice" } };
    /* Чей это след, спрашивать не приходится: имя берётся у того же
       владельца, что подписывает тела на небе. Прежде здесь стояли два
       имени, Солнце и Луна, а всё прочее звалось «телом» — след за
       Марсом сообщал, что это след некоего тела. */
    const тело = ИМЯ_ТЕЛА(o.entityId);
    /* В заголовке — ЧЕЙ след: «След Солнца», «След Марса». Прежде стояло
       голое «След», а имя тела пряталось строкой ниже; на узловой точке
       заголовок занимало равноденствие, и чей это след, было не сказано
       вовсе. */
    const чей = { ru: "След " + падеж(тело.ru), en: "Trail of " + тело.en };
    const rows = [{ head: o.знак
                      ? слить(`<span class="zn">${o.знак}</span> `, УЗЛЫ[o.знак])
                      : чей,
                    sub: o.знак
                      ? слить(чей, { ru: " · тело было здесь в этот день",
                                     en: " · the body was here that day" })
                      : слить(тело, { ru: " было здесь в этот день",
                                      en: " was here that day" }) }];
    /* Дату и час пишем ТЕМИ ЖЕ показаниями, что шапка и ось: у карты свои
       часы показа, и брать их у устройства значило бы говорить разное в
       двух местах одного экрана. */
    const ч = показания(д);
    rows.push({ k: { ru: "день", en: "day" }, v: formatDate(ч) });
    rows.push({ k: { ru: "час", en: "hour" },
                v: `${String(ч.h).padStart(2, "0")}:${String(ч.mi).padStart(2, "0")}`,
                v2: { ru: "снимки идут в один и тот же час",
                      en: "snapshots are taken at the same hour" } });
    /* У узловой точки отмечен ДЕНЬ, а само равноденствие приходится на
       свой час — и в отмеченный полдень Солнце ещё не дошло до экватора
       (или уже прошло). Отсюда и то, что две отметки равноденствий на
       восьмёрке стоят не на одной высоте. Говорим это прямо, а не
       оставляем человеку гадать. */
    if (o.узел){
      const ту = показания(new Date(o.узел));
      const δ = sunSeen(julianDay(д), state.observer).dec;
      rows.push({ k: { ru: "точный миг", en: "exact moment" },
                  v: `${formatDate(ту)}, ${String(ту.h).padStart(2, "0")}:`
                   + `${String(ту.mi).padStart(2, "0")}`,
                  v2: { ru: "отмечен день, а не мгновение",
                        en: "the day is marked, not the instant" } });
      rows.push({ k: { ru: "в этот час", en: "at this hour" },
                  v: `${Math.abs(δ).toFixed(2)}° ${δ >= 0 ? "к северу" : "к югу"}`,
                  v2: { ru: "от небесного экватора", en: "from the celestial equator" } });
    }
    return rows;
  }
  if (o.kind === "точка эклиптики"){
    /* Опорная точка — не тело, а место на эклиптике, и координаты у неё
       не каталожные: они считаются от долготы и наклона оси на дату
       кадра. Прецессия сдвигает их примерно на градус за семьдесят
       лет — потому и «точка Овна» давно лежит в Рыбах. */
    const l = +o.entityId.split(":")[1];
    const eps = obliq((julianDay(cam.date) - 2451545)/36525);
    const рад = l*D2R, sl = Math.sin(рад), cl = Math.cos(рад);
    const ra = ((Math.atan2(sl*Math.cos(eps), cl)/D2R/15)%24+24)%24;
    const dec = Math.asin(sl*Math.sin(eps))/D2R;
    const РАВНО = l === 0 || l === 180;
    /* Знак в заголовке — тем же встроенным шрифтом, что и на карте:
       карточка и карта должны говорить одним значком. */
    const знак = { 0: "\u2648", 90: "\u264B", 180: "\u264E", 270: "\u2651" }[l];
    /* В заголовке — то же, что на небе; историческое имя точки идёт
       второй строкой: оно и есть ответ на «почему точка Овна в Рыбах». */
    const ИСТОРИЯ = { 0:   { ru: "точка Овна",      en: "First Point of Aries" },
                      90:  { ru: "точка Рака",      en: "First Point of Cancer" },
                      180: { ru: "точка Весов",     en: "First Point of Libra" },
                      270: { ru: "точка Козерога",  en: "First Point of Capricorn" } }[l];
    /* Имя точки приходит от указателя. Склеиваем парой, а не строкой:
       строка застыла бы в том языке, на котором её взяли, и заголовок
       не переписался бы при смене языка. */
    const rows = [{ head: слить(`<span class="zn">${знак}</span> `, o.name),
                    sub: слить(ИСТОРИЯ, " · ",
                               РАВНО ? { ru: "равноденствие", en: "equinox" }
                                     : { ru: "солнцестояние", en: "solstice" }) }];
    rows.push({ k: { ru: "когда", en: "when" },
      v: РАВНО
        ? (l === 0 ? { ru: "около 20 марта",   en: "around 20 March" }
                   : { ru: "около 23 сентября", en: "around 23 September" })
        : (l === 90 ? { ru: "около 21 июня",   en: "around 21 June" }
                    : { ru: "около 21 декабря", en: "around 21 December" }),
      v2: { ru: "в этот день Солнце стоит здесь",
            en: "on that day the Sun stands here" } });
    rows.push({ k: { ru: "долгота", en: "longitude" }, v: l + "°",
                v2: { ru: "по эклиптике от весенней точки",
                      en: "along the ecliptic from the vernal point" } });
    rows.push({ k: { ru: "склонение", en: "declination" }, v: fmtDec(dec) });   // тот же формат, что у координат
    /* координаты на дату кадра, а не каталожные: их двигает прецессия */
    rows.push({ k: { ru: "α на дату", en: "RA (of date)" }, v: fmtRA(ra) });
    /* Историческое имя — часть ответа на вопрос «почему точка Овна не в
       Овне»: две тысячи лет назад она там лежала, прецессия сдвинула её
       примерно на градус за семьдесят лет, и сейчас весенняя точка в
       Рыбах, а осенняя в Деве. Без этой строки название выглядит
       ошибкой карты. */
    const ИМЕНА = { 0: ["Овна", "Рыб"], 180: ["Весов", "Девы"],
                    90: ["Рака", "Тельца"], 270: ["Козерога", "Стрельца"] }[l];
    rows.push({ note: (РАВНО
      ? "Пересечение эклиптики с небесным экватором: склонение ноль. Такая точка "
      + "восходит точно на востоке и заходит точно на западе при любой широте, и "
      + "вместе с ней эклиптика пересекает горизонт ровно на востоке и западе. "
      : "Точка наибольшего склонения эклиптики, ±23,4°. На горизонт она выходит "
      + "дальше всего от востока и запада — на широте Москвы примерно на 45°. "
      + "Собственного имени у таких точек нет, отсюда же названия тропиков. ")
      + `Имя «точка ${ИМЕНА[0]}» историческое: две тысячи лет назад она лежала в `
      + `этом созвездии. Прецессия сдвигает её примерно на градус за семьдесят лет, `
      + `и сейчас она в созвездии ${ИМЕНА[1]}.` });
    return rows;
  }
  if (o.kind === "скопление"){
    /* карточка разрешает entityId через каталог: сырой массив в цели
       не ездит */
    const c = CLUSTERS.find(к => "cluster:" + к[1] === o.entityId);
    if (!c) return [{head: o.entityId, sub: { ru: "скопление", en: "cluster" }}];
    const K = {OCl: { ru: "рассеянное скопление", en: "open cluster" },
               GCl: { ru: "шаровое скопление",    en: "globular cluster" },
               "Cl+N": { ru: "скопление с туманностью", en: "cluster with nebulosity" }};
    /* Имя — парой: по-английски своё имя знают тридцать шесть объектов
       из трёхсот семидесяти трёх, у прочих имя и есть обозначение. */
    const rows = [{head: имяНебаПарой(c[0], c[1]), sub: c[0] ? c[1] : K[c[6]]}];
    if (c[0]) rows.push({k: { ru: "тип", en: "type" }, v:K[c[6]]});
    rows.push(координатыRow(c[2], c[3]));
    const f = FOLK_CL.get(c[0]);        // ключ — русское имя скопления
    if (f) rows.push({k: f.trad, v: folkLabel(f)});
    rows.push({k: { ru: "величина", en: "magnitude" }, v:c[4].toFixed(1)+"\u1D50"});
    if (c[5]) rows.push({k: { ru: "размер", en: "size" }, v: c[5] >= 60
      ? слить(дробь(c[5]/60, 1), "°") : Math.round(c[5])+"′"});
    if (f) rows.push({note: f.note, src: f.src, year: f.year, url: f.url});
    return rows;
  }
  if (o.kind === "созвездие"){
    /* карточка разрешает entityId через список фигур */
    const f = FIGS.find(з => "figure:" + з.ru === o.entityId);
    if (!f) return [{head: o.entityId, sub: { ru: "созвездие", en: "constellation" }}];
    const code = BSC ? BSC.cnsLat.indexOf(f.en) : -1;
    /* По-русски: имя и под ним латинское. По-английски латинское уже в
       заголовке, и второй строкой поставить нечего — русское имя там
       было бы ровно тем, чего в английском небе быть не должно. */
    const rows = [{head: { ru: f.ru, en: f.en }, sub: { ru: f.en, en: "" }}];
    const fk = FOLK_CNS.get(f.ru);
    if (fk) rows.push({k: fk.trad, v: folkLabel(fk)});
    if (code >= 0) rows.push({k: { ru: "код", en: "code" }, v: BSC.cns[code]});
    if (fk) rows.push({note: fk.note, src: fk.src, year: fk.year, url: fk.url});
    return rows;
  }
  if (o.kind === "dso"){
    /* карточка разрешает entityId через каталог; тип по каталожному
       G/PN/Neb/HII/SNR — как и прежде */
    const d = DSO.find(з => "dso:" + з[1] === o.entityId);
    if (!d) return [{head: o.entityId, sub: { ru: "объект", en: "object" }}];
    const K = {G:   { ru: "галактика", en: "galaxy" },
               PN:  { ru: "планетарная туманность", en: "planetary nebula" },
               Neb: { ru: "туманность", en: "nebula" },
               HII: { ru: "область HII", en: "HII region" },
               SNR: { ru: "остаток сверхновой", en: "supernova remnant" }};
    const rows = [{head: имяНебаПарой(d[0], d[1]), sub: d[0] ? d[1] : K[d[8]]}];
    if (d[0]) rows.push({k: { ru: "тип", en: "type" }, v:K[d[8]]});
    rows.push(координатыRow(d[2], d[3]));
    rows.push({k: { ru: "величина", en: "magnitude" }, v:d[4].toFixed(1)+"\u1D50"});
    const sz = v => v >= 60 ? слить(дробь(v/60, 1), "°") : Math.round(v)+"′";
    if (d[5]) rows.push({k: { ru: "размер", en: "size" }, v: d[6] && d[6] < d[5]
      ? слить(sz(d[5]), " × ", sz(d[6])) : sz(d[5])});
    return rows;
  }
  if (o.kind === "сверхновая"){
    /* карточка разрешает entityId через каталог */
    const S = SNE.find(з => "sn:" + з[1] === o.entityId);
    if (!S) return [{head: o.entityId, sub: { ru: "сверхновая", en: "supernova" }}];
    const rows = [{head: S[0], sub: { ru: "сверхновая, вспышка " + S[4] + " года",
                                      en: "supernova, seen in " + S[4] }}];
    rows.push(constelRow(S[2], S[3]));
    rows.push(координатыRow(S[2], S[3]));
    /* блеск в максимуме: минус — ярче Венеры, такие видели днём */
    rows.push({k: { ru: "в максимуме", en: "at maximum" },
               v: слить(S[5].toFixed(1) + "\u1D50",
                        S[5] <= -4 ? { ru: " · видна днём", en: " · visible by day" }
                      : S[5] <= 0  ? { ru: " · ярче Венеры", en: " · brighter than Venus" }
                                   : "")});
    rows.push({k: { ru: "остаток", en: "remnant" }, v: S[6]});
    return rows;
  }
  if (o.kind === "чёрная дыра"){
    /* карточка разрешает entityId через каталог: сырой массив в цели
       не ездит */
    const H = HOLES.find(з => "hole:" + з[1] === o.entityId);
    if (!H) return [{head: o.entityId, sub: { ru: "чёрная дыра", en: "black hole" }}];
    /* В каталоге имя парой: русское первым, международное вторым. */
    const rows = [{head: { ru: H[0], en: H[1] },
                   sub: { ru: "чёрная дыра · " + H[1], en: "black hole · " + H[1] }}];
    rows.push(constelRow(H[2], H[3]));
    rows.push(координатыRow(H[2], H[3]));
    /* блеск — не дыры, а того, что видно: спутника или ядра галактики.
       Ноль в данных значит, что видимого спутника нет. */
    if (H[4]) rows.push({k: { ru: "видимый спутник", en: "visible companion" },
                         v: H[4].toFixed(1) + "\u1D50"});
    rows.push({note: H[5]});
    return rows;
  }
  if (o.kind === "земля"){
    /* физика Земли — из кадра (E1): указатель её не пересчитывает */
    const з = frame.sky.earthFromMoon;
    if (!з) return [{head:{ ru:"Земля", en:"Earth" }, sub:{ ru:"родная планета", en:"home planet" }}];
    const e = { ra: з.ra, dec: з.dec, dist: з.distAu };
    const ph = { k: з.k };
    const rad = з.angRadiusDeg*60;                           // угловой радиус, минуты
    const rows = [{head:{ ru:"Земля", en:"Earth" }, sub:{ ru:"родная планета", en:"home planet" }}];
    rows.push(constelRow(e.ra, e.dec));
    rows.push(координатыRow(e.ra, e.dec));
    rows.push({k: { ru:"фаза", en:"phase" }, v:(ph.k*100).toFixed(0)+"%"});
    rows.push({k: { ru:"расстояние", en:"distance" },
               v: слить((e.dist*AU_KM/1000).toFixed(0).replace(/\B(?=(\d{3})+$)/g," "),
                        { ru:" тыс. км", en:" thousand km" })});
    rows.push({k: { ru:"видимый размер", en:"apparent size" }, v:(2*rad).toFixed(0)+"′"});
    /* Отсюда видно то, чего с самой Земли не увидеть: она почти не сходит
       с места. Вращение Луны синхронно с обращением, и над видимой
       стороной Земля висит, покачиваясь от либрации. */
    rows.push({note:"С видимой стороны Луны Земля почти не сходит с места: вращение "
                  + "Луны синхронно с обращением, и Земля лишь покачивается на несколько "
                  + "градусов от либрации, никогда не заходя. Фазы у неё обратны лунным — "
                  + "в наше полнолуние она тёмная. Голубой её цвет предсказал Тихов в "
                  + "1914 году по цвету пепельного света, за полвека до первых снимков.",
               src:"Г. А. Тихов, Известия Русского астрономического общества, № 9",
               year:"1914"});
    return rows;
  }
  if (o.kind === "звёздное время"){
    /* Показание — тоже объект: у него есть имя, значение и объяснение,
       и показывать его отдельным родом карточки незачем. */
    const S = ((frame.flat.st % 24) + 24) % 24;
    const rows = [{ head: { ru: "Звёздное время", en: "Sidereal time" },
                    sub:  { ru: "показание в шапке", en: "the reading in the header" } },
                  { k: { ru: "сейчас", en: "now" }, v: fmtRA(S) },
                  { k: { ru: "на юге", en: "due south" }, v: `α ${fmtRA(S)}`,
                    v2: { ru: "всё с такой α сейчас выше всего",
                          en: "everything at this RA is at its highest now" } }];
    rows.push({ note: "Часы, идущие не по Солнцу, а по звёздам: за звёздные сутки "
      + "небо делает полный оборот, и они короче обычных примерно на четыре минуты. "
      + "Толк от них простой: звёздное время равно α того, что сейчас точно на юге и "
      + "выше всего за сутки. Значит объект поднимется выше всего тогда, когда S "
      + "дорастёт до его α, — а α написана в его карточке. У Ориона она около 5ʰ30ᵐ: "
      + "дождись S 5ʰ30ᵐ, и он на юге. Считается для твоего места, а не для Гринвича." });
    return rows;
  }
  if (o.kind === "шаг хода"){
    /* Не «звёзды и часы», а одно: одинаковая ориентация тела
       относительно звёзд. Часы при этом как раз НЕ сохраняются, и
       сказать об этом надо прямо — иначе уползающие назад часы читаются
       как поломка. */
    const кв = state.playback.quantumMs;
    const rows = [{ head: { ru: "Шаг хода", en: "Playback step" }, sub: шагХодаПодпись(кв) }];
    rows.push({ k: { ru: "за шаг", en: "per step" },
                v: слить(дробь(кв/3600000, 2), { ru: " ч", en: " h" }) });
    rows.push({ note: "При быстром ходе карта шагает звёздными сутками — оборотом "
      + "Земли относительно звёзд. Один такой шаг возвращает звёздное небо почти в "
      + "то же положение: созвездия стоят, звёздное время S остаётся прежним, а "
      + "Солнце, Луна и планеты постепенно движутся среди них — ради этого быстрый "
      + "ход и нужен. Обычное время суток при каждом шаге сдвигается примерно на "
      + "четыре минуты, поэтому ползунок суток понемногу уходит назад." });
    return rows;
  }
  /* Комета: карточка та же, что у всех, — своя только начинка. Строки
     собираются заново на каждый показ, поэтому после перехода к
     появлению они рассказывают о новом миге, а не о прошлом. */
  if (o.kind === "комета") return cometCardRows(o.comet, o.apparition);
  if (o.kind === "планета"){
    /* Планета ходит, и координаты у неё — на миг кадра, а не из каталога.

       Ищем по id, а не по имени. Прежде стояло `x.name === o.name`, а
       имя планеты — ПАРА {ru,en}: сравнивались две ссылки, и совпадали
       они лишь потому, что через всю цепочку — sky → сцена → цель —
       ехал один и тот же объект. Стоило бы перевести имя пораньше или
       скопировать пару, и find молча не находил бы ничего: карточка
       осталась бы без созвездия и координат, не сказав ни слова.
       Устойчивый id для этого и заведён (PLANET_IDS). */
    const п = (frame.sky.planets || []).find(x => x.id === o.id);
    const rows = [{head:o.name, sub:{ ru:"планета", en:"planet" }},
                  {k:{ ru:"величина", en:"magnitude" }, v:o.mag.toFixed(1)+"\u1D50"}];
    if (п) { rows.push(constelRow(п.ra, п.dec)); rows.push(координатыRow(п.ra, п.dec)); }
    return rows;
  }
  if (o.kind === "солнце"){
    const с = frame.sky.sun;
    return [{head:{ ru:"Солнце", en:"Sun" }, sub:{ ru:"светило", en:"luminary" }},
            constelRow(с.ra, с.dec), координатыRow(с.ra, с.dec)];
  }
  if (o.kind === "луна"){
    /* Функция зовётся moonPhase, а здесь стояло phase — карточка Луны
       падала с ReferenceError при каждом наведении. Стенд её не ловил:
       он звал objectInfo для звёзд, скоплений, галактик и сверхновых, но
       до Луны не доходил. */
    /* физика Луны — из кадра: указатель её не пересчитывает */
    const л = frame.sky.moon;
    const f = { k: л.k };
    const rows = [{head:{ ru:"Луна", en:"Moon" }, sub:{ ru:"светило", en:"luminary" }},
                  {k:{ ru:"фаза", en:"phase" }, v:(f.k*100).toFixed(0)+"%"},
                  constelRow(л.ra, л.dec), координатыRow(л.ra, л.dec)];
    if (л.distKm)
      rows.push({k:{ ru:"расстояние", en:"distance" },
                 v: слить((л.distKm/1000).toFixed(0).replace(/\B(?=(\d{3})+$)/g," "),
                          { ru:" тыс. км", en:" thousand km" })});
    /* Пепельный свет — то, ради чего на молодой месяц и смотрят. Виден он
       у тонкого серпа, поэтому и говорим о нём тогда, когда он есть. */
    if (f.k < 0.30)
      rows.push({note:"Тёмную часть освещает Земля — пепельный свет; по-русски «старая "
                    + "Луна в объятиях молодой». Земля для лунного неба тем полнее, чем "
                    + "тоньше наш серп, и светит она в десятки раз ярче полной Луны. "
                    + "Тихов в Пулкове нашёл в этом свете избыток фиолетовых лучей — "
                    + "рассеянный земной атмосферой свет синее прямого солнечного — и "
                    + "ещё в 1914 году заключил, что Земля из космоса должна выглядеть "
                    + "голубоватым диском. Увидели это только в 1969-м.",
                 src:"Г. А. Тихов, Известия Русского астрономического общества, № 9",
                 year:"1914"});
    return rows;
  }
  return [];
}

/* ── Разметка карточки ────────────────────────────────────────────────
   Строки → HTML. Вынесена из органа карточки нарочно: пока она сидела
   внутри блока, ни один стенд не мог её позвать, и обе её поломки
   («[object Object]» в заголовке, «undefined, undefined» под пояснением)
   ловились только глазами. Чистая функция строк и нынешнего языка.

   ОДНА ДВЕРЬ. Прежде через tr() шли только k, v и v2, а head, sub, note
   и src печатались сырыми — оттого пара {ru,en} в заголовке и
   превращалась в «[object Object]». У подписей на карте той же беды
   нет ровно потому, что дверь у них одна: normalizeMark. Теперь и
   здесь одна. */
function разметкаКарточки(rows){
  return rows.map(r => {
    if (r.head !== undefined){
      const голова = наЯзыке(r.head), под = наЯзыке(r.sub);
      return (голова ? `<div class="h">${голова}</div>` : "")
           + (под ? `<div class="s">${под}</div>` : "");
    }
    /* Строка-действие. Карточка до сих пор только рассказывала; кометам
       нужен ещё и переход к появлению, а заводить ради него отдельный
       блок в панели значило бы развести два разных результата поиска по
       разным местам. */
    if (r.act !== undefined)
      return `<button class="t cardact" data-card-act="${r.act}">${наЯзыке(r.action)}</button>`;
    if (r.note !== undefined){
      /* Ссылка на источник — только когда он есть. Пояснения бывают
         двух родов: заимствованные (у них источник и год обязательны)
         и собственные — как у опорных точек эклиптики, где объяснять
         нечего, кроме геометрии. Прежде во втором случае под текстом
         печаталось «undefined, undefined».
         Нет пояснения на этом языке — нет и его источника: ссылка на
         статью 1914 года без самого рассказа ничего не объясняет. */
      const текст = наЯзыке(r.note);
      if (!текст) return "";
      const источник = наЯзыке(r.src);
      return `<div class="n">${текст}</div>`
           + (источник ? `<div class="src">${источник}${r.year ? ", " + r.year : ""}</div>` : "");
    }
    /* Строка без значения не строка: у народных имён и русских пометок
       перевода нет, и по-английски от них остался бы пустой ключ. */
    const значение = наЯзыке(r.v);
    if (!значение) return "";
    const второе = наЯзыке(r.v2);
    return `<div class="r"><span>${наЯзыке(r.k)}</span><span>${значение}`
         + (второе ? `<span class="v2">${второе}</span>` : "")
         + `</span></div>`;
  }).join("");
}

/* ── карточка ── */
{
  const box = document.getElementById("card");
  let shown = null, holdTimer = 0;
  /* ЗАКРЕПЛЁННАЯ карточка. Обычная карточка — подсказка при наведении:
     она гаснет от первого же движения мыши и НЕ ПРИНИМАЕТ нажатий
     (#card{pointer-events:none}). Для подсказки это правильно.

     Но результат поиска — не подсказка. Человек набрал «Борисов», получил
     объяснение и кнопку «Перейти к появлению» — и всё это исчезало от
     движения мыши, а кнопка не нажималась вовсе, потому что карточка не
     ловит указатель. Ответа на вопрос «где искать» просто не было.

     Поэтому у карточки два состояния. Закреплённая живёт, пока её не
     закроют, и принимает нажатия; наведение её не трогает. Гасят её
     Escape и щелчок по карте — то есть те же жесты, которыми человек
     уже пользуется. */
  let закреплена = false;
  function hideCard(){
    if (!shown) return;
    shown = null; закреплена = false;
    box.hidden = true; box.innerHTML = ""; box.classList.remove("pinned");
  }
  /* ЧТО показано и КАК это подписано — разные вещи. Строки карточки
     собираются один раз (в них уже посчитана астрономия), а слова берутся
     из них при отрисовке. Поэтому смена языка перерисовывает карточку из
     ТЕХ ЖЕ строк: ни одного нового вычисления. */
  let показаннаяКарточка = null;
  /* Что умеет кнопка карточки — знает не карточка. Здесь только развязка
     имени и вызова: содержимое приходит из объектов, действия тоже. */
  function выполнитьДействиеКарточки(имя){
    const ч = String(имя).split(":");
    if (ч[0] === "comet" && typeof goToApparition === "function"){
      goToApparition(ч[1], ч[2]);
      /* Карточка пересобирается на новом миге — тем же путём, что при
         обычном показе. */
      закрепитьКарточку({ kind: "комета", comet: ч[1], entityId: "comet:" + ч[1] });
    }
  }
  function нарисоватьКарточку(rows){
    box.innerHTML = разметкаКарточки(rows);
    if (!box.querySelectorAll) return;
    for (const b of box.querySelectorAll("[data-card-act]"))
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        выполнитьДействиеКарточки(b.dataset ? b.dataset.cardAct : b.getAttribute("data-card-act"));
      });
  }
  приПереводе(() => { if (показаннаяКарточка) нарисоватьКарточку(показаннаяКарточка); });

  /* Тела, у которых бывает след. Прикосновение к чему угодно другому —
     к звезде, к скоплению, к звёздному времени — выбор следа НЕ меняет:
     иначе тап по справке молча стирал бы дорожку Луны. */
  const ТЕЛА_СЛЕДА = new Set(["sun", "moon", "earth",
    "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune"]);
  /* Дверь для стендов: спросить карточку так же, как это делает
     наведение мышью, — вместе с побочными действиями показа. Иначе
     проверить «показ карточки не стирает след» было бы нечем. */
  показатьКарточку = (o) => showCard(o, 100, 100, false);
  /* Дверь искателя: карточку надо ЗАКРЕПИТЬ и поставить туда, где её
     видно, — рядом с панелью, а не под курсором: курсора в этот миг нет
     вовсе, человек набирал в строке поиска. */
  /* Пересобрать ЗАКРЕПЛЁННУЮ карточку на месте. Нужно тем, кто меняет
     миг или наблюдателя мимо карточки: перенос по широте двигает небо, и
     ответ про высоту обязан ехать вместе с ним, а не стоять как вкопанный. */
  /* МОДЕЛЬ показанной карточки — одна на обе поверхности показа: разметку
     на экране и рисунок в снимке. Второй раз содержание не собирается,
     иначе экран и картинка однажды разойдутся, и никто не заметит. */
  карточкаМодель = () => (закреплена && shown) ? objectInfo(shown) : null;
  обновитьЗакреплённуюКарточку = () => {
    if (!закреплена || !shown) return;
    const rows = objectInfo(shown);
    if (!rows.length) return;
    показаннаяКарточка = rows;
    нарисоватьКарточку(rows);
  };
  закрепитьКарточку = (o) => {
    закреплена = false;                        // прежнюю снимаем честно
    hideCard();
    const п = document.getElementById("panel");
    const r = п && !п.hidden && п.getBoundingClientRect ? п.getBoundingClientRect() : null;
    const x = r ? r.right + 14 : 24, y = r ? r.top : 60;
    showCard(o, x, y, false);
    if (!shown) return null;
    закреплена = true;
    box.classList.add("pinned");
    return shown;
  };

  function showCard(o, cx, cy, byFinger){
    /* Тронутое тело запоминается — на нём и ведётся след в режиме «след
       выбранного». Своей модели выбора не заводим: выбор уже есть, он
       просто нигде не хранился. Запоминается ДО сборки карточки: человек
       тронул тело независимо от того, нашлось ли что о нём сказать. */
    /* Тронутое ТЕЛО запоминается — на нём и ведётся след в режиме «след
       выбранного». Но точка следа телом НЕ является: это запись о том,
       где тело было в такой-то день. Прежде разницы не делалось, и
       наведение мыши на точку аналеммы выбирало Солнце заново — а смена
       выбранного тела чистит буфер следа. Иными словами, стоило
       спросить у восьмёрки дату, и восьмёрка стиралась. */
    if (o && o.kind !== "точка следа" && ТЕЛА_СЛЕДА.has(o.entityId))
      setTrailSelectedId(o.entityId);
    const rows = objectInfo(o);
    if (!rows.length) return;
    показаннаяКарточка = rows;
    нарисоватьКарточку(rows);
    box.hidden = false;
    const w = box.offsetWidth || 190, h = box.offsetHeight || 90;
    /* Мышь: справа-снизу от курсора, курсор мал и ничего не закрывает.
       Палец: слева-сверху — под пальцем карточку не видно, рука закрывает
       и то, что ниже. Если слева или сверху не помещается, отступаем на
       противоположную сторону, а не упираемся в край. */
    let x, y;
    if (byFinger){
      const pad = 18;
      x = cx - w - pad;
      if (x < 6) x = cx + pad;                    // у левого края — вправо
      y = cy - h - pad;
      if (y < 6) y = cy + pad;                    // у верхнего края — вниз
    } else {
      x = cx + 14;
      y = cy + 14;
    }
    box.style.left = Math.max(6, Math.min(innerWidth - w - 6, x)) + "px";
    box.style.top  = Math.max(6, Math.min(innerHeight - h - 6, y)) + "px";
    shown = o;
  }
  /* Телефон следом за касанием шлёт «совместимостные» события мыши: тот
     же экран, но pointerType уже mouse. Наведение мышью карточку прячет
     или переставляет — и карточка, открытая тапом, гасла в тот же миг.
     Со стороны это выглядит так, будто нажатие не работает вовсе.
     Поэтому после касания мышь недолго не слушаем. */
  let lastTouch = 0;
  const afterTouch = () => (Date.now() - lastTouch) < 900;
  /* мышь: наведение. Палец сюда не попадает — у него нет hover */
  cvs.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || afterTouch()) return;
    if (закреплена) return;                      // закреплённую наведение не трогает
    if (pts.size) { hideCard(); return; }        // тянут карту — карточка мешает
    const o = pickObject(e.clientX, e.clientY);
    if (o) showCard(o, e.clientX, e.clientY); else hideCard();
  });
  cvs.addEventListener("pointerleave", ()=>{ if (!закреплена && !afterTouch()) hideCard(); });
  /* Палец: карточку даёт обычный ТАП по объекту — самое ожидаемое
     действие отдано самому простому жесту. Раньше требовалось долгое
     нажатие, а тап значил паузу и поворот к стороне света: мышью клик
     показывал карточку, пальцем нет — один жест значил разное на разных
     устройствах. Тап по пустому месту карточку убирает и больше ничего
     не делает.
     Решение принимается по pointerup, а не по таймеру: карточка обязана
     появляться сразу, как только палец отпущен. */
  let down = null;
  cvs.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse") lastTouch = Date.now();
    down = { id: e.pointerId, x: e.clientX, y: e.clientY,
             t: e.timeStamp || Date.now(), mouse: e.pointerType === "mouse" };
  });
  cvs.addEventListener("pointerup", e => {
    if (e.pointerType === "mouse") return;
    lastTouch = Date.now();
    const d = down; down = null;
    /* Тап меряем ПО СВОЕМУ ЖЕ касанию, а не по общему счётчику протяжки
       из input.js: тот обнуляется, только когда карта считает, что на
       ней не осталось пальцев. Стоит одному pointerup потеряться — а он
       теряется, если браузер отобрал захват указателя, — и счётчик
       залипает выше порога, после чего карточка не открывается уже
       никогда. Своё касание такой памяти не имеет. */
    if (!d || d.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;   // протяжка
    if (((e.timeStamp || Date.now()) - d.t) > 900) return;           // держали, не тапнули
    const o = pickObject(e.clientX, e.clientY);
    if (o) showCard(o, e.clientX, e.clientY, true);
    else hideCard();
  });
  cvs.addEventListener("pointercancel", ()=>{ down = null; lastTouch = Date.now(); });
  /* Запасной путь: click. Он приходит после тапа во всех браузерах и не
     зависит от указательных событий — если те по какой-то причине до нас
     не дошли, карточка всё равно откроется. Повторным показом это не
     грозит: тот же объект уже показан, и showCard просто нарисует его
     заново на том же месте. Протяжку отсекаем по своему же нажатию. */
  cvs.addEventListener("click", e => {
    const d = down;
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
    const o = pickObject(e.clientX, e.clientY);
    if (o) showCard(o, e.clientX, e.clientY, !d || !d.mouse);
  });
  const endHold = () => { clearTimeout(holdTimer); holdTimer = 0; };
  cvs.addEventListener("pointercancel", endHold);
  addEventListener("keydown", e => { if (e.key === "Escape") hideCard(); });
  /* Наружу — одна дверь показа: справка о звёздном времени идёт той же
     карточкой, что и объекты. Двух видов карточек не бывает. */
  showInfoCard = (o, cx, cy) => showCard(o, cx, cy, true);
  hideInfoCard = hideCard;
  globalThis.__card = {pick: pickObject, show: showCard, hide: hideCard,
                       shown: () => shown, box, собрали: () => карточекСобрали};
}
