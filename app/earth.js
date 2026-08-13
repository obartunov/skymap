/* ── Земля: где стоит наблюдатель ─────────────────────────────────────
   Не раздел программы и не географическая подсистема. Это ВТОРОЙ ВЗГЛЯД
   на то же состояние карты:

           { абсолютное время, наблюдатель }
                        |
              +---------+---------+
              |                   |
             НЕБО               ЗЕМЛЯ
      что наблюдатель видит   где он стоит и где сейчас день

   Отсюда все решения ниже.

   Своего времени у Земли НЕТ: терминатор считается по тому же мигу, что
   и небо, поэтому ход времени двигает его сам собой, без единой строки
   про анимацию.

   Своего наблюдателя у неё тоже нет. Пока человек примеряет точку,
   настоящий наблюдатель НЕ ТРОГАЕТСЯ: примерка живёт в отдельной
   переменной `примерка`, и только «Смотреть отсюда» переносит её в
   наблюдателя прежним хозяином — applyCoords. «Отмена» не меняет
   ничего, потому что менять было нечего.

   Список известных мест остался как был: город — быстрый выбор, глобус
   — любая точка. Своя база названий здесь не заводится: у произвольной
   точки имени нет и не должно быть, у неё есть широта и долгота. */

const ЗЕМЛЯ_НОЧЬ = "rgba(2,6,20,0.62)";   // ночь темнее, но материки читаемы
const ЗЕМЛЯ_ШАГ  = 1;                     // градус долготы на точку терминатора

let земляОткрыта = false;
let примерка = null;                      // { lat, lon } — только примерка
let земляТянут = false;
let земляПрям = null;                     // где лежит картинка, в пикселях холста
const земляХолст = document.getElementById("earth");
/* Картинка заводится тем же способом, что и прочие узлы карты, —
   document.createElement: своего пути в DOM у Земли нет. */
const земляПодложка = document.createElement("img");
let земляГотова = false;
земляПодложка.addEventListener("load", () => { земляГотова = true; renderNow(); });
if (window.EARTH_MAP) земляПодложка.src = window.EARTH_MAP;

/* ── Подсолнечная точка ───────────────────────────────────────────────
   Та же эфемерида Солнца, что и у неба (sunPos), и то же гринвичское
   звёздное время. Параллельной астрономии для Земли не заводится: две
   эфемериды разошлись бы, и разошлись бы молча.

   Наблюдателя здесь нет НАРОЧНО: терминатор — про Землю и время, а не
   про то, откуда смотрят. Сдвинуть точку наблюдения и увидеть другую
   границу дня было бы ложью. */
function subsolarPoint(instant){
  const jd = julianDay(instant);
  const s = sunPos(jd);
  const lon = ((((s.ra - gmst(instant))*15) % 360) + 540) % 360 - 180;
  return { lat: s.dec, lon };
}

/* Широта терминатора на данной долготе: там, где высота Солнца ноль.
       sin(h) = sin φ · sin δ + cos φ · cos δ · cos H = 0
   отсюда  tan φ = −cos H / tan δ.
   У равноденствий δ → 0, tan δ → 0, и широта уходит в ±90° — это не
   поломка, а верный ответ: граница дня становится парой меридианов, а
   заливка ниже вырождается ровно в половину карты. Особого случая для
   равноденствия поэтому не нужно. */
function terminatorLat(lonDeg, sub){
  const H = (lonDeg - sub.lon)*D2R;
  return Math.atan(-Math.cos(H)/Math.tan(sub.lat*D2R))/D2R;
}

/* ── Где лежит картинка ───────────────────────────────────────────────
   Карта равнопромежуточная, 2:1, и растягивать её нельзя: точка, взятая
   пальцем, обязана попасть туда же, куда смотрит глаз. Поэтому картинка
   вписывается в свободную область кадра с полями, а поля потом
   вычитаются при переводе экрана в координаты. Область — та же, что у
   неба: отступы берутся из кадра, второго источника размеров нет. */
function earthImageRect(frame){
  const л = frame.layout;
  const верх = л.topInset, низ = л.h - л.botInset;
  const ширинаОбл = л.w, высотаОбл = Math.max(1, низ - верх);
  const w = Math.min(ширинаОбл, высотаОбл*2);
  const h = w/2;
  return { x: (ширинаОбл - w)/2, y: верх + (высотаОбл - h)/2, w, h };
}

/* Экран → координаты. Обратное — earthXY. Обе стороны считаются от
   ОДНОГО прямоугольника картинки, а не от холста: иначе поля увели бы
   точку. */
function earthLatLon(px, py, прям){
  const lon = 360*(px - прям.x)/прям.w - 180;
  const lat = 90 - 180*(py - прям.y)/прям.h;
  return { lat: Math.max(-90, Math.min(90, lat)),
           lon: ((((lon + 180) % 360) + 360) % 360) - 180 };
}
function earthXY(lat, lon, прям){
  return { x: прям.x + прям.w*(lon + 180)/360,
           y: прям.y + прям.h*(90 - lat)/180 };
}

function drawEarth(frame){
  if (!земляОткрыта) return;
  const c = земляХолст.getContext("2d");
  const л = frame.layout;
  if (земляХолст.width !== л.w || земляХолст.height !== л.h){
    земляХолст.width = л.w; земляХолст.height = л.h;
  }
  земляХолст.style.width = л.cssW + "px";
  земляХолст.style.height = л.cssH + "px";
  const прям = земляПрям = earthImageRect(frame);
  c.setTransform(1,0,0,1,0,0);
  c.clearRect(0, 0, л.w, л.h);
  c.fillStyle = "#05080c";
  c.fillRect(0, 0, л.w, л.h);
  if (земляГотова) c.drawImage(земляПодложка, прям.x, прям.y, прям.w, прям.h);

  /* Ночная сторона: от терминатора до тёмного полюса. Тёмен тот полюс,
     что противоположен склонению Солнца. */
  const sub = subsolarPoint(cam.date);
  const тёмныйЮг = sub.lat >= 0;
  c.save();
  c.beginPath();
  c.rect(прям.x, прям.y, прям.w, прям.h);
  c.clip();
  c.beginPath();
  for (let lon = -180; lon <= 180; lon += ЗЕМЛЯ_ШАГ){
    const φ = terminatorLat(lon, sub);
    const т = earthXY(φ, lon, прям);
    if (lon === -180) c.moveTo(т.x, т.y); else c.lineTo(т.x, т.y);
  }
  const край = тёмныйЮг ? прям.y + прям.h : прям.y;
  c.lineTo(прям.x + прям.w, край);
  c.lineTo(прям.x, край);
  c.closePath();
  c.fillStyle = ЗЕМЛЯ_НОЧЬ;
  c.fill();
  c.restore();

  /* Метка примерки. Рисуется поверх ночи: на тёмной стороне она обязана
     оставаться видимой — по ней и понимают, день там сейчас или ночь. */
  if (примерка){
    const т = earthXY(примерка.lat, примерка.lon, прям);
    const r = Math.max(6, л.w*0.012);
    c.save();
    c.lineWidth = Math.max(1.5, л.w*0.002);
    c.strokeStyle = "#05080c";
    c.beginPath(); c.arc(т.x, т.y, r, 0, 2*Math.PI); c.stroke();
    c.strokeStyle = "#ffcc33";
    c.beginPath(); c.arc(т.x, т.y, r*0.62, 0, 2*Math.PI); c.stroke();
    c.beginPath();
    c.moveTo(т.x - r*1.6, т.y); c.lineTo(т.x - r*0.9, т.y);
    c.moveTo(т.x + r*0.9, т.y); c.lineTo(т.x + r*1.6, т.y);
    c.moveTo(т.x, т.y - r*1.6); c.lineTo(т.x, т.y - r*0.9);
    c.moveTo(т.x, т.y + r*0.9); c.lineTo(т.x, т.y + r*1.6);
    c.stroke();
    c.restore();
  }
}

/* ── Показания и органы ───────────────────────────────────────────────
   Кнопки стоят в нижней полосе, рядом с прочими органами, а не поверх
   карты: карта — то, по чему целятся пальцем, и закрывать её нельзя. */
const земляПолоса = document.getElementById("earthbar");
const земляЧисла  = document.getElementById("earthcoords");
function земляПодпись(){
  if (!примерка || !земляЧисла) return;
  const {lat, lon} = примерка;
  земляЧисла.textContent =
    `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? "с" : "ю"}. ш. · `
  + `${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? "в" : "з"}. д.`;
}
function земляСтавь(lat, lon){
  примерка = { lat, lon };
  земляПодпись();
  renderNow();
}

function openEarth(){
  if (земляОткрыта) return;
  земляОткрыта = true;
  примерка = { lat: cam.lat, lon: cam.longitudeEastDeg };
  земляХолст.hidden = false;
  земляПолоса.hidden = false;
  setMenu(false);
  земляПодпись();
  renderNow();
}
function closeEarth(){
  земляОткрыта = false;
  земляТянут = false;
  примерка = null;
  земляХолст.hidden = true;
  земляПолоса.hidden = true;
  renderNow();
}
function applyEarth(){
  if (!примерка) return closeEarth();
  const {lat, lon} = примерка;
  /* Тело переставляется вместе с точкой: широта с долготой на Луне
     значат другое. Дальше — прежний хозяин координат, applyCoords: он же
     пишет показания места и перестраивает кадр. */
  Object.assign(state.observer, createEarthObserver({ latitudeDeg: lat, longitudeEastDeg: lon }));
  closeEarth();
  applyCoords(lat, lon);
}

/* ── Палец ────────────────────────────────────────────────────────────
   Тем же способом, что и везде в карте: pointer-события и захват
   указателя. Своей архитектуры жестов не заводится, а от выделения
   текста и перетаскивания картинки спасает touch-action: none и
   preventDefault на pointerdown — как у стрелок времени. */
if (земляХолст){
  земляХолст.addEventListener("pointerdown", (e) => {
    if (!земляОткрыта || !земляПрям) return;
    e.preventDefault();
    земляТянут = true;
    if (земляХолст.setPointerCapture && e.pointerId !== undefined)
      земляХолст.setPointerCapture(e.pointerId);
    const т = canvasPointFromClient(e.clientX, e.clientY);
    const к = earthLatLon(т.x, т.y, земляПрям);
    земляСтавь(к.lat, к.lon);
  });
  земляХолст.addEventListener("pointermove", (e) => {
    if (!земляТянут || !земляПрям) return;
    const т = canvasPointFromClient(e.clientX, e.clientY);
    const к = earthLatLon(т.x, т.y, земляПрям);
    земляСтавь(к.lat, к.lon);
  });
  const отпустить = () => { земляТянут = false; };
  земляХолст.addEventListener("pointerup", отпустить);
  земляХолст.addEventListener("pointercancel", отпустить);
}
{
  const вход = document.getElementById("earthPick");
  if (вход) вход.addEventListener("click", openEarth);
  const да = document.getElementById("earthApply");
  if (да) да.addEventListener("click", applyEarth);
  const нет = document.getElementById("earthCancel");
  if (нет) нет.addEventListener("click", closeEarth);
}
