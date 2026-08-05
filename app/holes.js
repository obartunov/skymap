/* ══════════════════════════════════════════════════════════════════
   Чёрные дыры. Глазом не видна ни одна — слой показывает направление:
   где центр Галактики, где Лебедь X-1. Знак нарисован как тёмный диск
   в светлом кольце, чтобы не путался ни со звездой, ни с объектом.
   ══════════════════════════════════════════════════════════════════ */
/* ── Сцена чёрных дыр (S1): каталог HOLES — неизменяемый J2000, в кадр
   не копируется. Третий статический случай ОТЛИЧАЕТСЯ от K/D: предела
   по величине НЕТ вовсе — дыры видны при любом небе (величина в
   каталоге относится к спутнику, а не к самой дыре, и в отборе не
   участвовала); экранный запас постоянный ±30, не от размера символа;
   размер глифа один на всех — px(3.2, 0.35). Порядок остальных границ
   легаси: горизонт → cut → экран. */
function deriveHoleScene(catalog, frame){
  const f = frame.flat, out = [];
  const r = frame.xf.px(3.2, 0.35);
  const p = {x:0,y:0};
  for (const H of catalog){
    const [имя, обозн, ra, dec] = H;
    const id = "hole:" + обозн;
    const общее = { id, entityId: id, name: имя, designation: обозн,
                    styleKey: "black-hole" };
    const спрятано = (why) => out.push({ ...общее, glyph: "hidden",
      hiddenReason: why, screen: null, radiusPx: 0, ringRadiusPx: 0,
      alpha: 1, ringWidthPx: 0, labelEligible: false, labelOffsetPx: null,
      hitRadiusPx: 0 });
    const v = frame.xf.j2000ToCamera(ra, dec);
    if (v.alt < 0){ спрятано("below-horizon"); continue; }
    if (v.y <= frame.xf.cut){ спрятано("behind-camera"); continue; }
    frame.xf.project(v, p);
    if (p.x < -30 || p.x > f.w+30 || p.y < -30 || p.y > f.h+30){
      спрятано("outside-viewport"); continue;
    }
    out.push({ ...общее, glyph: "event-horizon", hiddenReason: null,
      screen: {x: p.x, y: p.y}, radiusPx: r, ringRadiusPx: r*1.7,
      alpha: 1, ringWidthPx: frame.xf.hair(0.9),
      labelEligible: !!имя, labelOffsetPx: { x: 0, y: -r*2.6 },
      hitRadiusPx: r*1.7 });          // ловим по нарисованному кольцу
  }
  return out;
}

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

