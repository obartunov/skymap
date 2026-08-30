/* ══════════════════════════════════════════════════════════════════
   Панель
   ══════════════════════════════════════════════════════════════════ */
const magEl=document.getElementById("mag"),   magOut=document.getElementById("magOut");
const fovEl=document.getElementById("fov"),   fovOut=document.getElementById("fovOut");

/* Обработчики обоих ползунков были потеряны при пересборке файла, и
   заметить это оказалось нечем: стенды проверяли отрисовку, а не панель. */
const lblEl=document.getElementById("lbl"), lblOut=document.getElementById("lblOut");
lblEl.addEventListener("input", ()=>{
  labelScale = (parseFloat(lblEl.value)||80)/100;
  lblOut.textContent = `${Math.round(labelScale*100)}%`;
  renderNow();
});

/* Хозяин предельной величины один: и ползунок в «Что показывать», и тап
   по плашке величин внизу карты идут сюда. Иначе панель врала бы после
   выбора на плашке — та же болезнь, что была у слоёв и у освещения. */
/* Пределы названы здесь, а не читаются у разметки: значение — дело кода,
   разметка лишь показывает его тем же числом. */
const MAG_MIN = 2, MAG_MAX = 8;
function setMagnitudeLimit(m){
  state.display.magnitudeLimit = clamp(m, MAG_MIN, MAG_MAX);
  magEl.value = String(state.display.magnitudeLimit);
  magOut.innerHTML = `${state.display.magnitudeLimit.toFixed(1)}<sup>m</sup>`;
  /* Показания прибора обновляются ЗДЕСЬ, где величина и меняется, а не в
     renderNow: тот зовётся на каждый кадр рисования, и вешать на него
     разметку значило бы трогать DOM шестьдесят раз в секунду. */
  renderNow();
}
magEl.addEventListener("input", ()=> setMagnitudeLimit(parseFloat(magEl.value)));

/* В куполе поле фиксировано, поэтому раньше ползунок просто гасился и
   не реагировал вовсе. Теперь движение ползунка выводит в свободный
   режим — так же, как это делает щипок. */
fovEl.addEventListener("input", ()=>{
  // значение снимаем ДО setDome: он переписывает fovEl.value под фактическое
  // поле купола, и чтение после него дало бы 180 вместо запрошенного
  const want = parseFloat(fovEl.value);
  if (cam.dome) setDome(false, true);
  setFov(want);
});
/* «Место» — кнопка: показывает точку, а нажатие ставит сейчас и здесь.
   Обработчик нажатия висит в time.js, где живёт useHere и время.
   Ручной ввод координат никуда не делся: строка поиска ниже принимает
   «широта, долгота» наравне с именем места — иначе с исчезновением поля
   пропала бы единственная возможность задать точку числами. */
const placeEl=document.getElementById("place");
function setPlaceLabel(lat, lon){
  placeEl.textContent = `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
}
function parseCoords(s){
  const m = s.trim().match(/^([+-]?\d+(?:[.,]\d+)?)\s*[,;\s]\s*([+-]?\d+(?:[.,]\d+)?)$/);
  if (!m) return null;
  const lat = parseFloat(m[1].replace(",", ".")), lon = parseFloat(m[2].replace(",", "."));
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return {lat, lon};
}
/* Место сменилось не выбором из списка, а координатами: их набрали
   руками или ткнули пальцем в глобус.

   Тогда СТРОКА ИМЕНИ обязана сказать правду. Прежде она молчала: стояла
   «Москва», человек тыкал в Гренландию — координаты менялись, а имя
   оставалось московским, и карта уверяла, что показывает Москву. Теперь
   имя приходит вместе с координатами: есть у точки имя — оно и пишется,
   нет имени — строка пустеет, потому что пустая честнее чужой.

   Имя необязательно: если его не передали вовсе (набранные координаты —
   человек сам сейчас пишет в этой строке), она остаётся как есть. */
function applyCoords(lat, lon, имя){
  /* Место поставил ЧЕЛОВЕК — с этого мига оно его, и закрытие явления
     его не отменяет. Дверь одна на все пути ввода места. */
  жцЧеловекТронул("место");
  cam.lat = lat; cam.longitudeEastDeg = lon;
  if (имя !== undefined){ cityEl.value = имя || ""; полеПодпись = true; }
  setPlaceLabel(lat, lon);
  note(tr({ ru: `Небо для ${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
            en: `Sky for ${lat.toFixed(2)}°, ${lon.toFixed(2)}°` }));
  renderNow();
}
const dateEl=document.getElementById("date"), timeEl=document.getElementById("time");


/* ── выбор места по имени: триграммный поиск по PLACES ──
   Список: столицы стран, центры регионов России, восьмитысячники,
   обсерватории. Данные и их проверка — data/places.js, places_check. */
const cityEl=document.getElementById("placeq"), cityRes=document.getElementById("placeqres");
/* В поле стоит подпись нынешнего места (её поставила карта), а не набор
   человека. Смотри выделитьМесто ниже. */
let полеПодпись = true;
let PLACE_TRV=null, PLACE_ALL=null;   // триграммы лениво: PLACES большой, а поле трогают не всегда
/* варианты имени порознь, как в поиске: у «Эверест (Джомолунгма)»
   триграммы всего имени размывают сходство ниже порога */
/* ── Имя точки, у которой нет автора ──────────────────────────────────
   Координаты приходят и без имени: место по умолчанию при первом
   открытии, ответ геолокации, чужая ссылка со сценой. Строка имени в
   этих случаях молчала — карта открывалась «ниоткуда», хотя стояла
   ровно на Москве.

   Правило простое: ищем ближайшее известное место, и если оно ближе
   двадцати пяти километров — его имя и пишем. Двадцать пять потому, что
   умолчание карты (55.833) отстоит от центра Москвы на девять
   километров, а человек с геолокацией в спальном районе — на пятнадцать
   двадцать; называть это Москвой честно, тем более что рядом стоят сами
   координаты. Дальше — пусто: пустая строка честнее чужого имени.

   Свободная точка на глобусе сюда НЕ приходит: там человек сам поставил
   палец мимо города, и связь с известным местом кончилась (см. earth.js).

   Лунные места не ищем вовсе: наблюдатель на Луне не бывает «в
   двадцати пяти километрах от Москвы». */
const БЛИЗКО_КМ = 25;
function имяБлизкогоМеста(lat, lon){
  if (state.observer && state.observer.body === "moon") return "";
  const D = Math.PI/180, R = 6371;
  let лучшее = null, ближе = БЛИЗКО_КМ;
  for (const p of PLACES){
    const dφ = (p[2] - lat)*D, dλ = (p[3] - lon)*D*Math.cos((p[2] + lat)/2*D);
    const км = R*Math.hypot(dφ, dλ);
    if (км < ближе){ ближе = км; лучшее = p; }
  }
  return лучшее ? tr({ ru: лучшее[0], en: лучшее[1] }) : "";
}
/* Показать место, у которого нет автора: и координаты, и имя. */
function подписатьМесто(lat, lon){
  setPlaceLabel(lat, lon);
  cityEl.value = имяБлизкогоМеста(lat, lon);
  полеПодпись = true;
}

function placeVariants(nm){
  const vs=new Set([nm]);
  const bare=nm.replace(/\s*\([^)]*\)\s*/g," ").trim();
  if (bare) vs.add(bare);
  for (const m of nm.matchAll(/\(([^)]*)\)/g)) vs.add(m[1]);
  /* и каждое слово порознь — иначе «пулково» не найдёт «Пулковскую
     обсерваторию»: триграммы второго слова топят сходство ниже порога.
     Это word_similarity из pg_trgm, а не гибкость на глаз. */
  for (const w of nm.split(/[\s,()]+/)) if (w.length>3) vs.add(w);
  return [...vs];
}
function placeMatch(q){
  const raw=q.trim().toLowerCase();
  if (!raw) return [];
  if (!PLACE_ALL) PLACE_ALL = PLACES.concat(
    /* Лунные места идут наравне с земными: тем же триграммным поиском,
       в том же списке. «Луна, Тихо» и просто «тихо» находят одно и то же.
       Тело помечено пятым полем — по нему выбор и переставляет
       наблюдателя с Земли на Луну. */
    (window.PLACES_MOON||[]).map(m => [`Луна, ${m[0]}`, `Moon, ${m[1]}`, m[2], m[3], "moon"]));
  if (!PLACE_TRV) PLACE_TRV = PLACE_ALL.map(p=>
    placeVariants(p[0]).concat(placeVariants(p[1])).map(trigrams));
  const qt=trigrams(raw), out=[];
  for (let i=0;i<PLACE_ALL.length;i++){
    const p=PLACE_ALL[i];
    const nl=p[0].toLowerCase(), el=p[1].toLowerCase();
    let bonus=0;
    if (nl.startsWith(raw)||el.startsWith(raw)) bonus=2;
    else if (nl.includes(raw)||el.includes(raw)) bonus=1;
    let sim=0, cov=0;
    for (const t of PLACE_TRV[i]){
      const v=similarity(qt,t); if (v>sim) sim=v;
      const c=coverage(qt,t);   if (c>cov) cov=c;
    }
    /* допускаем по любой из двух мер, упорядочиваем по похожести */
    if (!bonus && sim<TRGM_LIMIT && cov<COVER_LIMIT) continue;
    out.push({p, s:bonus+sim});
  }
  out.sort((a,b)=> b.s-a.s || a.p[0].length-b.p[0].length);
  return out.slice(0,8).map(x=>x.p);
}
let cityList=[];
function renderCity(){
  if (!cityList.length){ cityRes.hidden=true; cityRes.innerHTML=""; return; }
  cityRes.innerHTML = cityList.map((p,i)=>
    `<li data-i="${i}"><span>${p[0]}<span class="kind">  ${p[1]}</span></span>`+
    `<span class="kind">${p[4]}</span></li>`).join("");
  cityRes.hidden=false;
}
/* координаты, введённые в строку поиска, применяются сразу: место
   в списке искать незачем, точка уже названа числами */
function tryCoords(){
  const c = parseCoords(cityEl.value);
  if (!c) return false;
  applyCoords(c.lat, c.lon);
  cityList=[]; cityRes.hidden=true; cityRes.innerHTML="";
  /* координаты применены — строка стала подписью этого места */
  полеПодпись = true;
  return true;
}
function pickPlace(p){
  if (!p) return;
  /* Выбор места переставляет и ТЕЛО: широта с долготой без него ничего
     не значат — у Луны и ось другая, и вращение своё, и воздуха нет. */
  const место = { latitudeDeg: p[2], longitudeEastDeg: p[3] };
  Object.assign(state.observer,
    p[4] === "moon" ? createMoonObserver(место) : createEarthObserver(место));
  setPlaceLabel(p[2], p[3]);
  cityEl.value = p[0];
  полеПодпись = true;
  cityList=[]; cityRes.hidden=true; cityRes.innerHTML="";
  note(`${tr({ ru: p[0], en: p[1] })}: ${p[2].toFixed(2)}°, ${p[3].toFixed(2)}°`);
  renderNow();
}
/* При открытии карта уже стоит на своём умолчании — скажем, на чём
   именно. Прежде строка молчала, и небо было «ниоткуда». */
подписатьМесто(cam.lat, cam.longitudeEastDeg);

/* Поле служит сразу двумя вещами: показывает, ГДЕ сейчас стоит карта, и
   принимает новое место. На телефоне из-за этого выходил вздор: тап
   ставит курсор, а не выделяет, и набранное дописывалось к стоящему
   имени — «МоскваНовос». Список отвечал на такую строку Москвой (по
   началу слова), а на «59.94, 30.31КГО» не отвечал вовсе, и человек
   видел, что поиск сломался.

   Различаются два состояния поля. ПОДПИСЬ — в нём стоит имя или
   координаты нынешнего места, поставленные картой; такое содержимое при
   первом касании ВЫДЕЛЯЕТСЯ, и первый же набранный знак его заменяет.
   НАБОР — человек уже правит строку сам; тогда касание ставит курсор,
   как в любом поле, и дописать середину слова по-прежнему можно.

   Выделение просят и на отпускании пальца: мобильный браузер ставит
   курсор ПОСЛЕ фокуса, и выделение, сделанное только в focus, он тут же
   снимает. */
function выделитьМесто(){
  if (!полеПодпись) return;
  try { cityEl.select(); } catch { /* поле ещё не в документе */ }
}
cityEl.addEventListener("focus", выделитьМесто);
cityEl.addEventListener("pointerup", выделитьМесто);

cityEl.addEventListener("input", ()=>{
  полеПодпись = false;                    // дальше строку ведёт человек
  /* похоже на координаты — список не показываем: искать нечего */
  if (parseCoords(cityEl.value)){ cityList=[]; cityRes.hidden=true; return; }
  cityList=placeMatch(cityEl.value); renderCity();
});
cityEl.addEventListener("change", ()=>{ tryCoords(); });
cityEl.addEventListener("keydown", e=>{
  if (e.key==="Enter"){
    if (!tryCoords()) pickPlace(cityList[0] || placeMatch(cityEl.value)[0]);
    e.preventDefault();
  }
  else if (e.key==="Escape"){ cityList=[]; cityRes.hidden=true; cityEl.blur(); }
  e.stopPropagation();
});
cityRes.addEventListener("click", e=>{
  const li=e.target.closest("li"); if(li) pickPlace(cityList[+li.dataset.i]);
});


/* Орган выбора кометы. Кнопка НЕ пишет ни дату, ни камеру, ни поля
   каталога — она зовёт публичное действие. Выключенное появление не
   меняет состояние вовсе: у него нет решения, и притворяться нечем. */
function выбратьКомету(id, apparitionId){
  const р = goToComet(id, apparitionId);
  const now = document.getElementById("cometNow");
  if (!р){                                   // недоступное появление
    if (now) now.textContent = tr({ ru: "Кометы", en: "Comets" });
    return null;
  }
  const п = cometApparition(id, apparitionId);
  const дата = new Date(cam.date);
  if (now) now.textContent = `${tr(п.comet.name)} · ${дата.getUTCFullYear()}`;
  const pick = document.getElementById("cometPick");
  if (pick) pick.removeAttribute("open");
  return р;
}
{
  for (const кн of document.querySelectorAll("[data-comet]")){
    /* Обработчик вешается и на выключенную кнопку намеренно: она обязана
       МОЛЧАТЬ, а не отсутствовать. Стенд проверяет именно молчание. */
    кн.addEventListener("click", () => {
      if (кн.disabled) return;
      выбратьКомету(кн.dataset.comet, кн.dataset.apparition || null);
    });
  }
}
