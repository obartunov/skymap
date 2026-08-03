/* ══════════════════════════════════════════════════════════════════
   Чёрные дыры. Глазом не видна ни одна — слой показывает направление:
   где центр Галактики, где Лебедь X-1. Знак нарисован как тёмный диск
   в светлом кольце, чтобы не путался ни со звездой, ни с объектом.
   ══════════════════════════════════════════════════════════════════ */
function drawHoles(){
  const p={x:0,y:0};
  ctx.save();
  ctx.font = labelFont(12);
  ctx.textAlign="center";
  const r = px(3.2, 0.35);
  for (const H of HOLES){
    const v=j2000ToCamera(H[2],H[3]);
    if (v.alt<0 || v.y<=view.cut) continue;
    project(v,p);
    if (p.x<-30||p.x>view.w+30||p.y<-30||p.y>view.h+30) continue;
    ctx.fillStyle="#05070a";
    ctx.beginPath(); ctx.arc(p.x,p.y,r,0,7); ctx.fill();
    ctx.strokeStyle="rgba(190,170,255,.85)";
    ctx.lineWidth=hair(0.9);
    ctx.beginPath(); ctx.arc(p.x,p.y,r*1.7,0,7); ctx.stroke();
    if (opt.nam){
      ctx.fillStyle="rgba(198,180,255,.85)";
      label(H[0], p.x, p.y - r*2.6, ctx.fillStyle, 5);
    }
  }
  ctx.restore();
}

