/* Звёздные скопления. Рисуются размытым пятном по фактическому угловому
   размеру: Плеяды и Гиады занимают на небе градусы, и кружком одного
   размера их не изобразить. Порог видимости — тот же предел неба, что у
   звёзд: в светлом небе остаются только самые яркие.

   Форма разная по существу: шаровое — сгущение к центру, рассеянное —
   рыхлое кольцо точек, скопление с туманностью — ещё и слабый ореол.
   Точки рассеянного раскладываются по устойчивому псевдослучайному
   ряду от координат, чтобы картинка не дрожала между кадрами. */


/* устойчивый разброс точек: тот же ряд при тех же координатах */
function jitter(seed, k){
  const x = Math.sin(seed*12.9898 + k*78.233) * 43758.5453;
  return x - Math.floor(x);
}

/* ── Сцена скоплений (K1): каталог CLUSTERS — неизменяемый J2000, в
   кадр НЕ копируется; сцена рождается из каталога и кадра. Границы
   дословно легаси и в легаси-порядке: предел mlim+0.5 → горизонт →
   cut → экран ±(r+10). Три глифа по типу каталога; jitterSeed — тот же
   ra*13+dec; labelEligible — имя есть и пятно крупнее 6*dpr (это
   условия старого renderer, nam-ворота — дело меток). hitRadiusPx —
   всё пятно: в Плеяды попадают по россыпи, не по центру. */
function deriveClusterScene(catalog, frame){
  const f = frame.flat, out = [];
  const dpr = f.w / Math.max(1, f.cssW || f.w);
  const p = {x:0,y:0};
  for (const c of catalog){
    const [имя, обозн, ra, dec, m, размер, тип] = c;
    const id = "cluster:" + обозн;
    const общее = { id, entityId: id, name: имяНеба(имя, обозн, frame.render.lang), designation: обозн,
                    magnitude: m, catalogType: тип };
    const спрятано = (why) => out.push({ ...общее, glyph: "hidden",
      hiddenReason: why, screen: null, radiusPx: 0, alpha: 0,
      pointCount: 0, dotPx: 0, jitterSeed: 0,
      labelEligible: false, labelOffsetPx: null, hitRadiusPx: 0 });
    if (m > frame.sky.mlim + 0.5){ спрятано("too-dim"); continue; }
    const v = frame.xf.j2000ToCamera(ra, dec);
    if (v.alt < 0){ спрятано("below-horizon"); continue; }
    if (v.y <= frame.xf.cut){ спрятано("behind-camera"); continue; }
    frame.xf.project(v, p);
    const r = Math.max(2.2, frame.xf.approxAngularSizePx(размер/60));
    if (p.x < -r-10 || p.x > f.w+r+10 || p.y < -r-10 || p.y > f.h+r+10){
      спрятано("outside-viewport"); continue;
    }
    out.push({ ...общее,
      glyph: тип === "GCl" ? "globular" : тип === "Cl+N" ? "cluster-nebula" : "open",
      hiddenReason: null, screen: {x: p.x, y: p.y}, radiusPx: r,
      alpha: Math.min(0.9, Math.max(0.12, (frame.sky.mlim + 0.6 - m)/3)),
      pointCount: тип === "GCl" ? 0
                 : Math.max(5, Math.min(22, Math.round(26 - 2.4*m))),
      dotPx: Math.max(0.7, 1.15*dpr*0.6),
      jitterSeed: ra*13 + dec,
      labelEligible: !!имя && r > 6*dpr,
      labelOffsetPx: { x: 0, y: -r - 3*dpr },
      hitRadiusPx: r });
  }
  return out;
}

/* Renderer скоплений (K2): исполняет сцену — три глифа, все числа и
   решения из неё. jitter — чистый детерминированный помощник
   renderer'а: рыхлость россыпи — это манера рисования, не состояние.
   Ни каталога, ни пределов, ни проекций внутри. */
function drawClusterLayer(c, clusterScene, display){
  if (!display.layers.cl) return;
  const живые = clusterScene.filter(к => к.glyph !== "hidden");
  if (!живые.length) return;
  c.save();
  for (const к of живые){
    const p = к.screen, r = к.radiusPx;
    c.globalAlpha = к.alpha;
    if (к.glyph === "globular"){
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, "rgba(240,244,230,.95)");
      g.addColorStop(0.45, "rgba(220,230,205,.35)");
      g.addColorStop(1, "rgba(200,215,190,0)");
      c.fillStyle = g;
      c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill();
      continue;
    }
    if (к.glyph === "cluster-nebula"){
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r*1.4);
      g.addColorStop(0, "rgba(150,205,215,.22)");
      g.addColorStop(1, "rgba(150,205,215,0)");
      c.fillStyle = g;
      c.beginPath(); c.arc(p.x, p.y, r*1.4, 0, 7); c.fill();
    }
    c.fillStyle = "rgba(236,242,228,.85)";
    for (let k = 0; k < к.pointCount; k++){
      const t = jitter(к.jitterSeed, k)*6.2832;
      const q = Math.sqrt(jitter(к.jitterSeed, k+100))*r;
      c.beginPath();
      c.arc(p.x + Math.cos(t)*q, p.y + Math.sin(t)*q, к.dotPx, 0, 7);
      c.fill();
    }
  }
  c.restore();
}
/* Метки скоплений (K3): единый договор — anchor, action:null (карточку
   открывает объектный указатель; канала нажатий у подписей не было).
   Право на подпись решено сценой (labelEligible), здесь только ворота
   слоёв. */
function deriveClusterMarks(clusterScene, display, fontFor = labelFont){
  const marks = [];
  if (!display.layers.cl || !display.layers.nam) return marks;
  for (const к of clusterScene){
    if (к.glyph === "hidden" || !к.labelEligible) continue;
    marks.push({ id: "mark:" + к.id, entityId: к.entityId, kind: "cluster-label",
                 text: к.name, anchor: { ...к.screen },
                 offsetPx: { ...к.labelOffsetPx },
                 colorRole: "cluster-mark", font: fontFor(11),
                 priority: 4, action: null });
  }
  return marks;
}

/* Объектные цели скоплений (K3): дословно легаси — ворота слоя cl
   (в отличие от планет, старый указатель скопления БЕЗ слоя не ловил),
   nam безучастен, попадание по всему пятну (hitRadiusPx = radiusPx). */
function deriveClusterObjectTargets(clusterScene, display){
  const out = [];
  if (!display.layers.cl) return out;
  for (const к of clusterScene){
    if (к.glyph === "hidden") continue;
    out.push({ id: к.id, kind: "cluster", entityId: к.entityId,
               anchor: { ...к.screen }, hitRadiusPx: к.hitRadiusPx });
  }
  return out;
}
