/* ══════════════════════════════════════════════════════════════════
   Галактические сверхновые. Показываем, где вспыхивали: SN 1006 была
   ярче всего, что человек записал, а Крабовидная туманность — остаток
   вспышки 1054 года, которую видели днём три недели.
   ══════════════════════════════════════════════════════════════════ */
/* ── Сцена сверхновых (SN1): каталог SNE — неизменяемый J2000, в кадр
   не копируется. Предела по величине НЕТ (как у дыр): величина в
   максимуме — содержимое подписи и карточки, а не фильтр видимости.
   hasRecordedOutburst — СТАТИЧЕСКОЕ свойство записи (в каталоге 99
   значит «вспышку не наблюдали»), от времени кадра не зависит; магия
   индекса и числа 90 живёт только здесь, в переходнике каталога.
   Границы легаси: горизонт → cut → экран ±30. */
function _snHasRecordedOutburst(S){ return S[5] < 90; }
function deriveSupernovaScene(catalog, frame){
  const f = frame.flat, out = [];
  const R = frame.xf.px(4, 0.35);
  const p = {x:0,y:0};
  for (const S of catalog){
    const [имя, обозн, ra, dec, год, пик, остаток] = S;
    const видели = _snHasRecordedOutburst(S);
    const id = "sn:" + обозн;
    /* Второе поле у сверхновых — английское имя, а не обозначение
       («Сверхновая Кеплера» и «Kepler's SN»): подпись берёт своё. */
    const общее = { id, entityId: id, name: tr({ ru: имя, en: обозн }, frame.render.lang), designation: обозн,
                    peakMagnitude: пик, hasRecordedOutburst: видели,
                    styleKey: "supernova" };
    const спрятано = (why) => out.push({ ...общее, glyph: "hidden",
      hiddenReason: why, screen: null, radiusPx: 0, alpha: 0,
      rayWidthPx: 0, labelEligible: false, labelOffsetPx: null, hitRadiusPx: 0 });
    const v = frame.xf.j2000ToCamera(ra, dec);
    if (v.alt < 0){ спрятано("below-horizon"); continue; }
    if (v.y <= frame.xf.cut){ спрятано("behind-camera"); continue; }
    frame.xf.project(v, p);
    if (p.x < -30 || p.x > f.w+30 || p.y < -30 || p.y > f.h+30){
      спрятано("outside-viewport"); continue;
    }
    out.push({ ...общее, glyph: "supernova", hiddenReason: null,
      screen: {x: p.x, y: p.y}, radiusPx: R,
      alpha: видели ? 0.95 : 0.5,          // ненаблюдавшаяся — приглушена
      rayWidthPx: frame.xf.hair(0.8),
      labelEligible: !!имя, labelOffsetPx: { x: 0, y: -R*2.1 },
      hitRadiusPx: frame.xf.px(16, 0.14) });   // ловим по всей звёздочке
  }
  return out;
}

/* Renderer сверхновых (SN2): четыре луча через центр, толщина, alpha и
   радиус — из сцены. Каталога, пределов и проекций внутри нет. */
function drawSupernovaLayer(c, supernovaScene, display){
  if (!display.layers.sn) return;
  const живые = supernovaScene.filter(S => S.glyph !== "hidden");
  if (!живые.length) return;
  c.save();
  for (const S of живые){
    const p = S.screen, R = S.radiusPx;
    c.globalAlpha = S.alpha;
    c.strokeStyle = "rgba(255,190,120,.92)";
    c.lineWidth = S.rayWidthPx;
    for (let k = 0; k < 4; k++){
      const t = k*Math.PI/4;
      c.beginPath();
      c.moveTo(p.x - Math.cos(t)*R, p.y - Math.sin(t)*R);
      c.lineTo(p.x + Math.cos(t)*R, p.y + Math.sin(t)*R);
      c.stroke();
    }
  }
  c.restore();
}

/* Метка сверхновой (SN3): текст дословно легаси — имя целиком и блеск
   в максимуме со знаком; у ненаблюдавшейся — только имя. */
function formatSupernovaMark(item){
  return item.hasRecordedOutburst
    ? `${item.name} · ${item.peakMagnitude > 0 ? "+" : ""}${item.peakMagnitude}ᵐ`
    : item.name;
}
function deriveSupernovaMarks(supernovaScene, display, fontFor = labelFont){
  const marks = [];
  if (!display.layers.sn || !display.layers.nam) return marks;
  for (const S of supernovaScene){
    if (S.glyph === "hidden" || !S.labelEligible) continue;
    marks.push({ id: "mark:" + S.id, entityId: S.entityId, kind: "supernova-label",
                 text: formatSupernovaMark(S), anchor: { ...S.screen },
                 offsetPx: { ...S.labelOffsetPx },
                 colorRole: "supernova-mark", font: fontFor(12),
                 priority: 5, action: null });
  }
  return marks;
}

/* Объектные цели сверхновых (SN4): ворота слоя sn, nam безучастен;
   попадание по всей звёздочке — иначе попасть можно только в центр. */
function deriveSupernovaObjectTargets(supernovaScene, display){
  const out = [];
  if (!display.layers.sn) return out;
  for (const S of supernovaScene){
    if (S.glyph === "hidden") continue;
    out.push({ id: S.id, kind: "supernova", entityId: S.entityId,
               anchor: { ...S.screen }, hitRadiusPx: S.hitRadiusPx });
  }
  return out;
}
