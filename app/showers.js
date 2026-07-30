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
function activeShowers(date){
  const out=[];
  for (const sh of SHOWERS){
    const s = showerStrength(sh, date);
    if (s > 0.02) out.push({sh, s});
  }
  out.sort((a,b)=> b.s*b.sh[7] - a.s*a.sh[7]);
  return out;
}
function drawShowers(){
  const act = activeShowers(cam.date);
  if (!act.length) return;
  const p={x:0,y:0};
  ctx.save();
  ctx.font = labelFont(12);
  ctx.textAlign="center";
  for (const {sh, s} of act){
    const v = toCam(sh[2], sh[3]);
    if (v.alt < 0 || v.y <= view.cut) continue;
    project(v,p);
    if (p.x<-40||p.x>view.w+40||p.y<-40||p.y>view.h+40) continue;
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
    if (opt.nam){
      ctx.fillStyle = "rgba(150,230,255,.92)";
      label(`${sh[0]} ${Math.round(s*100)}%`, p.x, p.y - r*1.9, ctx.fillStyle, 3);
    }
  }
  ctx.restore();
}

