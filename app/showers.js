/* ══════════════════════════════════════════════════════════════════
   Метеорные потоки. Показываем радиант, пока поток активен, и тем
   заметнее, чем ближе к максимуму. Сила падает гауссианой от даты
   максимума, за пределами окна поток не рисуется вовсе.
   ══════════════════════════════════════════════════════════════════ */
/* Активность по солнечной долготе: ZHR ~ 10^(-B·|dlambda|), как в
   таблицах IMO. Максимум привязан к долготе, а не к календарю, поэтому
   сам смещается от года к году. */
function solarLon(date){
  return sunLambda(julianDay(date));
}
function showerStrength(sh, date){
  const lamMax = sh[4], B = sh[5], halfDeg = sh[6];
  let d = solarLon(date) - lamMax;
  if (d >  180) d -= 360;
  if (d < -180) d += 360;
  if (Math.abs(d) > halfDeg) return 0;
  return Math.pow(10, -B*Math.abs(d));
}
/* Радиант на данную долготу Солнца: линейная интерполяция по узлам
   Table 6 IMO [lambda, RA(град), Dec(град)], за краями узлового
   диапазона — крайний узел. Узлов нет (Дракониды) — радиант
   неподвижен. Лямбда разворачивается к диапазону узлов, потому что
   у Квадрантид окно активности пересекает 0 град. */
function showerRadiant(sh, lam){
  const nd = sh[8];
  if (!nd || !nd.length) return {ra: sh[2], dec: sh[3]};
  let x = lam;
  if (x < nd[0][0] - 180) x += 360;
  if (x > nd[nd.length-1][0] + 180) x -= 360;
  if (x <= nd[0][0]) return {ra: nd[0][1]/15, dec: nd[0][2]};
  const last = nd[nd.length-1];
  if (x >= last[0]) return {ra: last[1]/15, dec: last[2]};
  let i = 0;
  while (nd[i+1][0] < x) i++;
  const a = nd[i], b = nd[i+1], t = (x - a[0])/(b[0] - a[0]);
  return {ra: (a[1] + t*(b[1]-a[1]))/15, dec: a[2] + t*(b[2]-a[2])};
}
function activeShowers(date){
  const out=[];
  for (const sh of SHOWERS){
    const s = showerStrength(sh, date);
    if (s > 0.02) out.push({sh, s});
  }
  out.sort((a,b)=> b.s*b.sh[7] - a.s*a.sh[7]);
  return out;
}
/* L1b: подпись потока — обычная марка. Каталог, календарная активность,
   радиант и проекция не тронуты: сюда переехала ровно строка подписи,
   вместе с прежними кеглем 12 и приоритетом 3. */
function deriveMeteorStreamMarks(frame, display){
  if (!display.layers.met || !display.layers.nam) return [];
  const act = activeShowers(cam.date);
  const out = [], p = {x:0,y:0};
  const lam = solarLon(cam.date);
  for (const {sh, s} of act){
    const rad = showerRadiant(sh, lam);
    const v = frame.xf.j2000ToCamera(rad.ra, rad.dec);
    if (v.alt < 0 || v.y <= frame.xf.cut) continue;
    frame.xf.project(v, p);
    if (p.x < -40 || p.x > frame.viewport.width+40 ||
        p.y < -40 || p.y > frame.viewport.height+40) continue;
    const r = frame.xf.px(8, 0.3);
    out.push({ id: "shower-" + sh[0], kind: "shower-label",
               /* Пара, а не готовая строка: астрономия языка не знает, переводит
                  нормализатор марки. */
               text: { ru: `${sh[0]} ${Math.round(s*100)}%`,
                       en: `${sh[1]} ${Math.round(s*100)}%` },
               anchor: { x: p.x, y: p.y }, offsetPx: { x: 0, y: -r*1.9 },
               font: labelFont(12), priority: 3,
               colorRole: "shower-mark", action: null });
  }
  return out;
}

function drawShowers(frame){
  const act = activeShowers(cam.date);
  if (!act.length) return;
  const p={x:0,y:0};
  const lam = solarLon(cam.date);
  ctx.save();
  ctx.font = labelFont(12);
  ctx.textAlign="center";
  for (const {sh, s} of act){
    const rad = showerRadiant(sh, lam);
    const v = frame.xf.j2000ToCamera(rad.ra, rad.dec);
    if (v.alt < 0 || v.y <= frame.xf.cut) continue;
    frame.xf.project(v,p);
    if (p.x < -40 || p.x > frame.viewport.width+40 ||
        p.y < -40 || p.y > frame.viewport.height+40) continue;
    const r = px(8, 0.3);
    const a = 0.30 + 0.55*s;
    ctx.globalAlpha = a;
    ctx.strokeStyle = "rgba(120,225,255,.9)";
    ctx.lineWidth = hair(0.8);
    // радиант рисуем расходящимися штрихами: так он и выглядит на небе
    for (let k=0;k<8;k++){
      const t = k*Math.PI/4 + 0.15;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(t)*r*0.55, p.y + Math.sin(t)*r*0.55);
      ctx.lineTo(p.x + Math.cos(t)*r*1.5,  p.y + Math.sin(t)*r*1.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

