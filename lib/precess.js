/* ══════════════════════════════════════════════════════════════════
   Единая система координат.
   Каталоги — звёзды, фигуры и границы созвездий, Млечный Путь, объекты,
   радианты потоков — даны в J2000. Солнце, Луна и планеты считаются в
   среднем равноденствии даты. Раньше и те и другие шли в один и тот же
   часовой угол без прецессии, и статические слои оказывались сдвинуты:
   на 29.07.2026 в среднем на 0.292°, у Регула на 0.371° — до двух
   пикселей при масштабе 0.2°/пиксель, то есть больше ошибки самих
   эфемерид. Теперь каталоги приводятся к равноденствию даты матрицей
   прецессии (IAU 1976, Meeus гл. 21); она сверена со скалярной формулой,
   проверенной на границах созвездий эпохи 1875, до 0.00".
   ══════════════════════════════════════════════════════════════════ */
/* ── Долгопериодная прецессия: Вондрак, Капитен и Уоллес (2011) ──
   Прежде здесь стоял многочлен IAU 1976 (Meeus, гл. 21). На несколько
   веков около J2000 он точен, но кубический член расходится: на десяти
   тысячах лет назад он давал около -68° вместо примерно -140°, то есть
   ошибался вдвое, и делал это молча — карта рисовала красивое чужое
   небо. Промежуток «1000 лет» в меню упирался ровно в эту границу.

   Модель Вондрака задаёт не углы поворота, а сами полюсы — эклиптики и
   экватора — многочленом с периодическими членами, и потому не
   разваливается: она сходится с IAU 2006 в J2000 и держится в пределах
   0.0001″ в XX-XXI веках, нескольких угловых секунд на всём
   историческом промежутке и нескольких десятых градуса на краях
   ±200 000 лет. Этого хватает с большим запасом: пиксель карты — сотни
   угловых секунд.

   Коэффициенты и порядок сборки матрицы взяты из эталонной реализации
   ERFA (eraLtpecl, eraLtpequ, eraLtp), а не по памяти.

   Vondrák J., Capitaine N., Wallace P. New precession expressions,
   valid for long time intervals. Astronomy & Astrophysics 534 (2011)
   A22.  https://doi.org/10.1051/0004-6361/201117274
   Исправление: A&A 541 (2012) C1.
   https://doi.org/10.1051/0004-6361/201117274e
   Реализация-эталон: https://github.com/liberfa/erfa (src/ltp.c) */
const AS2R = Math.PI/(180*3600);
const LT_EPS0 = 84381.406*AS2R;              // наклон эклиптики в J2000
/* полюс эклиптики: многочлен и периодические члены (P_A, Q_A) */
const LT_PQPOL = [[5851.607687, -0.1189000, -0.00028913,  0.000000101],
                  [-1600.886300, 1.1689818, -0.00000020, -0.000000437]];
const LT_PQPER = [
  [ 708.15,-5486.751211,-684.661560,  667.666730,-5523.863691],
  [2309.00,  -17.127623,2446.283880,-2354.886252, -549.747450],
  [1620.00, -617.517403, 399.671049, -428.152441, -310.998056],
  [ 492.20,  413.442940,-356.652376,  376.202861,  421.535876],
  [1183.00,   78.614193,-186.387003,  184.778874,  -36.776172],
  [ 622.00, -180.732815,-316.800070,  335.321713, -145.278396],
  [ 882.00,  -87.676083, 198.296701, -185.138669,  -34.744450],
  [ 547.00,   46.140315, 101.135679, -120.972830,   22.885731]];
/* полюс экватора: многочлен и периодические члены (X, Y) */
const LT_XYPOL = [[  5453.282155, 0.4252841, -0.00037173, -0.000000152],
                  [-73750.930350,-0.7675452, -0.00018725,  0.000000231]];
const LT_XYPER = [
  [ 256.75, -819.940624,75004.344875,81491.287984, 1558.515853],
  [ 708.15,-8444.676815,  624.033993,  787.163481, 7774.939698],
  [ 274.20, 2600.009459, 1251.136893, 1251.296102,-2219.534038],
  [ 241.45, 2755.175630,-1102.212834,-1257.950837,-2523.969396],
  [2309.00, -167.659835,-2660.664980,-2966.799730,  247.850422],
  [ 492.20,  871.855056,  699.291817,  639.744522, -846.485643],
  [ 396.10,   44.769698,  153.167220,  131.600209,-1393.124055],
  [ 288.90, -512.313065, -950.865637, -445.040117,  368.526116],
  [ 231.10, -819.415595,  499.754645,  584.522874,  749.045012],
  [1610.00, -538.071099, -145.188210,  -89.756563,  444.704518],
  [ 620.00, -189.793622,  558.116553,  524.429630,  235.934465],
  [ 157.87, -402.922932,  -23.923029,  -13.549067,  374.049623],
  [ 220.30,  179.516345, -165.405086, -210.157124, -171.330180],
  [1200.00,   -9.814756,    9.344131,  -44.919798,  -22.899655]];

function ltSum(t, pol, per){
  let a = 0, b = 0;
  const w0 = 2*Math.PI*t;
  for (const r of per){
    const ang = w0/r[0], s = Math.sin(ang), c = Math.cos(ang);
    a += c*r[1] + s*r[3];
    b += c*r[2] + s*r[4];
  }
  let w = 1;
  for (let i=0;i<4;i++){ a += pol[0][i]*w; b += pol[1][i]*w; w *= t; }
  return [a*AS2R, b*AS2R];
}
/* полюс эклиптики в системе среднего экватора и равноденствия J2000 */
function ltEclPole(t){
  const [p,q] = ltSum(t, LT_PQPOL, LT_PQPER);
  let w = 1 - p*p - q*q; w = w < 0 ? 0 : Math.sqrt(w);
  const s = Math.sin(LT_EPS0), c = Math.cos(LT_EPS0);
  return [p, -q*c - w*s, -q*s + w*c];
}
/* полюс экватора там же */
function ltEquPole(t){
  const [x,y] = ltSum(t, LT_XYPOL, LT_XYPER);
  let w = 1 - x*x - y*y;
  return [x, y, w < 0 ? 0 : Math.sqrt(w)];
}
/* Матрица J2000 -> среднее равноденствие даты, по строкам.
   Нижняя строка — полюс экватора, верхняя — равноденствие (векторное
   произведение полюсов, нормированное), средняя дополняет до правой
   тройки. Порядок ровно как в eraLtp. */
function precMatrix(jd){
  const t = (jd - 2451545.0)/36525.0;            // юлианские столетия от J2000
  const eq = ltEquPole(t), ec = ltEclPole(t);
  let vx = eq[1]*ec[2] - eq[2]*ec[1],
      vy = eq[2]*ec[0] - eq[0]*ec[2],
      vz = eq[0]*ec[1] - eq[1]*ec[0];
  const n = Math.hypot(vx,vy,vz) || 1;
  vx/=n; vy/=n; vz/=n;
  const mx = eq[1]*vz - eq[2]*vy,
        my = eq[2]*vx - eq[0]*vz,
        mz = eq[0]*vy - eq[1]*vx;
  return [ vx, vy, vz,
           mx, my, mz,
           eq[0], eq[1], eq[2] ];
}

/* вектор среднего равноденствия даты -> система камеры.
   Часовой угол берём без тригонометрии на точку: при H = θ - RA
   cos(H)cos(δ) = xe·cosθ + ye·sinθ,  sin(H)cos(δ) = xe·sinθ - ye·cosθ. */
/* Ядра преобразований (шаг 8): кадр f — параметр, глобалей нет.
   Глобальные имена ниже — обёртки для непереведённого кода. V5c5: они
   считают по ТЕКУЩЕМУ КАДРУ (frame.flat), а не по зеркалу view: кадр —
   состояние конкретного вычисления, зеркало же переживало кадр и могло
   быть перебито кем угодно. Слои нового договора получают версии,
   замкнутые на свой кадр (frame.xf в deriveFrame). */
function _vecToCamera(xe, ye, ze, f){
  /* Если наблюдатель не на Земле, сперва переводим направление в систему
     его тела — дальше всё как прежде. У Земли матрицы нет, и эта строка
     не стоит ничего. */
  const R = f.bodyR;
  if (R){
    const x = R[0]*xe + R[1]*ye + R[2]*ze;
    const y = R[3]*xe + R[4]*ye + R[5]*ze;
    const z = R[6]*xe + R[7]*ye + R[8]*ze;
    xe = x; ye = y; ze = z;
  }
  const cH = f.cth*xe + f.sth*ye;
  const sH = f.sth*xe - f.cth*ye;
  const cl = f.clat, sl = f.slat;
  const x1 = sH;
  const y1 = cH*sl - ze*cl;
  const z1 = cH*cl + ze*sl;             // = sin(высота)
  /* _v.alt — ИСТИННАЯ высота (точнее, её синус), и таковой остаётся.
     На ней держатся события, «над горизонтом» и следы; подменить её
     видимой значило бы пустить атмосферу в астрономию. */
  _v.alt = z1;
  /* А НА ЭКРАН светило идёт туда, где его видно. Воздух поднимает луч, и
     когда показ видимого включён, направление приподнимается в ТОЙ ЖЕ
     вертикальной плоскости: азимут не меняется, меняется только высота.
     Без атмосферы (Луна) или при выключенном показе не выполняется ни
     одного лишнего действия, и картинка совпадает с истинной до
     последней цифры. */
  let xп = x1, yп = y1, zп = z1;
  if (f.refract){
    const ρ = Math.hypot(x1, y1);
    if (ρ > 1e-12){                     // в зените поднимать нечего
      const hи = Math.asin(Math.max(-1, Math.min(1, z1)))/D2R;
      const dh = рефракцияГрад(hи);
      if (dh !== 0){
        const hв = (hи + dh)*D2R;
        const k = Math.cos(hв)/ρ;
        xп = x1*k; yп = y1*k; zп = Math.sin(hв);
      }
    }
  }
  _v.x = xп*f.A11 + yп*f.A12;
  _v.y = xп*f.A21 + yп*f.A22 + zп*f.A23;
  _v.z = xп*f.A31 + yп*f.A32 + zп*f.A33;
  return _v;
}
/* каталожные координаты J2000: прецессируем к дате */
function _j2000ToCamera(raH, decDeg, f){
  const a = raH*15*D2R, d = decDeg*D2R;
  const cd = Math.cos(d);
  const x0 = cd*Math.cos(a), y0 = cd*Math.sin(a), z0 = Math.sin(d);
  const P = f.prec;
  return _vecToCamera(P[0]*x0 + P[1]*y0 + P[2]*z0,
                  P[3]*x0 + P[4]*y0 + P[5]*z0,
                  P[6]*x0 + P[7]*y0 + P[8]*z0, f);
}
/* Каталожное место J2000 → экваториальные координаты ДАТЫ. Одна дверь на
   всех: рисунок звёзд, наведение, поиск сроков и карточка. Прежде их было
   несколько, и они расходились — собственное движение прикладывалось при
   рисовании, а прецессия внутри перевода в камеру, и часовой угол,
   посчитанный из каталога, врал на минуту. */
function j2000ToOfDate(raH, decDeg, jd){
  const a = raH*15*D2R, d = decDeg*D2R, cd = Math.cos(d);
  const x0 = cd*Math.cos(a), y0 = cd*Math.sin(a), z0 = Math.sin(d);
  const P = precMatrix(jd);
  const x = P[0]*x0 + P[1]*y0 + P[2]*z0;
  const y = P[3]*x0 + P[4]*y0 + P[5]*z0;
  const z = P[6]*x0 + P[7]*y0 + P[8]*z0;
  return { ra: ((Math.atan2(y, x)/D2R/15)%24 + 24)%24,
           dec: Math.asin(Math.max(-1, Math.min(1, z)))/D2R };
}

function vecToCamera(xe, ye, ze){ return _vecToCamera(xe, ye, ze, frame.flat); }
function j2000ToCamera(raH, decDeg){ return _j2000ToCamera(raH, decDeg, frame.flat); }
/* Солнце, Луна и планеты уже в равноденствии даты — прецессия не нужна */
function _ofDateToCamera(raH, decDeg, f){
  const a = raH*15*D2R, d = decDeg*D2R;
  const cd = Math.cos(d);
  return _vecToCamera(cd*Math.cos(a), cd*Math.sin(a), Math.sin(d), f);
}
function ofDateToCamera(raH, decDeg){ return _ofDateToCamera(raH, decDeg, frame.flat); }
/* вектор горизонтальной системы (x = восток-запад, y = юг, z = вверх)
   в систему камеры */
function _horizontalToCamera(g, out, f){
  out.x = g.x*f.A11 + g.y*f.A12;
  out.y = g.x*f.A21 + g.y*f.A22 + g.z*f.A23;
  out.z = g.x*f.A31 + g.y*f.A32 + g.z*f.A33;
  return out;
}
function horizontalToCamera(g, out){ return _horizontalToCamera(g, out, frame.flat); }
function _project(v, out, f){
  const k = 1/(1+v.y);
  out.x = f.cx + f.K*v.x*k;
  out.y = f.cy - f.K*v.z*k;
  return out;
}
function project(v, out){ return _project(v, out, frame.flat); }

/* ── Альмукантарат (линия постоянной высоты). Под стереографической
   проекцией это окружность — а если он проходит через полюс проекции
   (то есть при alt_камеры = -alt_линии), то прямая. Зенит в системе
   камеры: n = (0, sin h, cos h), поэтому nx = 0 и центр всегда на
   вертикальной оси экрана. ── */
function _almucantar(altDeg, f){
  const c = Math.sin(altDeg*D2R);
  const ny = f.A23, nz = f.A33;                // n = (0, sin h, cos h)
  const den = c + ny;
  if (Math.abs(den) < 1e-6){                   // вырождение: прямая
    if (Math.abs(nz) < 1e-9) return null;
    return { line:true, v:(c - ny)/(2*nz) };
  }
  const V0 = nz/den;
  const R2 = V0*V0 + (ny - c)/den;
  if (R2 <= 0) return null;
  const r = f.K*Math.sqrt(R2);
  // при почти вырожденном случае радиус уходит в 10^8; такие дуги браузеры
  // рисуют по-разному, а на этом масштабе окружность неотличима от прямой
  const diag = Math.hypot(f.w, f.h);
  if (r > 8*diag){
    if (Math.abs(nz) < 1e-9) return null;
    return { line:true, v:(c - ny)/(2*nz) };
  }
  return { line:false, x:f.cx, y:f.cy - f.K*V0, r, V0 };
}
function almucantar(altDeg){ return _almucantar(altDeg, frame.flat); }
/* проекция зенита на вертикальную ось — по ней решаем, с какой стороны небо */
function _zenithV(f){ return f.A33/(1+f.A23); }

/* заливка области «высота >= altDeg»; invert=true — её дополнение (земля).
   Ядро — по холсту и плоскому срезу кадра; обёртка над ctx/view остаётся
   непереведённым вызовам (земля, горизонт), идиом drawPolysWith. */
function _fillRegion(c, altDeg, style, invert, f){
  const g = _almucantar(altDeg, f);
  if (!g) return;
  const zv = _zenithV(f);
  c.fillStyle = style;
  if (g.line){
    const y = f.cy - f.K*g.v;
    let above = zv > g.v;                       // небо выше прямой на экране
    if (invert) above = !above;
    c.fillRect(0, above ? 0 : y, f.w, above ? Math.max(0,y) : Math.max(0,f.h-y));
    return;
  }
  let insideIsRegion = Math.abs(zv - g.V0)*f.K < g.r;
  if (invert) insideIsRegion = !insideIsRegion;
  c.beginPath();
  if (insideIsRegion){
    c.arc(g.x, g.y, g.r, 0, 7);
    c.fill();
  } else {
    c.rect(0, 0, f.w, f.h);
    c.arc(g.x, g.y, g.r, 0, 7);
    c.fill("evenodd");
  }
}
function fillRegion(altDeg, style, invert){ _fillRegion(ctx, altDeg, style, invert, frame.flat); }

function _strokeAlmucantar(c, altDeg, f){
  const g = _almucantar(altDeg, f);
  if (!g) return;
  c.beginPath();
  if (g.line){
    const y = f.cy - f.K*g.v;
    c.moveTo(0,y); c.lineTo(f.w,y);
  } else {
    c.arc(g.x, g.y, g.r, 0, 7);
  }
  c.stroke();
}
function strokeAlmucantar(altDeg){ _strokeAlmucantar(ctx, altDeg, frame.flat);
}

