/* ══════════════════════════════════════════════════════════════════
   Старт
   ══════════════════════════════════════════════════════════════════ */
syncTimeInputs();
syncAim();
/* на телефоне — сразу своё небо */
if (matchMedia("(pointer:coarse)").matches) useHere(true);
fovEl.value = fovShown().toFixed(0); fovOut.textContent = `${fovShown().toFixed(0)}°`;
magOut.innerHTML=`${state.display.magnitudeLimit.toFixed(1)}<sup>m</sup>`;
/* Поворот экрана: одного resize мало — 100dvh и safe-area обновляются
   с задержкой, поэтому пересчитываем ещё и после orientationchange, и по
   visualViewport, если он есть. */
addEventListener("resize", resize);
addEventListener("orientationchange", ()=>{ resize(); setTimeout(resize, 250); });
if (window.visualViewport) visualViewport.addEventListener("resize", resize);
/* ResizeObserver ловит любое изменение размера, в том числе то, о котором
   события окна не сообщают: сворачивание панели браузера, поворот в
   webview, появление клавиатуры. */
if (window.ResizeObserver) new ResizeObserver(()=>{
  const vp = viewportSize();
  if (vp.w !== inputViewport.cssW || vp.h !== inputViewport.cssH) resize();
}).observe(document.body);
resize();
