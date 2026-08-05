/* Галактики и туманности. Рисуются по своему угловому размеру и
   вытянутости: Туманность Андромеды занимает три градуса и вытянута
   почти вчетверо, Магеллановы Облака — ещё крупнее. Кружком одного
   размера их изображать нельзя, поэтому берём большую и малую оси с
   позиционным углом из OpenNGC.

   Позиционный угол отсчитывается от севера к востоку; на холсте север
   не всегда вверх — карта повёрнута камерой, — поэтому направление
   берётся не из угла напрямую, а из смещения к точке чуть севернее:
   так эллипс поворачивается вместе с небом. */

function dsoAxes(d){
  const K = view.K/90;                       // радиус на градус при малых углах
  return {a: Math.max(1.6, d[5]/60*K/2), b: Math.max(1.2, d[6]/60*K/2)};
}

/* Экранный позиционный угол J2000-объекта (D1): куда на холсте
   смотрит небесный север в этой точке. Дословно легаси: центр и точка
   на 0.25° севернее (у полюса — прижим 89.9) проецируются ОДНИМ
   кадром; atan2 в экранных осях, 0 — север вверх; если северная
   контрольная точка под горизонтом — экранный угол 0 (легаси-ветвь,
   сохранена). Каталожный угол прибавляется к экранному северу —
   потому эллипс поворачивается вместе с камерой. */
function j2000PositionAngleOnScreen(xf, ra, dec, catalogPaRad){
  const p = {x:0,y:0}, q = {x:0,y:0};
  xf.project(xf.j2000ToCamera(ra, dec), p);
  const north = xf.j2000ToCamera(ra, Math.min(89.9, dec + 0.25));
  let rot = 0;
  if (north.alt >= 0){
    xf.project(north, q);
    rot = Math.atan2(q.x - p.x, -(q.y - p.y));
  }
  return rot + catalogPaRad;
}

/* ── Сцена DSO (D1): каталог DSO — неизменяемый J2000, в кадр не
   копируется. Границы дословно легаси: предел mlim+1.0 → горизонт →
   cut → экран ±(a+10) по большой полуоси. Оси — approxAngularSizePx/2
   с легаси-полами 1.6/1.2; поджим минора max(b, 0.18a) — решение
   показа, живёт в сцене; ориентация — только здесь, renderer углов не
   считает. */
function deriveDsoScene(catalog, frame){
  const f = frame.flat, out = [];
  const dpr = f.w / Math.max(1, f.cssW || f.w);
  const p = {x:0,y:0};
  for (const d of catalog){
    const [имя, обозн, ra, dec, m, большой, малый, pa, тип] = d;
    const id = "dso:" + обозн;
    const общее = { id, entityId: id, name: имя, designation: обозн,
                    magnitude: m, catalogType: тип,
                    styleKey: тип === "G" ? "galaxy" : "nebula" };
    const спрятано = (why) => out.push({ ...общее, glyph: "hidden",
      hiddenReason: why, screen: null, majorRadiusPx: 0, minorRadiusPx: 0,
      rotationRad: 0, alpha: 0, labelEligible: false, labelOffsetPx: null,
      hitRadiusPx: 0 });
    if (m > frame.sky.mlim + 1.0){ спрятано("too-dim"); continue; }
    const v = frame.xf.j2000ToCamera(ra, dec);
    if (v.alt < 0){ спрятано("below-horizon"); continue; }
    if (v.y <= frame.xf.cut){ спрятано("behind-camera"); continue; }
    frame.xf.project(v, p);
    const a = Math.max(1.6, frame.xf.approxAngularSizePx(большой/60)/2);
    const b = Math.max(1.2, frame.xf.approxAngularSizePx(малый/60)/2);
    if (p.x < -a-10 || p.x > f.w+a+10 || p.y < -a-10 || p.y > f.h+a+10){
      спрятано("outside-viewport"); continue;
    }
    out.push({ ...общее,
      glyph: тип === "G" ? "galaxy" : "nebula", hiddenReason: null,
      screen: {x: p.x, y: p.y},
      majorRadiusPx: a, minorRadiusPx: Math.max(b, a*0.18),
      rotationRad: j2000PositionAngleOnScreen(frame.xf, ra, dec, pa*D2R),
      alpha: Math.min(0.85, Math.max(0.10, (frame.sky.mlim + 1.1 - m)/4)),
      labelEligible: !!имя && a > 7*dpr,
      labelOffsetPx: { x: 0, y: -a - 3*dpr },
      hitRadiusPx: a });
  }
  return out;
}

function drawDSO(){
  ctx.save();
  const p = {x:0, y:0}, q = {x:0, y:0};
  for (const d of DSO){
    if (d[4] > view.mlim + 1.0) continue;      // светлое небо гасит слабые
    const v = j2000ToCamera(d[2], d[3]);
    if (v.alt < 0 || v.y <= view.cut) continue;
    project(v, p);
    const ax = dsoAxes(d);
    if (p.x < -ax.a-10 || p.x > view.w+ax.a+10 ||
        p.y < -ax.a-10 || p.y > view.h+ax.a+10) continue;
    /* куда на холсте смотрит север в этой точке */
    const north = j2000ToCamera(d[2], Math.min(89.9, d[3] + 0.25));
    let rot = 0;
    if (north.alt >= 0){
      project(north, q);
      rot = Math.atan2(q.x - p.x, -(q.y - p.y));   // 0 — север вверх
    }
    const ang = rot + d[7]*D2R;
    const a = Math.min(0.85, Math.max(0.10, (view.mlim + 1.1 - d[4])/4));
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, ax.a);
    const gal = d[8] === "G";
    if (gal){
      g.addColorStop(0,   "rgba(226,226,244,.75)");
      g.addColorStop(0.5, "rgba(200,204,232,.25)");
      g.addColorStop(1,   "rgba(180,190,225,0)");
    } else {
      g.addColorStop(0,   "rgba(150,225,205,.55)");
      g.addColorStop(0.55,"rgba(120,205,215,.22)");
      g.addColorStop(1,   "rgba(110,190,215,0)");
    }
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    /* эллипс примитивом, а не преобразованием холста: заливка градиентом
       остаётся круговой, зато не трогается система координат — при
       scale() пришлось бы пересчитывать и толщины, и подписи */
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, ax.a, Math.max(ax.b, ax.a*0.18), ang, 0, 7);
    ctx.fill();
    if (opt.nam && d[0] && ax.a > 7*dprNow()){
      ctx.font = labelFont(11);
      label(d[0], p.x, p.y - ax.a - 3*dprNow(), "rgba(206,210,232,.9)", 4);
    }
  }
  ctx.restore();
}
