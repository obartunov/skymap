/* Ползунки панели и строка места: величины, подписи, поле зрения, город
   и координаты.

   Вынесено из tests/menu.mjs как есть (TEST-SPLIT, Stage 2): проверки,
   их порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { html, els, сброс, arcs, fonts } from './lib/fake-dom.mjs';
import { P, К, toDome, frame, fire, slide, check, must } from './lib/harness.mjs';

/* ── ползунок звёздных величин ── */
check("mag", "ползунок «Звёзды»", () => {
  P.opt.day = false; P.rebuildFrame();
  slide("mag", 3.0); const few = frame().arcs; const m3 = P.magLimit();
  slide("mag", 6.5); const many = frame().arcs; const m65 = P.magLimit();
  must(m3 === 3.0 && m65 === 6.5, `magLimit не следует за ползунком: ${m3} и ${m65}`);
  must(many > few * 1.5, `число точек почти не изменилось: ${few} против ${many}`);
  must(els["magOut"].innerHTML.includes("6.5"), "подпись не обновилась");
  return `дуг ${few} при 3.0ᵐ и ${many} при 6.5ᵐ`;
});
/* ── ползунок размера подписей ── */
check("lbl", "ползунок «Подписи»", () => {
  P.cam.dome = true; P.cam.altitudeDeg = 30; P.rebuildFrame();
  сброс("fonts");
  slide("lbl", 50); P.draw(); const small = [...new Set(fonts.map(f=>parseInt(f)))].sort((a,b)=>a-b);
  сброс("fonts");
  slide("lbl", 150); P.draw(); const big = [...new Set(fonts.map(f=>parseInt(f)))].sort((a,b)=>a-b);
  must(small.length && big.length, "шрифты не записались");
  must(big[big.length-1] > small[small.length-1]*2, `размеры не выросли: ${small} против ${big}`);
  must(els["lblOut"].textContent === "150%", `подпись "${els["lblOut"].textContent}"`);
  slide("lbl", 80);
  return `при 50% ${small.join("/")}, при 150% ${big.join("/")} устройств. пикс.`;
});
/* ── ползунок поля зрения ── */
check("fov", "ползунок «Поле»", () => {
  toDome(false); P.rebuildFrame();          // поле живёт только в Карте
  const K0 = К().projection.K;
  slide("fov", 60); P.rebuildFrame();
  must(P.cam.dome === false, "Карта не удержалась");
  must(Math.abs(P.cam.fov - 60) < 0.6, `cam.fov = ${P.cam.fov}, ожидалось 60`);
  must(К().projection.K > K0 * 1.3, `масштаб не выросли: ${K0.toFixed(0)} -> ${К().projection.K.toFixed(0)}`);
  slide("fov", 170); P.rebuildFrame();
  must(P.cam.fov > 160, "не уменьшает обратно");
  return `K ${K0.toFixed(0)} -> при 60° ${К().projection.K.toFixed(0)}`;
});
/* ── место ── */
check("place", "кнопка «Место»", () => {
  /* кнопка показывает точку, а нажатие ставит сейчас и здесь: отдельной
     кнопки «Сейчас · здесь» больше нет */
  P.cam.date = new Date(Date.UTC(2020,0,1));
  fire("place","click");
  must(Math.abs(Date.now() - P.cam.date.getTime()) < 5000, "время не стало текущим");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  must(!/id="now"/.test(html), "отдельная кнопка «Сейчас · здесь» осталась в разметке");
  must(/<button[^>]*id="place"/.test(html), "«Место» не кнопка");
  return "нажатие = сейчас и здесь";
});
check("координаты в строке места", "ввод координат", () => {
  /* поля координат больше нет — числа принимает строка поиска места */
  slide("placeq", "59.94, 30.31", "change");
  must(Math.abs(P.cam.lat - 59.94) < 1e-6, `широта ${P.cam.lat}`);
  must(els["place"].textContent.includes("59.94"), `кнопка показывает «${els["place"].textContent}»`);
  slide("placeq", "чепуха", "change");
  must(Math.abs(P.cam.lat - 59.94) < 1e-6, "мусор не должен менять координаты");
  slide("placeq", "120, 0", "change");
  must(Math.abs(P.cam.lat - 59.94) < 1e-6, "широта больше 90 не должна приниматься");
  P.cam.lat = 55.8333; P.cam.longitudeEastDeg = 37.6167;
  els["placeq"].value = "";
  return "принимает верное, отвергает мусор и запредельное";
});
