/* ══════════════════════════════════════════════════════════════════
   Ось времени внизу экрана (проба TIME-NAV)

   Управление временем было разбросано: ползунок суток вверху, поле в
   панели, «Пуск» со своим промежутком. Здесь проверяется другая мысль:
   время — самостоятельная ось внизу, под большим пальцем, и работает
   она всегда, идёт ход или нет.

   Две величины, которые НЕЛЬЗЯ смешивать:

     окно навигации  — сколько времени видно на оси (сутки, год, тысяча
                       лет). Это про рассматривание.
     скорость хода   — сколько времени проходит за секунду показа. Это
                       про движение.

   Окно тысяча лет со скоростью десять лет в секунду — законное
   сочетание, и ни одна из величин не выводится из другой.

   Настоящее время карты по-прежнему одно — cam.date. Второго счётчика
   тут нет: и рука, и ход двигают тот же самый миг.

   Страницы. Ползунок живёт внутри окна, у которого стабильные границы:
   сутки — от местной полуночи до следующей, месяц — от первого числа,
   век — от круглого года. Правило одно и наименьшее: единица времени
   считается от своего начала отсчёта, а окно из N единиц прижимается к
   кратному N. Поэтому тысячелетия идут 1000–2000, 2000–3000, а пятьсот
   лет — 1500–2000, 2000–2500, а не «пятьсот лет вокруг сегодня».

   Границы считаются в ЧАСАХ ПОКАЗА (SCENE-0.1): сутки наблюдателя, а не
   гринвичские. Астрономия по-прежнему видит только абсолютный миг. */

const NAV_PRESETS = [
  { label: "1 час",     value: 1,    unit: "hour"  },
  { label: "6 часов",   value: 6,    unit: "hour"  },
  { label: "сутки",     value: 1,    unit: "day"   },
  { label: "месяц",     value: 1,    unit: "month" },
  { label: "год",       value: 1,    unit: "year"  },
  { label: "10 лет",    value: 10,   unit: "year"  },
  { label: "100 лет",   value: 100,  unit: "year"  },
  { label: "1000 лет",  value: 1000, unit: "year"  },
];
const NAV_UNIT_MS = { second: 1000, minute: 60000, hour: 3600000, day: 86400000 };

function navSpan(){ return state.time.navSpan; }

/* Год и месяц у Date считаются с оговорками (двузначный год уезжает в
   девятнадцатый век), поэтому собираем миг явно. */
function мигИзЧастей(y, mo, dd, z){
  const d = new Date(0);
  d.setUTCFullYear(y, mo, dd);
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime() - z;
}

/* Страница окна: где начинается и где кончается то, что сейчас на оси.
   Считается от мига, а не хранится — поэтому «уехал за край» и «сменил
   страницу» это одно и то же событие, и рассинхронизироваться нечему. */
function navPage(instant, span){
  const s = span || navSpan();
  const сдвиг = (state.time.displayOffsetMin === null || state.time.displayOffsetMin === undefined)
    ? -new Date(instant).getTimezoneOffset()*60000
    : state.time.displayOffsetMin*60000;
  const t = +instant;
  const п = показания(new Date(t));
  if (s.unit === "month"){
    const N = Math.max(1, Math.round(s.value));
    const мес = п.y*12 + п.mo;
    const блок = Math.floor(мес/N)*N;
    const start = мигИзЧастей(Math.floor(блок/12), блок%12, 1, сдвиг);
    const end   = мигИзЧастей(Math.floor((блок + N)/12), (блок + N)%12, 1, сдвиг);
    return { start, end };
  }
  if (s.unit === "year"){
    const N = Math.max(1, Math.round(s.value));
    const блок = Math.floor(п.y/N)*N;
    return { start: мигИзЧастей(блок, 0, 1, сдвиг),
             end:   мигИзЧастей(блок + N, 0, 1, сдвиг) };
  }
  const L = Math.round(s.value * NAV_UNIT_MS[s.unit]);
  if (s.unit === "day"){
    /* Суточные окна прижимаются к суткам показа: номер суток от начала
       отсчёта, прижатый к кратному N. */
    const сутки = Math.floor((t + сдвиг)/86400000);
    const блок = Math.floor(сутки/Math.max(1, Math.round(s.value)))*Math.max(1, Math.round(s.value));
    const start = блок*86400000 - сдвиг;
    return { start, end: start + L };
  }
  /* Меньше суток: от местной полуночи целыми окнами. Последнее окно
     суток может перешагнуть полночь, если сутки на него не делятся —
     это честнее, чем обрезать окно вдвое. */
  const полночь = мигИзЧастей(п.y, п.mo, п.dd, сдвиг);
  const k = Math.floor((t - полночь)/L);
  const start = полночь + k*L;
  return { start, end: start + L };
}

/* Положение мига внутри страницы, 0…1. */
function navPosition(instant, span){
  const p = navPage(instant, span);
  return (instant - p.start)/(p.end - p.start);
}

/* Ручное движение: доля внутри страницы. За краем нарочно есть запас —
   потянув дальше конца, попадаешь в начало следующей страницы, и лента
   ощущается непрерывной, хотя внутри это страницы. Рука останавливает
   ход: иначе миг тянут двое. */
function navScrub(доля){
  const p = navPage(cam.date);
  stopPlay();
  cam.date = new Date(Math.round(p.start + доля*(p.end - p.start)));
  syncTimeInputs();
  renderNow();
  return cam.date;
}

/* Страница вперёд или назад: миг переносится на ту же долю в соседней. */
function navPageStep(dir){
  const p = navPage(cam.date);
  const доля = navPosition(cam.date, null);
  stopPlay();
  const край = dir > 0 ? p.end : p.start - 1;
  const соседняя = navPage(new Date(край));
  cam.date = new Date(Math.round(соседняя.start + доля*(соседняя.end - соседняя.start)));
  syncTimeInputs();
  renderNow();
  return cam.date;
}

/* Смена масштаба миг НЕ трогает: это временной зум, а не перемотка. */
function setNavSpan(span){
  state.time.navSpan = { value: span.value, unit: span.unit };
  syncNav();
  return state.time.navSpan;
}

/* Подпись окна: то же слово, каким его называют в списке. */
function navSpanLabel(span){
  const s = span || navSpan();
  const готовое = NAV_PRESETS.find(p => p.value === s.value && p.unit === s.unit);
  if (готовое) return готовое.label;
  const меры = { second: "с", minute: "мин", hour: "ч", day: "сут",
                 month: "мес", year: "лет" };
  return `${s.value} ${меры[s.unit]}`;
}

/* Подписи концов страницы — по её длине: у суток час, у века год. */
function navEdgeLabels(p, span){
  const s = span || navSpan();
  const крупно = s.unit === "year" || s.unit === "month" ||
                 (s.unit === "day" && s.value > 1);
  const конец = (мс) => {
    const ч = показания(new Date(мс));
    if (s.unit === "year" && s.value >= 10) return String(ч.y);
    if (крупно) return `${ч.dd}.${p2(ч.mo+1)}.${ч.y}`;
    return `${p2(ч.h)}:${p2(ч.mi)}`;
  };
  return [конец(p.start), конец(p.end)];
}

{
  const dock  = document.getElementById("timedock");
  const bar   = document.getElementById("navBar");
  const from  = document.getElementById("navFrom");
  const to    = document.getElementById("navTo");
  const here  = document.getElementById("navHere");
  const prev  = document.getElementById("navPrev");
  const next  = document.getElementById("navNext");
  const play  = document.getElementById("navPlay");
  const pick  = document.getElementById("navSpan");
  const list  = document.getElementById("navSpanList");
  const now   = document.getElementById("navSpanNow");
  const free  = document.getElementById("navFree");
  const rate  = document.getElementById("navRate");

  /* Список окон — из данных, чтобы кнопка и подпись не разошлись. */
  for (const п of NAV_PRESETS){
    const b = document.createElement("button");
    b.className = "t"; b.id = "nav-" + п.unit + "-" + п.value;
    b.textContent = п.label;
    b.addEventListener("click", ()=>{
      setNavSpan(п);
      pick.removeAttribute("open");
    });
    list.appendChild(b);
  }
  free.addEventListener("keydown", e => e.stopPropagation());
  free.addEventListener("change", ()=>{
    const п = parseTimeSpan(free.value);
    if (!п){
      if (free.value.trim()) note("Напиши, например: 500 лет, 17 месяцев, 90 минут", 3000);
      return;
    }
    setNavSpan(п);
    free.value = "";
    pick.removeAttribute("open");
  });

  bar.addEventListener("input", ()=>{
    navScrub(+bar.value/10000);
  });
  prev.addEventListener("click", ()=> navPageStep(-1));
  next.addEventListener("click", ()=> navPageStep(+1));
  play.addEventListener("click", ()=> state.playback.running ? stopPlay() : startPlay());
  /* Скорость хода — своя величина и свой хозяин (список «Ход» в панели).
     Здесь она только показана: два хозяина одной величины однажды
     разошлись бы. */
  rate.addEventListener("click", ()=>
    note("Скорость хода задаётся в панели, строка «Ход» — окно оси и скорость независимы", 3500));

  /* Показания оси обновляются тем же тактом, что и остальные: ось
     показывает нынешний миг, кто бы его ни двигал — рука или ход. */
  syncNav = function(){
    const p = navPage(cam.date);
    const доля = (cam.date - p.start)/(p.end - p.start);
    if (document.activeElement !== bar) bar.value = String(Math.round(доля*10000));
    const [a, b] = navEdgeLabels(p);
    from.textContent = a; to.textContent = b;
    const ч = показания(cam.date);
    here.textContent = `${ч.dd} ${MONTHS_GEN[ч.mo]} ${ч.y}, ${p2(ч.h)}:${p2(ч.mi)}`;
    now.textContent = navSpanLabel();
    play.textContent = state.playback.running ? "❚❚" : "▶";
    rate.textContent = spanLabel(state.playback.spanSec) + "/с";
    dock.hidden = false;
  };
  /* Двух ручных скрубберов быть не должно: верхний ползунок остаётся
     показанием — он движется вместе со временем, но времени не двигает.
     Проба ради того и затеяна, чтобы понять, нужен ли он вообще. */
  const верхний = document.getElementById("runBar");
  if (верхний){
    верхний.disabled = true;
    верхний.setAttribute("aria-disabled", "true");
  }
  syncNav();
}
