/* Прицеливание: куда смотрит камера после наведения на объект.

   Вынесено из tests/menu.mjs как есть (TEST-SPLIT, Stage 2): проверки,
   их порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { html, исходникInput, els } from './lib/fake-dom.mjs';
import { P, slide, check, must } from './lib/harness.mjs';

/* ── прицеливание ── */
check("alt", "ползунок высоты", () => {
  slide("alt", 70);
  must(Math.abs(P.cam.altitudeDeg - 70) < 1e-6, `cam.altitudeDeg = ${P.cam.altitudeDeg}`);
  return "70°";
});
check("нет ползунка направления", "убран в комментарий", () => {
  /* Повторял протяжку по небу, шкалы не имел, а полосу во всю ширину
     занимал. Направление задаётся протяжкой, стрелками и показанием в
     шапке. Требуем, чтобы он не вернулся в разметку незаметно. */
  must(!/<input[^>]*id="az"/.test(html), "ползунок направления снова в разметке");
  /* Проводка закомментирована в ИСХОДНИКЕ: в поставку комментарии не
     едут (BUILD-CLEAN-0), и искать их в собранном файле бессмысленно. */
  must(/\/\* Проводка ползунка направления/.test(исходникInput),
       "проводка ползунка не закомментирована");
  // а поворот по-прежнему возможен и показание за ним следует
  P.cam.azimuthNorthDeg = 180; P.rebuildFrame(); P.draw();
  const was = els["hudDir"].textContent;
  P.cam.azimuthNorthDeg = 90; P.rebuildFrame(); P.draw();   // восток
  must(els["hudDir"].textContent !== was, "показание направления не изменилось");
  must(/^В\s+ 90°$/.test(els["hudDir"].textContent.replace(/\u00a0/g," ")) ||
       els["hudDir"].textContent.trim().startsWith("В"),
       `показание «${els["hudDir"].textContent}»`);
  P.cam.azimuthNorthDeg = 180; P.rebuildFrame();
  return "разметка и проводка закомментированы, поворот работает";
});
