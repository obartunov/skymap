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
let pmYears = 0;                       // лет от J2000 до показываемой даты
function updatePM(){
  pmYears = (julianDay(cam.date) - 2451545.0)/365.25;
}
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
function starRA(i){
  if (!BSC || !pmYears) return STARS.ra[i];
  const c = Math.cos(STARS.dec[i]*D2R);
  if (Math.abs(c) < 1e-4) return STARS.ra[i];
  return STARS.ra[i] + BSC.pmr[i]*pmYears/c/54000;   // 3600*15
}
function starDec(i){
  if (!BSC || !pmYears) return STARS.dec[i];
  return STARS.dec[i] + BSC.pmd[i]*pmYears/3600;
}


let cmpDate = null;                    // отмеченный момент сравнения
/* ── слой сравнения: где эти же звёзды стояли в отмеченный момент ──
   Рисуем тусклую точку на старом месте и волосок к нынешнему. Глазу
   нужна неподвижная точка отсчёта: без неё медленное движение не
   читается вовсе, а увеличивать его искусственно нельзя. */
function drawCompare(){
  if (!BSC || cmpDate === null) return;
  const years = (julianDay(cmpDate) - 2451545.0)/365.25;
  if (Math.abs(years - pmYears) < 1) return;      // сравнивать не с чем
  const p = {x:0, y:0}, q = {x:0, y:0};
  ctx.save();
  ctx.strokeStyle = "rgba(150,190,255,.55)";
  ctx.fillStyle   = "rgba(150,190,255,.75)";
  ctx.lineWidth = hair(0.7);
  let shown = 0;
  for (let i=0;i<STARS.n;i++){
    if (STARS.mag[i] > Math.min(magLimit, 4.5)) continue;   // только заметные
    /* j2000ToCamera возвращает ОБЩИЙ буфер _v — второй вызов затирает первый.
       Поэтому проецируем каждый результат сразу, как делает drawStars,
       и не держим два "вектора" одновременно. */
    const vNow = j2000ToCamera(starRA(i), starDec(i));
    if (vNow.alt < 0 || vNow.y <= view.cut) continue;
    project(vNow, p);
    const vOld = j2000ToCamera(starRAAt(i, years), starDecAt(i, years));
    if (vOld.alt < 0 || vOld.y <= view.cut) continue;
    project(vOld, q);
    const d = Math.hypot(p.x-q.x, p.y-q.y);
    if (d < 1.5) continue;                        // сдвиг меньше пикселя
    ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1, hair(1.2)), 0, 7); ctx.fill();
    shown++;
  }
  ctx.restore();
  view.cmpShown = shown;
}
