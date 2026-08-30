/* ══════════════════════════════════════════════════════════════════
   Поиск ярких объектов.
   Имён нет ни в дереве skyc, ни в присланных данных, поэтому каталог
   внесён вручную и проверен: звёзды отождествлены с bs.bin (худшее
   расхождение 0.46'), объекты глубокого неба — по принадлежности
   созвездию через cns_pick() из constel.h. См. objects_check.py.
   ══════════════════════════════════════════════════════════════════ */
let target = null;         // на что наведено: {name, kind, ra, dec} либо планета

/* горизонтальные координаты объекта: азимут ОТ СЕВЕРА, как
   cam.azimuthNorthDeg; внутренний счёт от юга обращается здесь */
/* Высота и азимут в ЯВНОМ контексте: миг и наблюдатель приходят
   контекстом, а не «настроенным» общим видом (V5c). */
function horizontalIn(ctx, raH, decDeg, now){
  const v = now ? _ofDateToHorizontal(raH, decDeg, ctx)
                : _j2000ToHorizontal(raH, decDeg, ctx);
  return { alt: Math.asin(Math.max(-1,Math.min(1,v.z)))/D2R,
           az:  norm360(Math.atan2(v.x, v.y)/D2R + 180) };
}
function horizontal(raH, decDeg, now){
  const v = now ? ofDateToHorizontal(raH, decDeg) : j2000ToHorizontal(raH, decDeg);
  return { alt: Math.asin(Math.max(-1,Math.min(1,v.z)))/D2R,
           az:  norm360(Math.atan2(v.x, v.y)/D2R + 180) };
}
/* горизонтальные составляющие без поворота камеры.
   Тот же счёт, что в vecToCamera, и поворот в систему тела наблюдателя
   обязан быть тем же: иначе с Луны карта показывала бы одно, а поиск и
   показания — другое. У Земли матрицы нет, и строка ничего не стоит. */
function _horizComp(xe, ye, ze, f){
  const R = f.bodyR;
  if (R){
    const x = R[0]*xe + R[1]*ye + R[2]*ze;
    const y = R[3]*xe + R[4]*ye + R[5]*ze;
    const z = R[6]*xe + R[7]*ye + R[8]*ze;
    xe = x; ye = y; ze = z;
  }
  const cH = f.cth*xe + f.sth*ye;
  const sH = f.sth*xe - f.cth*ye;
  return { x: sH, y: cH*f.slat - ze*f.clat, z: cH*f.clat + ze*f.slat };
}
function _ofDateToHorizontal(raH, decDeg, f){
  const a=raH*15*D2R, d=decDeg*D2R, cd=Math.cos(d);
  return _horizComp(cd*Math.cos(a), cd*Math.sin(a), Math.sin(d), f);
}
function ofDateToHorizontal(raH, decDeg){ return _ofDateToHorizontal(raH, decDeg, frame.flat); }
function _j2000ToHorizontal(raH, decDeg, f){
  const a=raH*15*D2R, d=decDeg*D2R, cd=Math.cos(d);
  const x0=cd*Math.cos(a), y0=cd*Math.sin(a), z0=Math.sin(d), P=f.prec;
  return _horizComp(P[0]*x0+P[1]*y0+P[2]*z0, P[3]*x0+P[4]*y0+P[5]*z0,
                    P[6]*x0+P[7]*y0+P[8]*z0, f);
}
function j2000ToHorizontal(raH, decDeg){ return _j2000ToHorizontal(raH, decDeg, frame.flat); }
/* положение записи каталога на текущий момент */
/* Возвращает координаты и систему, в которой они даны: движущиеся тела
   считаются на дату, каталоги хранятся в J2000. */
/* На что наведено — одной дверью: явления спрашивают выбранную цель, но
   писать её им нельзя, и глобаль они не видят. */
function выбраннаяЦель(){ return target; }
function resolve(e){
  if (e.kind==="планета"){
    const q = planetPos(PLANETS[e.i], julianDay(cam.date)-2451543.5, state.observer);
    return {ra:q.ra, dec:q.dec, now:true};
  }
  if (e.kind==="светило"){
    const jd=julianDay(cam.date);
    const q = e.i===0 ? sunSeen(jd, state.observer)
                      : moonTopo(moonSeen(jd, state.observer), frame.observerFrame);
    return {ra:q.ra, dec:q.dec, now:true};
  }
  if (e.kind==="поток"){
    /* радиант дрейфует по узлам IMO — ведём на текущее положение */
    const q = showerRadiant(SHOWERS[e.i], solarLon(cam.date));
    return {ra:q.ra, dec:q.dec, now:true};
  }
  return {ra:e.ra, dec:e.dec, now:false};
}
const PLANETS_EN = ["Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune"];

/* ── Триграммы как в pg_trgm: слово дополняется двумя пробелами слева и
   одним справа, мера сходства — пересечение делить на объединение.
   show_trgm('word') = {"  w"," wo","wor","ord","rd "} ── */
function trigrams(str){
  const s = str.toLowerCase().replace(/ё/g,"е").replace(/[^0-9a-zа-я]+/gu, " ").trim();
  const out = new Set();
  if (!s) return out;
  for (const w of s.split(/\s+/)){
    if (!w) continue;
    const p = "  " + w + " ";
    for (let i=0; i+3<=p.length; i++) out.add(p.slice(i,i+3));
  }
  return out;
}
function similarity(a, b){
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter/(a.size + b.size - inter);
}
/* Покрытие запроса: доля его триграмм, нашедшихся в имени. Симметричная
   похожесть коротким запросам не годится — она делит на объединение, и
   длинное имя топит короткий запрос само по себе. «тхо» против «тихо»
   даёт всего 0.286 при пороге 0.3: не хватило четырнадцати тысячных, а
   человек всего лишь пропустил букву. Покрытие в том же случае даёт 0.5.
   Это по духу word_similarity из pg_trgm, который для того и заведён —
   искать короткий запрос внутри длинного имени. Похожесть остаётся для
   упорядочивания: она честнее ранжирует, покрытие лишь допускает. */
function coverage(q, t){
  if (!q.size) return 0;
  let inter = 0;
  for (const x of q) if (t.has(x)) inter++;
  return inter/q.size;
}
const TRGM_LIMIT = 0.3;                    // порог по умолчанию в pg_trgm
const COVER_LIMIT = 0.5;                   // ... а для покрытия свой

function buildIndex(){
  const ix=[];
  ix.push({name:"Солнце", en:"Sun",  kind:"светило", i:0});
  ix.push({name:"Луна",   en:"Moon", kind:"светило", i:1});
  PLANETS.forEach((P,i)=> ix.push({name:P[0], en:PLANETS_EN[i], kind:"планета", i}));
  NAMED_STARS.forEach(([n,en,ra,dec])=> ix.push({name:n, en, kind:"звезда", ra, dec}));
  /* DEEPSKY в указатель не идёт: все 44 его записи теперь есть в DSO или
     CLUSTERS, и Туманность Андромеды находилась дважды. Список остался
     источником русских имён для dso_extract, не более. */
  /* скопления: у безымянных обозначение идёт и как имя, и как англ. —
     «m13» тогда находится наравне с «M13» */
  /* народные имена ищутся наравне с обычными: карта народная, и «долан
     бурхн» должно приводить к Большой Медведице. Ключ — русское имя
     объекта, поэтому искать его надо в тех же таблицах, что и всё
     остальное; где написания нет, искать нечего. */
  if (typeof FOLK !== "undefined") for (const f of FOLK){
    if (!f[3]) continue;
    if (f[1] === "созвездие"){
      const c = CONSTEL.find(x => x[0] === f[2]);
      if (c) ix.push({name:f[3], en:c[0], kind:"созвездие", ra:c[2], dec:c[3]});
    } else if (f[1] === "звезда"){
      const s = NAMED_STARS.find(x => x[0] === f[2]);
      if (s) ix.push({name:f[3], en:s[0], kind:"звезда", ra:s[2], dec:s[3]});
    } else if (f[1] === "скопление"){
      const c = CLUSTERS.find(x => x[0] === f[2]);
      if (c) ix.push({name:f[3], en:c[0], kind:"скопление", ra:c[2], dec:c[3], mag:c[4]});
    }
  }
  DSO.forEach(d=> ix.push({name: d[0] || d[1], en: d[1],
                           kind: d[8]==="G" ? "галактика" : "туманность",
                           ra: d[2], dec: d[3], mag: d[4]}));
  CLUSTERS.forEach(c=> ix.push({name: c[0] || c[1], en: c[1], kind:"скопление",
                                ra: c[2], dec: c[3], mag: c[4]}));
  CONSTEL.forEach(([n,en,ra,dec])=> ix.push({name:n, en, kind:"созвездие", ra, dec}));
  /* Кометы — ОБЪЕКТЫ каталога, а не режим показа неба, и потому ищутся
     наравне со всем прочим. Запись одна на объект, а не на появление: у
     Галлея одно тело и несколько возвращений. Ни даты, ни наблюдателя, ни
     слоя здесь нет — указатель строится один раз и о состоянии карты не
     знает. Координат у записи тоже нет: где комета, зависит от мига, и
     это вопрос следующего шага, а не поиска. */
  if (typeof COMETS !== "undefined") for (const c of COMETS)
    ix.push({ name: c.name.ru, en: c.name.en, kind: "комета", comet: c.id,
              alias: c.aliases || [] });
  SHOWERS.forEach(([n,en,ra,dec],i)=> ix.push({name:n, en, kind:"поток", ra, dec, i}));
  HOLES.forEach(([n,en,ra,dec,m,note])=> ix.push({name:n, en, kind:"чёрная дыра", ra, dec, note}));
  SNE.forEach(([n,en,ra,dec,yr,m,des])=> ix.push({name:n, en, kind:"сверхновая", ra, dec, note:des}));
  /* варианты имени считаем порознь: у «Плеяды (M45)» обозначение иначе
     раздувает объединение и топит сходство ниже порога */
  for (const e of ix){
    const vs = new Set();
    for (const nm of [e.name, e.en, ...(e.alias || [])]){
      vs.add(nm);
      const bare = nm.replace(/\s*\([^)]*\)\s*/g," ").trim();
      if (bare) vs.add(bare);
      for (const m of nm.matchAll(/\(([^)]*)\)/g)) vs.add(m[1]);
      const lead = nm.match(/^(M\d+)\s+(.+)$/);
      if (lead){ vs.add(lead[1]); vs.add(lead[2]); }
    }
    e.vars = [...vs].filter(Boolean);
    e.trv  = e.vars.map(trigrams);
  }
  return ix;
}
const SEARCH_INDEX = buildIndex();

function searchMatch(q){
  const raw = q.trim().toLowerCase();
  if (!raw) return [];
  const qt = trigrams(raw);
  const scored = [];
  for (const e of SEARCH_INDEX){
    const nl = e.name.toLowerCase(), el = e.en.toLowerCase();
    // точное вхождение важнее похожести: оно означает, что опечатки нет
    let bonus = 0;
    if (nl.startsWith(raw) || el.startsWith(raw)) bonus = 2;
    else if (nl.includes(raw) || el.includes(raw)) bonus = 1;
    let sim = 0;
    for (const t of e.trv){ const v = similarity(qt, t); if (v > sim) sim = v; }
    if (!bonus && sim < TRGM_LIMIT) continue;
    scored.push({e, s: bonus + sim, sim});
  }
  scored.sort((a,b)=> b.s - a.s || a.e.name.length - b.e.name.length);
  return scored.slice(0,8).map(x=>{ x.e.sim = x.sim; return x.e; });
}
/* Повернуть камеру в НАПРАВЛЕНИЕ. Отделено от aimAt нарочно: наводиться
   приходится не только на то, что есть в указателе. Учебная Луна опыта
   в поиске не значится вовсе (её нет на настоящем небе), а правило
   наклона у неё обязано быть тем же — второго правила заводить нельзя.

   Увеличение, вид и проекция здесь не трогаются: наведение отвечает за
   то, КУДА смотрит камера, и только за это. */
function навестиНаНебо(azГрад, altГрад){
  cam.azimuthNorthDeg = norm360(azГрад);
  /* Наклон — не высота объекта, а тот, при котором объект попадает в
     удобное место кадра: в Горизонте центр проекции лежит у нижней
     кромки, и прежнее правило клало найденное под край. Диапазон камеры
     прежний, зажим тот же: под поверхность в куполе не смотрим, и если
     решение требует отрицательного наклона, берётся ноль — тогда это
     лучшее достижимое место. Кадра нет только до первой отрисовки, и
     наводить в этот миг некуда: там прежнее правило. */
  const наклон = frame ? aimCameraAltitude(altГрад, state.camera, frame.layout) : altГрад;
  cam.altitudeDeg = clamp(наклон, cam.dome?0:-20, 90);
}
function aimAt(e){
  const c = resolve(e);
  const h = horizontalIn(deriveSkyContext(cam.date, state.observer),
                         c.ra, c.dec, c.now);
  навестиНаНебо(h.az, h.alt);
  target = e;
  renderNow();
  return h;
}
function drawTarget(frame){
  if (!target) return;
  const c = resolve(target);
  const v = c.now ? frame.xf.ofDateToCamera(c.ra, c.dec) : frame.xf.j2000ToCamera(c.ra, c.dec);
  if (v.y <= frame.xf.cut) return;
  const p = frame.xf.project(v, {x:0,y:0});
  const r = px(16, 0.3);
  ctx.save();
  ctx.strokeStyle="rgba(0,255,255,.85)";
  ctx.lineWidth=hair(1.1);
  ctx.beginPath(); ctx.arc(p.x,p.y,r,0,7); ctx.stroke();
  for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    ctx.beginPath();
    ctx.moveTo(p.x+dx*r*1.35, p.y+dy*r*1.35);
    ctx.lineTo(p.x+dx*r*1.9,  p.y+dy*r*1.9);
    ctx.stroke();
  }
  ctx.restore();
}


/* ── «ПОКАЖИ МНЕ ЭТУ КОМЕТУ» ──────────────────────────────────────────
   Выбор кометы — не запись id в состояние, а ДЕЙСТВИЕ. Разведка показала
   границу, которую мы уже проходили с явлениями:

     объект существует ≠ объект в сцене ≠ объект в камере ≠ объект виден

   Выбранный «2I» при дате 2026 года давал сцену с конечными числами,
   качеством degraded и головой в 60° от центра камеры — то есть пустое
   небо. Поэтому дверь ставит ВСЁ: дату появления, наведение и поле.

   Время и камера трогаются только своими публичными дверями. */
function goToComet(id, apparitionId){
  const п = cometApparition(id, apparitionId);
  if (!п) return null;                        // недоступное появление — не идём
  const jd = п.apparition.referenceTime
    || (п.apparition.window ? (п.apparition.window[0] + п.apparition.window[1])/2
                            : п.apparition.orbit.tp);
  cam.date = new Date((jd - 2440587.5)*86400000);
  state.time.instant = cam.date;
  state.display.comet = { id: п.comet.id, apparition: п.apparition.id,
                          diagnostic: state.display.comet && state.display.comet.diagnostic };
  /* Наводимся на голову ПОСЛЕ установки времени: где она окажется,
     зависит от даты. */
  const сц = deriveCometScene(cam.date, state.display.comet);
  if (!сц) return null;
  const ra = ((Math.atan2(сц.head.y, сц.head.x)*12/Math.PI) + 24) % 24;
  const dec = Math.asin(Math.max(-1, Math.min(1, сц.head.z)))*180/Math.PI;
  const h = horizontalIn(deriveSkyContext(cam.date, state.observer), ra, dec, false);
  навестиНаНебо(h.az, h.alt);
  if (typeof setFov === "function" && !cam.dome) setFov(45);
  renderNow();
  return { comet: сц, az: h.az, alt: h.alt, jd };
}

