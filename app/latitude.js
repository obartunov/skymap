/* ── Ползунок широты: перенести наблюдателя по своему меридиану ────────

   Ручка делает ровно одно: ставит state.latlab.latitudeDeg. Больше её
   не делает НИЧЕГО — ни камеры, ни времени, ни долготы, ни места
   человека. Всё остальное перестраивается само, потому что кадр неба и
   крестик на карте Земли читают то же самое значение (lib/latlab.js).

   Один хозяин и один путь обновления: событие ползунка → значение →
   просьба о кадре. Никаких отдельных дорог для карты Земли и для неба —
   иначе они разъехались бы на кадр, и человек увидел бы крестик на
   одной широте, а небо на другой.

   Ползунок — обычный <input type=range>, а не своя тяга. Так он даром
   получает клавиатуру (стрелки, PageUp/PageDown, Home/End), понимает
   палец и мышь и не требует своего разбора жестов. */

const латПолоса = document.getElementById("latRail");
const латПолзунок = document.getElementById("latSlide");
const латЧисло = document.getElementById("latRead");
const латДомой = document.getElementById("latHome");
const латКнопка = document.getElementById("latLab");

function латПодпись(){
  const φ = state.latlab.latitudeDeg;
  if (!Number.isFinite(φ)){ латЧисло.value = "—"; return; }
  /* Полушарие буквой, а не знаком: «−55.8°» на карте неба читается как
     минус чего-то, а «55.8° ю» — как место. */
  const буква = φ > 0 ? tr({ ru: "с", en: "N" })
              : φ < 0 ? tr({ ru: "ю", en: "S" }) : "";
  латЧисло.value = `${Math.abs(φ).toFixed(1)}°${буква ? " " + буква : ""}`;
}

/* Единственная дверь установки. Всё, что двигает широту опыта, — и
   ползунок, и «моя широта», и открытие опыта — идёт сюда. */
function латПоставить(φ){
  const знач = Math.max(-90, Math.min(90, φ));
  state.latlab.latitudeDeg = знач;
  if (латПолзунок.value !== String(знач)) латПолзунок.value = String(знач);
  латПодпись();
  renderNow();
}

function латОткрыть(){
  if (state.latlab.active) return;
  state.latlab.active = true;
  латПолоса.hidden = false;
  латКнопка.setAttribute("aria-pressed", "true");
  /* Опыт начинается ТАМ, ГДЕ ЧЕЛОВЕК: он должен сперва узнать своё небо,
     а уже потом уехать от него. */
  латПоставить(state.observer.latitudeDeg);
}

function латЗакрыть(){
  if (!state.latlab.active) return;
  state.latlab.active = false;
  латПолоса.hidden = true;
  латКнопка.setAttribute("aria-pressed", "false");
  /* Восстанавливать нечего: пользовательское состояние не менялось ни
     разу за весь опыт. */
  renderNow();
}

латКнопка.addEventListener("click", () => {
  state.latlab.active ? латЗакрыть() : латОткрыть();
});
латПолзунок.addEventListener("input", () => латПоставить(parseFloat(латПолзунок.value)));
латДомой.addEventListener("click", () => латПоставить(state.observer.latitudeDeg));
