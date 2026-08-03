/* ── Снимок карты ────────────────────────────────────────────────────
   Одна функция на два употребления: человек жмёт кнопку в углу и
   получает PNG — на телефоне через «Поделиться», иначе скачиванием;
   стенды и песочный рендер (tools/shot.cjs) зовут snapshotCanvas()
   напрямую.

   Снимается сам холст: след, подписи звёзд и красный режим уже
   нарисованы В НЁМ (перехват цвета стоит на fillStyle/strokeStyle), так
   что снимок честен без пересборки кадра. Снизу дорисовывается строка
   подписи — ровно то, что человек видит на экране: место, дата, время.
   Без них снимок терял бы смысл: небо без «когда и откуда» не прочесть,
   а делятся именно моментом. */

function shotCaption(){
  const т = id => (document.getElementById(id).textContent || "").trim();
  /* Берём тексты из показаний, а не собираем заново из cam: подпись
     обязана говорить то же, что экран, — одно место истины. */
  return [т("place"), т("runDate"), т("runTime")].filter(Boolean).join(" · ");
}

function snapshotCanvas(){
  const k = dprNow();
  const fh  = Math.round(12 * k);            // кегль подписи
  const bar = Math.round(2.4 * fh);          // полоса под неё
  const c = document.createElement("canvas");
  c.width = cvs.width; c.height = cvs.height + bar;
  const x = c.getContext("2d");
  x.drawImage(cvs, 0, 0);
  /* Цвета — те же, что --ink в style.css, для дня и красного режима;
     холст переменных CSS не читает, поэтому значения повторены здесь и
     названы. Фон полосы — фон карты. */
  x.fillStyle = "#05080c";
  x.fillRect(0, cvs.height, c.width, bar);
  x.fillStyle = night ? "#ff4d4d" : "#c8d2dc";
  x.font = `${fh}px system-ui, sans-serif`;
  x.textBaseline = "middle";
  x.fillText(shotCaption(), Math.round(0.8*fh), cvs.height + bar/2);
  /* Происхождение — маленько и справа: снимками делятся, и «по карте
     astronet.ru» отвечает, откуда это небо. Те же слова несёт шапка
     собранного файла. */
  const метка = "по карте astronet.ru";
  x.fillStyle = night ? "#9e2222" : "#8a94a0";
  x.fillText(метка, c.width - x.measureText(метка).width - Math.round(0.8*fh),
             cvs.height + bar/2);
  return c;
}

function shotName(){
  const d = cam.date, п = n => String(n).padStart(2, "0");
  return `skymap_${d.getFullYear()}-${п(d.getMonth()+1)}-${п(d.getDate())}` +
         `_${п(d.getHours())}${п(d.getMinutes())}.png`;
}

async function shareShot(){
  const c = snapshotCanvas();
  const blob = await new Promise(r => c.toBlob(r, "image/png"));
  if (!blob){ note("Снимок не получился", 3000); return; }
  const имя = shotName();
  /* Телефон: системное «Поделиться» с файлом. Отказ пользователя —
     не повод молча совать ему скачивание: отменил так отменил. */
  if (typeof File === "function" && navigator.canShare){
    const f = new File([blob], имя, { type: "image/png" });
    if (navigator.canShare({ files: [f] })){
      try { await navigator.share({ files: [f] }); }
      catch (e) { /* отмена системного листа */ }
      return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = имя;
  document.body.appendChild(a); a.click();
  if (a.remove) a.remove();
  setTimeout(()=> URL.revokeObjectURL(url), 4000);
  note(`Снимок сохранён: ${имя}`, 2500);
}

document.getElementById("shotTop").addEventListener("click", shareShot);
