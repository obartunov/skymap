/* ВРЕМЕННЫЙ стендовый помощник размеров (V5c2a).
   Существует только в стендах: в dist его нет и быть не должно —
   сторож сборки в frame.mjs это проверяет.

   Договор односторонний:
       inputViewport (будущий источник истины)
             ↓
       legacy view (временное зеркало непереведённого кода)
   Обратного хода нет: помощник НИЧЕГО не читает из view в вызов.
   Он не зовёт ни updateView, ни deriveFrame — стенд решает сам, когда
   строить кадр, иначе порядок «поставить размер → построить кадр»
   перестанет быть видимым в тексте стенда.

   Точка смерти: когда стенды перестанут держаться за legacy view,
   помощник превращается в прямой вызов P.setInputViewport.

   Отступы обязательны явно там, где стенд исторически шёл на отступах,
   не отвечающих его же cssH: молчаливый пересчёт insetsFor сдвинул бы
   геометрию кадра при переносе. */
export function видДляСтенда(P, must){
  return function вид(cssW, cssH, dpr, отступы){
    const vp = P.setInputViewport(отступы
      ? { cssW, cssH, dpr, topInset: отступы.top, botInset: отступы.bot }
      : { cssW, cssH, dpr });
    /* помощник не пассивная обёртка: каждый вызов подтверждает, что
       зеркало действительно легло — иначе стенд молча поехал бы на
       старых размерах */
    must(vp && P.view.w === vp.w && P.view.h === vp.h
         && P.view.cssW === vp.cssW && P.view.cssH === vp.cssH
         && P.view.topInset === vp.topInset && P.view.botInset === vp.botInset,
         `вид: зеркало не легло, вход ${JSON.stringify(vp)} против view `
         + `${P.view.w}x${P.view.h} css ${P.view.cssW}x${P.view.cssH} `
         + `отступы ${P.view.topInset}/${P.view.botInset}`);
    return vp;
  };
}
