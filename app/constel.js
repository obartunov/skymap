/* Созвездие по координатам.

   Опознание по таблице Роман (data/conbnd.js): точка приводится к
   равноденствию B1875, в котором заданы полосы, и берётся первая полоса
   сверху вниз, в которую точка попала. Без этого созвездие было известно
   только у трети звёзд — у тех, чьё обозначение содержит код созвездия;
   остальные две трети оставались без строки созвездия в карточке. */

const JD_B1875 = 2405889.25855;

/* J2000 -> B1875: та же матрица прецессии, что и для равноденствия даты,
   только эпоха берётся прошлая. Матрица считается один раз. */
const PREC_1875 = precMatrix(JD_B1875);

function toB1875(raH, decDeg){
  const a = raH*15*D2R, d = decDeg*D2R;
  const x = Math.cos(d)*Math.cos(a), y = Math.cos(d)*Math.sin(a), z = Math.sin(d);
  const M = PREC_1875;
  const X = M[0]*x + M[1]*y + M[2]*z;
  const Y = M[3]*x + M[4]*y + M[5]*z;
  const Z = M[6]*x + M[7]*y + M[8]*z;
  let ra = Math.atan2(Y, X)/D2R/15;
  if (ra < 0) ra += 24;
  return {ra, dec: Math.asin(Math.max(-1, Math.min(1, Z)))/D2R};
}

/* Код созвездия IAU для точки, заданной в J2000. */
function constellationAt(raH, decDeg){
  const p = toB1875(raH, decDeg);
  for (const b of CONBND)
    if (p.dec >= b[2] && p.ra >= b[0] && p.ra < b[1]) return b[3];
  return "";                       // не бывает: таблица покрывает всё небо
}

/* ── собственные движения звёзд ──
   Каталог даёт места на J2000. При уходе от нашего времени звёзды
   расходятся: Арктур за тысячу лет проходит 0.63 градуса — больше
   поперечника Луны, — а Groombridge 1830 почти два. Без поправки рисунок
   созвездий в прошлом был бы сегодняшним, что и есть подделка.
   pmRA у BSC — это мю_альфа·cos(дельта), поэтому по прямому восхождению
   делим на cos(дельта). */
/* Место звезды на произвольную эпоху — им рисуется слой сравнения.
   Прецессию берём ТЕКУЩУЮ, а не эпохи сравнения: прецессия поворачивает
   всё небо разом, и от такого сравнения рябило бы целиком, а показать
   надо собственное движение звезды — то, что действительно изменилось. */
function starRAAt(i, years){
  if (!BSC) return STARS.ra[i];
  const c = Math.cos(STARS.dec[i]*D2R);
  if (Math.abs(c) < 1e-4) return STARS.ra[i];
  return STARS.ra[i] + BSC.pmr[i]*years/c/54000;
}
function starDecAt(i, years){
  return BSC ? STARS.dec[i] + BSC.pmd[i]*years/3600 : STARS.dec[i];
}
/* Собственные движения считаются ЧИСТО, от эпохи кадра: starRAAt и
   starDecAt получают yearsFromJ2000 явным аргументом. Прежние starRA и
   starDec жили на общем кэше, который приходилось
   обновлять отдельным шагом перед рисованием, — этого шага больше нет
   (V5b). Кэша не завожу: расчёт — одно умножение и сложение на
   звезду, а девять тысяч записей на эпоху стоили бы дороже. */


let cmpDate = null;                    // отмеченный момент сравнения
/* ── слой сравнения: где эти же звёзды стояли в отмеченный момент ──
   Рисуем тусклую точку на старом месте и волосок к нынешнему. Глазу
   нужна неподвижная точка отсчёта: без неё медленное движение не
   читается вовсе, а увеличивать его искусственно нельзя. */
/* ── Сцена сравнения положений (CMP1): не каталог, а пары «где звезда
   стоит сейчас — где стояла в отмеченный момент». Отмеченный момент
   приходит параметром, эпоха кадра — из frame.time; предел дословно
   легаси — min(пользовательский, 4.5): сравнение показывают только по
   заметным звёздам, и предел здесь ПОЛЬЗОВАТЕЛЬСКИЙ, не сумеречный
   (заря собственных движений не отменяет). Отрезки короче полутора
   пикселей отбрасываются: рисовать нечего. */
function deriveCompareScene(frame, display, markedInstant){
  const out = { segments: [], dotPx: 0, lineWidthPx: 0, reason: null };
  if (!display.layers.cmp){ out.reason = "layer-off"; return out; }
  /* Сравнение показывает, КУДА УЕХАЛИ ЗВЁЗДЫ. Погасили звёзды — сравнивать
     нечего и рисовать нечего: иначе на пустом небе остаются синеватые
     точки неизвестно чего, и выключить их из «Что показывать» нельзя —
     сравнения в этом списке нет. Так и вышло на телефоне. */
  if (!display.layers.stars){ out.reason = "stars-off"; return out; }
  if (!BSC || markedInstant === null){ out.reason = "nothing-marked"; return out; }
  const years = (julianDay(markedInstant) - 2451545.0)/365.25;
  if (Math.abs(years - frame.time.yearsFromJ2000) < 1){
    out.reason = "same-epoch"; return out;      // сравнивать не с чем
  }
  out.dotPx = Math.max(1, frame.xf.hair(1.2));
  out.lineWidthPx = frame.xf.hair(0.7);
  const предел = Math.min(display.magnitudeLimit, 4.5);
  const p = {x:0,y:0}, q = {x:0,y:0};
  for (let i = 0; i < STARS.n; i++){
    if (STARS.mag[i] > предел) continue;
    /* j2000ToCamera отдаёт общий буфер: проецируем каждый вектор сразу,
       двух «векторов» одновременно не держим */
    const vNow = frame.xf.j2000ToCamera(starRAAt(i, frame.time.yearsFromJ2000),
                                        starDecAt(i, frame.time.yearsFromJ2000));
    if (vNow.alt < 0 || vNow.y <= frame.xf.cut) continue;
    frame.xf.project(vNow, p);
    const vOld = frame.xf.j2000ToCamera(starRAAt(i, years), starDecAt(i, years));
    if (vOld.alt < 0 || vOld.y <= frame.xf.cut) continue;
    frame.xf.project(vOld, q);
    if (Math.hypot(p.x-q.x, p.y-q.y) < 1.5) continue;
    out.segments.push({ starIndex: i, from: {x: q.x, y: q.y}, to: {x: p.x, y: p.y} });
  }
  return out;
}

/* Renderer сравнения (CMP2): отрезок от прежнего места к нынешнему и
   точка в прежнем. Ни каталога, ни пределов, ни проекций. */
function drawCompareLayer(c, compareScene, display){
  if (!display.layers.cmp || !compareScene.segments.length) return;
  c.save();
  c.strokeStyle = "rgba(150,190,255,.55)";
  c.fillStyle   = "rgba(150,190,255,.75)";
  c.lineWidth = compareScene.lineWidthPx;
  for (const о of compareScene.segments){
    c.beginPath(); c.moveTo(о.from.x, о.from.y); c.lineTo(о.to.x, о.to.y); c.stroke();
    c.beginPath(); c.arc(о.from.x, о.from.y, compareScene.dotPx, 0, 7); c.fill();
  }
  c.restore();
}
