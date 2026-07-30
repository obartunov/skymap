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
  draw();
});

magEl.addEventListener("input", ()=>{
  magLimit = parseFloat(magEl.value);
  magOut.innerHTML = `${magLimit.toFixed(1)}<sup>m</sup>`;
  draw();
});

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
const placeEl=document.getElementById("place");
/* Обработчика у поля не было: пользователь мог вписать координаты, а карта
   продолжала считать точку из geolocation либо московскую по умолчанию. */
placeEl.addEventListener("change", ()=>{
  const m = placeEl.value.trim()
    .match(/^([+-]?\d+(?:[.,]\d+)?)\s*[,;\s]\s*([+-]?\d+(?:[.,]\d+)?)$/);
  if (!m){ note("Место задаётся как «широта, долгота»"); return; }
  const lat = parseFloat(m[1].replace(",", ".")), lon = parseFloat(m[2].replace(",", "."));
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180){
    note("Широта до ±90°, долгота до ±180°"); return;
  }
  cam.lat = lat; cam.longiWest = -lon;
  placeEl.value = `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
  note(`Небо для ${lat.toFixed(2)}°, ${lon.toFixed(2)}°`);
  draw();
});
const dateEl=document.getElementById("date"), timeEl=document.getElementById("time"),
      timeOut=document.getElementById("timeOut"), playBtn=document.getElementById("play");

