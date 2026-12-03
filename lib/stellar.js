/* Общий каталог звёзд и их собственные движения, без UI. */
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

/* ── Собственные движения звёзд ───────────────────────────────────────
   Каталог даёт места на J2000. При уходе от нашего времени звёзды
   расходятся: Арктур за тысячу лет проходит 0.63 градуса — больше
   поперечника Луны, — а Groombridge 1830 почти два. Без поправки рисунок
   созвездий в прошлом был бы сегодняшним, что и есть подделка.

   ЗВЕЗДА ИДЁТ ПО ПРЯМОЙ В ПРОСТРАНСТВЕ, а не по сетке координат.
   Прежде здесь стояло сложение прямо в координатах:

       α += μα·t/cos δ(эпохи),   δ += μδ·t

   и косинус брался НА ЭПОХУ, раз и навсегда. Это плоское приближение:
   звезда ехала по сетке, а не по небу. Замерено на каталоге (звёзды
   ярче 6ᵐ): за тысячу лет расхождение с настоящим движением 0.026°, за
   десять тысяч 2.6°, за двадцать 10.2°, за сто — 141°, то есть уже
   бессмыслица. Хуже всех доставалось близким и быстрым — α Центавра,
   HR 8085, HR 8387 — и как раз им карта врала заметнее прочих.

   Теперь направление считается вектором:

       û(t) = normalize( û₀ + Δα·ê_восток + Δδ·ê_север ),
       Δα = μα·t,  Δδ = μδ·t   (в радианах, μα уже с cos δ)

   Это в точности движение по прямой в пространстве при неизвестной
   лучевой скорости — и, что важно, РАССТОЯНИЕ ИЗ ФОРМУЛЫ УХОДИТ:
   поперечная скорость равна μ·d, и при делении на длину вектора d
   сокращается. Проверено численно: с параллаксом 751 mas и с 5 mas
   выходит один и тот же результат до последнего разряда. Значит
   параллакс здесь не нужен вовсе и отдельной ветки для звёзд без него
   не требуется — одна модель на всех.

   Чего эта модель НЕ знает: скорости вдоль луча зрения. В каталоге её
   нет ни у одной звезды, а без неё далёкое будущее не восстановить:
   незнание в ±30 км/с стоит ±0.6° за пять тысяч лет, ±2.4° за десять и
   ±10° за двадцать. Это предел ДАННЫХ, а не модели, и он назван вслух.

   Прецессию берём ТЕКУЩУЮ, а не эпохи сравнения: прецессия поворачивает
   всё небо разом, и от такого сравнения рябило бы целиком, а показать
   надо собственное движение звезды — то, что действительно изменилось.

   Считается на пару α+δ разом и запоминается один последний ответ:
   рисующий цикл спрашивает обе координаты подряд у одной и той же
   звезды, и без этого работа делалась бы дважды. */
const РАД_В_СЕК = 206264.806247;
let _пмИндекс = -1, _пмГоды = NaN, _пмРа = 0, _пмДек = 0;
function _пмПересчёт(i, годы){
  if (i === _пмИндекс && годы === _пмГоды) return;
  _пмИндекс = i; _пмГоды = годы;
  _пмРа = STARS.ra[i]; _пмДек = STARS.dec[i];
  if (!BSC) return;
  const μa = BSC.pmr[i], μd = BSC.pmd[i];
  if (!μa && !μd) return;                       // без движения — место эпохи
  const a = _пмРа*15*D2R, d = _пмДек*D2R;
  const ca = Math.cos(a), sa = Math.sin(a), cd = Math.cos(d), sd = Math.sin(d);
  const Δα = μa*годы/РАД_В_СЕК, Δδ = μd*годы/РАД_В_СЕК;
  /* û₀ + Δα·ê_восток + Δδ·ê_север, где ê_восток = (−sin α, cos α, 0),
     ê_север = (−sin δ·cos α, −sin δ·sin α, cos δ). */
  const x = cd*ca - Δα*sa - Δδ*sd*ca;
  const y = cd*sa + Δα*ca - Δδ*sd*sa;
  const z = sd + Δδ*cd;
  const L = Math.hypot(x, y, z);
  _пмДек = Math.asin(Math.max(-1, Math.min(1, z/L)))/D2R;
  _пмРа = ((Math.atan2(y, x)/D2R/15) % 24 + 24) % 24;
}
/* Место звезды на произвольную эпоху — им рисуется слой сравнения. */
function starRAAt(i, years){ _пмПересчёт(i, years); return _пмРа; }
function starDecAt(i, years){ _пмПересчёт(i, years); return _пмДек; }


/* Stable catalog identity; a versioned HR is not a localized name. */
let _stellarByHR;
function stellarIndexByHR(hr){
  if (!BSC) throw new Error("BSC catalog unavailable");
  if (!_stellarByHR){
    const index = new Map();
    for (let i=0; i<BSC.hr.length; i++){
      const h=BSC.hr[i];
      if (h > 0) index.set(h, index.has(h) ? -1 : i);
    }
    _stellarByHR=index;
  }
  const i=_stellarByHR.get(hr);
  if (i===undefined || i<0) throw new RangeError(`unknown or ambiguous HR ${hr}`);
  return i;
}
function stellarJ2000At(i, jd){
  const years=(jd-2451545.0)/365.25;
  return {ra:starRAAt(i,years), dec:starDecAt(i,years)};
}
function stellarOfDateAt(i, jd){
  const q=stellarJ2000At(i,jd);
  return j2000ToOfDate(q.ra,q.dec,jd);
}

/* One crossmatch for cards and search. Preserve the historic distance and
   cutoff; expose ambiguity instead of selecting a catalog component from
   quantized coordinates alone. Lazily built only for name consumers. */
let _namedStarMatches;
function namedStarMatches(){
  if (!_namedStarMatches){
    const matches=new Map();
    for (const s of NAMED_STARS){
      const candidates=[];
      for (let i=0;i<STARS.n;i++){
        if (Math.abs(STARS.dec[i]-s[3]) > 0.1) continue;
        const dra=(STARS.ra[i]-s[2])*15*Math.cos(s[3]*Math.PI/180);
        const d=Math.hypot(dra,STARS.dec[i]-s[3]);
        if (d<0.06) candidates.push({i,d});
      }
      candidates.sort((a,b)=>a.d-b.d || a.i-b.i);
      matches.set(s,candidates);
    }
    _namedStarMatches=matches;
  }
  return _namedStarMatches;
}
function namedStarIndex(s){
  const candidates=namedStarMatches().get(s);
  return candidates?.length===1 ? candidates[0].i : undefined;
}
