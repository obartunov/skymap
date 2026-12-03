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
    const [имя, англ, ra, dec] = H;
    const id = "hole:" + англ;
    /* У чёрных дыр второе поле — не обозначение, а английское имя
       («Лебедь X-1» и «Cygnus X-1»), и подпись просто берёт своё. */
    const общее = { id, entityId: id, name: tr({ ru: имя, en: англ }, frame.render.lang), designation: англ,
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

/* Renderer чёрных дыр (S2): исполняет сцену — тёмный диск и
   фиолетовое кольцо горизонта событий. Ни каталога, ни проекций, ни
   пределов внутри. */
function drawHoleLayer(c, holeScene, display){
  if (!display.layers.bh) return;
  const живые = holeScene.filter(H => H.glyph !== "hidden");
  if (!живые.length) return;
  c.save();
  for (const H of живые){
    const p = H.screen;
    c.fillStyle = "#05070a";
    c.beginPath(); c.arc(p.x, p.y, H.radiusPx, 0, 7); c.fill();
    c.strokeStyle = "rgba(190,170,255,.85)";
    c.lineWidth = H.ringWidthPx;
    c.beginPath(); c.arc(p.x, p.y, H.ringRadiusPx, 0, 7); c.stroke();
  }
  c.restore();
}

/* Метки чёрных дыр (S3) и объектные цели (S4): единый договор. Легаси:
   ворота слоя bh есть у обоих, nam гасит только подписи. */
function deriveHoleMarks(holeScene, display, fontFor = labelFont){
  const marks = [];
  if (!display.layers.bh || !display.layers.nam) return marks;
  for (const H of holeScene){
    if (H.glyph === "hidden" || !H.labelEligible) continue;
    marks.push({ id: "mark:" + H.id, entityId: H.entityId, kind: "hole-label",
                 text: H.name, anchor: { ...H.screen },
                 offsetPx: { ...H.labelOffsetPx },
                 colorRole: "hole-mark", font: fontFor(12),
                 priority: 5, action: null });
  }
  return marks;
}
function deriveHoleObjectTargets(holeScene, display){
  const out = [];
  if (!display.layers.bh) return out;
  for (const H of holeScene){
    if (H.glyph === "hidden") continue;
    out.push({ id: H.id, kind: "hole", entityId: H.entityId,
               anchor: { ...H.screen }, hitRadiusPx: H.hitRadiusPx });
  }
  return out;
}

