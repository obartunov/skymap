/* ══════════════════════════════════════════════════════════════════
   Ход исследования

   Механизма здесь ровно столько, чтобы вести человека по шагам: сцену
   ставит showEvent по названному рецепту, явление считает движок явлений,
   а этот файл только спрашивает, ждёт действия и открывает объяснение.
   Ни астрономии, ни выборок, ни траекторий, ни кэша — если они здесь
   когда-нибудь появятся, значит исследование полезло в движок.

   Главное правило записано в одном месте — «Почему?» закрыто, пока
   человек сам не изменил названную шагом величину. Готовое объяснение
   до опыта не работает: его читают и забывают.
   ══════════════════════════════════════════════════════════════════ */

/* Что считается попыткой. Три величины, потому что трогать на карте
   можно ровно три вещи: время в пределах суток, дату и место. */
const СЛЕЖКА = {
  "час":  () => Math.round(state.time.instant.getTime()/60000),      // минуты
  "дата": () => Math.floor(state.time.instant.getTime()/86400000),   // сутки
  "место": () => `${state.observer.latitudeDeg.toFixed(3)},`
               + `${state.observer.longitudeEastDeg.toFixed(3)}`,
};

const studyBox   = document.getElementById("study");
const studyStep  = document.getElementById("studyStep");
const studyQ     = document.getElementById("studyQ");
const studyTry   = document.getElementById("studyTry");
const studyWatch = document.getElementById("studyWatch");
const studyWhy   = document.getElementById("studyWhy");
const studyWhyBtn= document.getElementById("studyWhyBtn");
const studyPrev  = document.getElementById("studyPrev");
const studyNext  = document.getElementById("studyNext");
const studyClose = document.getElementById("studyClose");

let ход = null;   // {study, i, отметка} — идущее исследование или ничего

function шагИсследования(){ return ход ? ход.study.steps[ход.i] : null; }

/* Попытка засчитана, если названная шагом величина отличается от той,
   что была в миг постановки шага. Сравниваем со снимком, а не с
   умолчанием: человек мог прийти на шаг уже с чужой датой. */
function попыткаСделана(){
  const шаг = шагИсследования();
  if (!шаг) return false;
  const мера = СЛЕЖКА[шаг.меняем];
  return !!мера && мера() !== ход.отметка;
}

function startStudy(study){
  ход = { study, i: 0, отметка: null };
  поставитьШаг();
}

function поставитьШаг(){
  const шаг = шагИсследования();
  const рецепт = (window.EVENTS || []).find(e => e.id === шаг.явление);
  if (!рецепт){ note(`шаг исследования зовёт неизвестное явление «${шаг.явление}»`, 4000);
                endStudy(); return; }
  showEvent(рецепт);
  /* Снимок берём ПОСЛЕ установки сцены: рецепт сам ставит время и место,
     и без этого его собственная правка засчиталась бы за попытку. */
  const мера = СЛЕЖКА[шаг.меняем];
  ход.отметка = мера ? мера() : null;
  studyWhy.hidden = true;
  syncStudy();
}

function nextStudyStep(){
  if (!ход || ход.i + 1 >= ход.study.steps.length) return;
  ход.i++; поставитьШаг();
}
function prevStudyStep(){
  if (!ход || ход.i === 0) return;
  ход.i--; поставитьШаг();
}
function endStudy(){
  ход = null;
  studyBox.hidden = true;
  setPhenomenon(null);
  renderNow();
}

/* Карточка обновляется тем же тактом, что и показания: и то и другое —
   про то, что на карте прямо сейчас. Только так кнопка «Почему?»
   откроется в тот миг, когда человек сдвинул дату, а не после нажатия
   ещё чего-нибудь. */
function syncStudy(){
  if (!ход){ if (!studyBox.hidden) studyBox.hidden = true; return; }
  const шаг = шагИсследования();
  studyBox.hidden = false;
  studyStep.textContent = `${ход.study.name} · шаг ${ход.i+1} из ${ход.study.steps.length}`;
  studyQ.textContent = шаг.вопрос;
  studyTry.textContent = шаг.попробуй;
  studyWatch.textContent = шаг.наблюдай;
  const можно = попыткаСделана();
  studyWhyBtn.disabled = !можно && studyWhy.hidden;
  studyWhyBtn.textContent = studyWhy.hidden
    ? (можно ? "Почему?" : `Сначала попробуй: ${шаг.меняем}`)
    : "Скрыть объяснение";
  studyPrev.disabled = ход.i === 0;
  studyNext.disabled = ход.i + 1 >= ход.study.steps.length;
}

studyWhyBtn.addEventListener("click", ()=>{
  if (!ход) return;
  if (studyWhy.hidden && !попыткаСделана()){
    note("Сначала попробуй сам — объяснение откроется после этого", 2500);
    return;
  }
  studyWhy.hidden = !studyWhy.hidden;
  studyWhy.textContent = шагИсследования().почему;
  syncStudy();
});
studyNext.addEventListener("click", nextStudyStep);
studyPrev.addEventListener("click", prevStudyStep);
studyClose.addEventListener("click", endStudy);

/* Список исследований в панели — из данных, как и список явлений. */
{
  const box = document.getElementById("studiesList");
  const счёт = document.getElementById("studiesN");
  const список = window.STUDIES || [];
  счёт.textContent = список.length ? `${список.length}` : "";
  for (const st of список){
    const b = document.createElement("button");
    b.className = "t"; b.id = "st-" + st.id;
    b.textContent = st.name;
    b.title = st.note || "";
    b.addEventListener("click", ()=>{
      startStudy(st);
      document.getElementById("studies").removeAttribute("open");
    });
    box.appendChild(b);
  }
}
