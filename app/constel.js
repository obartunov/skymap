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
