/* Звёздные скопления. Рисуются размытым пятном по фактическому угловому
   размеру: Плеяды и Гиады занимают на небе градусы, и кружком одного
   размера их не изобразить. Порог видимости — тот же предел неба, что у
   звёзд: в светлом небе остаются только самые яркие.

   Форма разная по существу: шаровое — сгущение к центру, рассеянное —
   рыхлое кольцо точек, скопление с туманностью — ещё и слабый ореол.
   Точки рассеянного раскладываются по устойчивому псевдослучайному
   ряду от координат, чтобы картинка не дрожала между кадрами. */

function clusterRadius(sizeMin){
  /* угловой размер в радиус на холсте: view.K — радиус поля 90 градусов
     в куполе, значит один градус даёт K/90 при малых углах */
  return Math.max(2.2, (sizeMin/60) * (view.K/90) );
}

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
    const общее = { id, entityId: id, name: имя, designation: обозн,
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

function drawClusters(){
  ctx.save();
  const p = {x:0, y:0};
  const dpr = dprNow();
  for (const c of CLUSTERS){
    const m = c[4];
    if (m > view.mlim + 0.5) continue;          // светлое небо гасит слабые
    const v = j2000ToCamera(c[2], c[3]);
    if (v.alt < 0 || v.y <= view.cut) continue;
    project(v, p);
    const r = clusterRadius(c[5]);
    if (p.x < -r-10 || p.x > view.w+r+10 || p.y < -r-10 || p.y > view.h+r+10) continue;
    const a = Math.min(0.9, Math.max(0.12, (view.mlim + 0.6 - m)/3));
    const glob = c[6] === "GCl";
    ctx.globalAlpha = a;
    if (glob){
      /* шаровое: сгущение к центру */
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, "rgba(240,244,230,.95)");
      g.addColorStop(0.45, "rgba(220,230,205,.35)");
      g.addColorStop(1, "rgba(200,215,190,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    } else {
      if (c[6] === "Cl+N"){
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r*1.4);
        g.addColorStop(0, "rgba(150,205,215,.22)");
        g.addColorStop(1, "rgba(150,205,215,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, r*1.4, 0, 7); ctx.fill();
      }
      /* рассеянное: рыхлая горстка точек, числом по яркости */
      const n = Math.max(5, Math.min(22, Math.round(26 - 2.4*m)));
      const dot = Math.max(0.7, 1.15*dpr*0.6);
      ctx.fillStyle = "rgba(236,242,228,.85)";
      const seed = c[2]*13 + c[3];
      for (let k=0;k<n;k++){
        const t = jitter(seed, k)*6.2832;
        const q = Math.sqrt(jitter(seed, k+100))*r;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(t)*q, p.y + Math.sin(t)*q, dot, 0, 7);
        ctx.fill();
      }
    }
    /* подпись — только у названных и достаточно крупных на холсте;
       раскладчик сам отбросит те, что налезают на чужие */
    if (opt.nam && c[0] && r > 6*dpr){
      ctx.font = labelFont(11);
      label(c[0], p.x, p.y - r - 3*dpr, "rgba(200,214,196,.9)", 4);
    }
  }
  ctx.restore();
}
