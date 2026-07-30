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
function precMatrix(jd){
  const T = (jd - 2451545.0)/36525.0;
  const sec = 1/3600*D2R;
  const z0 = (2306.2181*T + 0.30188*T*T + 0.017998*T*T*T)*sec;
  const z  = (2306.2181*T + 1.09468*T*T + 0.018203*T*T*T)*sec;
  const th = (2004.3109*T - 0.42665*T*T - 0.041833*T*T*T)*sec;
  const cz0=Math.cos(z0), sz0=Math.sin(z0);
  const cz =Math.cos(z),  sz =Math.sin(z);
  const ct =Math.cos(th), st =Math.sin(th);
  return [ cz0*ct*cz - sz0*sz, -sz0*ct*cz - cz0*sz, -st*cz,
           cz0*ct*sz + sz0*cz, -sz0*ct*sz + cz0*cz, -st*sz,
           cz0*st,             -sz0*st,              ct ];
}

/* вектор среднего равноденствия даты -> система камеры.
   Часовой угол берём без тригонометрии на точку: при H = θ - RA
   cos(H)cos(δ) = xe·cosθ + ye·sinθ,  sin(H)cos(δ) = xe·sinθ - ye·cosθ. */
function toCamVec(xe, ye, ze){
  const cH = view.cth*xe + view.sth*ye;
  const sH = view.sth*xe - view.cth*ye;
  const cl = view.clat, sl = view.slat;
  const x1 = sH;
  const y1 = cH*sl - ze*cl;
  const z1 = cH*cl + ze*sl;             // = sin(высота)
  _v.alt = z1;
  _v.x = x1*view.A11 + y1*view.A12;
  _v.y = x1*view.A21 + y1*view.A22 + z1*view.A23;
  _v.z = x1*view.A31 + y1*view.A32 + z1*view.A33;
  return _v;
}
/* каталожные координаты J2000: прецессируем к дате */
function toCam(raH, decDeg){
  const a = raH*15*D2R, d = decDeg*D2R;
  const cd = Math.cos(d);
  const x0 = cd*Math.cos(a), y0 = cd*Math.sin(a), z0 = Math.sin(d);
  const P = view.prec;
  return toCamVec(P[0]*x0 + P[1]*y0 + P[2]*z0,
                  P[3]*x0 + P[4]*y0 + P[5]*z0,
                  P[6]*x0 + P[7]*y0 + P[8]*z0);
}
/* Солнце, Луна и планеты уже в равноденствии даты — прецессия не нужна */
function toCamNow(raH, decDeg){
  const a = raH*15*D2R, d = decDeg*D2R;
  const cd = Math.cos(d);
  return toCamVec(cd*Math.cos(a), cd*Math.sin(a), Math.sin(d));
}
/* вектор горизонтальной системы (x = восток-запад, y = юг, z = вверх)
   в систему камеры */
function camFromHoriz(g, out){
  out.x = g.x*view.A11 + g.y*view.A12;
  out.y = g.x*view.A21 + g.y*view.A22 + g.z*view.A23;
  out.z = g.x*view.A31 + g.y*view.A32 + g.z*view.A33;
  return out;
}
function project(v, out){
  const k = 1/(1+v.y);
  out.x = view.cx + view.K*v.x*k;
  out.y = view.cy - view.K*v.z*k;
  return out;
}

/* ── Альмукантарат (линия постоянной высоты). Под стереографической
   проекцией это окружность — а если он проходит через полюс проекции
   (то есть при alt_камеры = -alt_линии), то прямая. Зенит в системе
   камеры: n = (0, sin h, cos h), поэтому nx = 0 и центр всегда на
   вертикальной оси экрана. ── */
function almucantar(altDeg){
  const c = Math.sin(altDeg*D2R);
  const ny = view.A23, nz = view.A33;          // n = (0, sin h, cos h)
  const den = c + ny;
  if (Math.abs(den) < 1e-6){                   // вырождение: прямая
    if (Math.abs(nz) < 1e-9) return null;
    return { line:true, v:(c - ny)/(2*nz) };
  }
  const V0 = nz/den;
  const R2 = V0*V0 + (ny - c)/den;
  if (R2 <= 0) return null;
  const r = view.K*Math.sqrt(R2);
  // при почти вырожденном случае радиус уходит в 10^8; такие дуги браузеры
  // рисуют по-разному, а на этом масштабе окружность неотличима от прямой
  const diag = Math.hypot(view.w, view.h);
  if (r > 8*diag){
    if (Math.abs(nz) < 1e-9) return null;
    return { line:true, v:(c - ny)/(2*nz) };
  }
  return { line:false, x:view.cx, y:view.cy - view.K*V0, r, V0 };
}
/* проекция зенита на вертикальную ось — по ней решаем, с какой стороны небо */
function zenithV(){ return view.A33/(1+view.A23); }

/* заливка области «высота >= altDeg»; invert=true — её дополнение (земля) */
function fillRegion(altDeg, style, invert){
  const g = almucantar(altDeg);
  if (!g) return;
  const zv = zenithV();
  ctx.fillStyle = style;
  if (g.line){
    const y = view.cy - view.K*g.v;
    let above = zv > g.v;                       // небо выше прямой на экране
    if (invert) above = !above;
    ctx.fillRect(0, above ? 0 : y, view.w, above ? Math.max(0,y) : Math.max(0,view.h-y));
    return;
  }
  let insideIsRegion = Math.abs(zv - g.V0)*view.K < g.r;
  if (invert) insideIsRegion = !insideIsRegion;
  ctx.beginPath();
  if (insideIsRegion){
    ctx.arc(g.x, g.y, g.r, 0, 7);
    ctx.fill();
  } else {
    ctx.rect(0, 0, view.w, view.h);
    ctx.arc(g.x, g.y, g.r, 0, 7);
    ctx.fill("evenodd");
  }
}

function strokeAlmucantar(altDeg){
  const g = almucantar(altDeg);
  if (!g) return;
  ctx.beginPath();
  if (g.line){
    const y = view.cy - view.K*g.v;
    ctx.moveTo(0,y); ctx.lineTo(view.w,y);
  } else {
    ctx.arc(g.x, g.y, g.r, 0, 7);
  }
  ctx.stroke();
}

