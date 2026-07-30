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
