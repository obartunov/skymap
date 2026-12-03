/* ══════════════════════════════════════════════════════════════════
   Метеорные потоки. Показываем радиант, пока поток активен, и тем
   заметнее, чем ближе к максимуму. Сила падает гауссианой от даты
   максимума, за пределами окна поток не рисуется вовсе.
   ══════════════════════════════════════════════════════════════════ */
/* Активность по солнечной долготе: ZHR ~ 10^(-B·|dlambda|), как в
   таблицах IMO. Максимум привязан к долготе, а не к календарю, поэтому
   сам смещается от года к году. */
function showerStrength(sh, date){
  return showerStrengthAtLongitude(sh, solarLon(date));
}
function showerStrengthAtLongitude(sh, lam){
  const lamMax = sh[4], B = sh[5], halfDeg = sh[6];
  let d = lam - lamMax;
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
  return activeShowersAtLongitude(solarLon(date));
}
function activeShowersAtLongitude(lam){
  const out=[];
  for (const sh of SHOWERS){
    const s = showerStrengthAtLongitude(sh, lam);
    if (s > 0.02) out.push({sh, s});
  }
  out.sort((a,b)=> b.s*b.sh[7] - a.s*a.sh[7]);
  return out;
}
/* One frame-owned scene for symbols and marks. Longitude, activity and
   projection are evaluated once, with the time and geometry of this frame.
   Keep the historical horizon and screen clipping rules. */
function deriveMeteorScene(frame){
  const lam = solarLon(frame.time.instant);
  const out = [], p = {x:0,y:0}, scratch = createCameraVector();
  for (const {sh, s} of activeShowersAtLongitude(lam)){
    const rad = showerRadiant(sh, lam);
    const v = frame.xf.j2000ToCamera(rad.ra, rad.dec, scratch);
    if (v.alt < 0 || v.y <= frame.xf.cut) continue;
    frame.xf.project(v, p);
    if (p.x < -40 || p.x > frame.viewport.width+40 ||
        p.y < -40 || p.y > frame.viewport.height+40) continue;
    out.push({ id: "shower-" + sh[0], name: {ru: sh[0], en: sh[1]},
      activity: s, radiant: rad, screen: {x:p.x,y:p.y},
      radiusPx: frame.xf.px(8, 0.3), lineWidthPx: frame.xf.hair(0.8),
      alpha: 0.30 + 0.55*s });
  }
  return out;
}
function deriveMeteorStreamMarks(frame, display){
  if (!display.layers.met || !display.layers.nam) return [];
  return frame.scene.meteors.map(m => ({ id: m.id, kind: "shower-label",
    text: {ru: `${m.name.ru} ${Math.round(m.activity*100)}%`,
           en: `${m.name.en} ${Math.round(m.activity*100)}%`},
    anchor: {...m.screen}, offsetPx: {x:0,y:-m.radiusPx*1.9},
    font: labelFont(12, frame), priority:3, colorRole:"shower-mark", action:null }));
}
function drawShowers(c, frame, display){
  if (!display.layers.met || !frame.scene.meteors.length) return;
  c.save();
  c.font = labelFont(12, frame);
  c.textAlign = "center";
  for (const m of frame.scene.meteors){
    const p = m.screen, r = m.radiusPx;
    c.globalAlpha = m.alpha;
    c.strokeStyle = "rgba(120,225,255,.9)";
    c.lineWidth = m.lineWidthPx;
    for (let k=0;k<8;k++){
      const t = k*Math.PI/4 + 0.15;
      c.beginPath();
      c.moveTo(p.x + Math.cos(t)*r*0.55, p.y + Math.sin(t)*r*0.55);
      c.lineTo(p.x + Math.cos(t)*r*1.5,  p.y + Math.sin(t)*r*1.5);
      c.stroke();
    }
  }
  c.restore();
}
