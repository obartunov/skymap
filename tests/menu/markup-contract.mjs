/* Сторож разметки: есть ли в приборе орган, про который ни один стенд не
   знает? Вопрос ОБЩИЙ, поэтому и файл общий — разложить его по
   тематическим стендам нельзя: каждый из них видит свою часть, а забытая
   кнопка живёт как раз в промежутке между ними.

   Идёт последним: список проверенных id набирается по ходу всех стендов,
   и раньше их окончания вопрос задавать нечему. */
import { ids } from './lib/fake-dom.mjs';
import { checked, отметитьПровал } from './lib/harness.mjs';

/* ── ничего не забыто? ── */
const panelIds = [...ids].filter(id =>
  !["sky","note","topbar","hud","hudDir","hudSub","panel","altbar","azbar","hint",
    "magOut","fovOut","timeOut","dimOut","dimRow","qres"].includes(id));
const missed = panelIds.filter(id => !checked.has(id));
console.log("");
if (missed.length){
  отметитьПровал(`элементы без проверки: ${missed.join(", ")}`);
} else {
  console.log(`  ok    все ${panelIds.length} элементов панели покрыты`);
}
