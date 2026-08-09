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

/* Подпись снимка. Меню и шапка — органы, в картинку они не попадают, а
   вот СКАЗАННОЕ ими попасть обязано: без «откуда, когда и куда смотрим»
   небо не прочесть, и по чужому снимку не повторить.

   Берём тексты из самих показаний, а не собираем заново из cam: подпись
   обязана говорить то же, что экран, — одно место истины. Части идут от
   важного к частному, потому что узкий снимок обрежет хвост. */
function shotCaptionParts(){
  const т = id => { const el = document.getElementById(id);
                    return ((el && (el.textContent || el.value)) || "").trim(); };
  /* Название места — то, что человек выбрал или набрал; координаты рядом,
     потому что «Москва» и «55.833, 37.617» отвечают на разные вопросы. */
  const название = т("city");
  /* Из подстрочника берём высоту взгляда и поле, но не звёздное время:
     оно про небо, а не про то, куда смотрит камера. */
  const подстрочник = т("hudSub").split("·").map(s => s.trim())
    .filter(s => s && !/^S\s/.test(s)).join(" · ");
  const взгляд = [т("hudDir"), подстрочник].filter(Boolean).join(" · ");
  /* Дата со днём недели и часом стоит на оси времени внизу — оттуда и
     берём: в шапке её больше нет, а подпись обязана говорить то же, что
     экран. Прежние показания шапки остаются запасным путём: на сборке
     без оси времени они и есть дата с часом. */
  const когда = т("navHere") || [т("runDate"), т("runTime")].filter(Boolean).join(" · ");
  return [название, т("place"), когда, взгляд, т("hudSt")].filter(Boolean);
}
function shotCaption(){ return shotCaptionParts().join(" · "); }

function snapshotCanvas(){
  const k = dprNow();
  const fh  = Math.round(12 * k);            // кегль подписи
  const bar = Math.round(2.4 * fh);          // полоса под неё
  /* Снимается КАРТА, а не весь холст. Холст идёт до самого низа экрана,
     но нижнюю его полосу закрывают органы времени: там ничего не видно
     ни человеку, ни на снимке — пустое небо ниже горизонта и обрезанные
     подписи. Раньше эта полоса попадала в снимок, и он показывал не то,
     что на карте. Отступ берём из показанного кадра: та же величина, по
     которой считаются горизонт и плашка. */
  /* Отрезаем ровно то, что закрыто органами времени, а не весь нижний
     отступ: между линией горизонта и полосой лежат подписи сторон
     света, и они на карте видны — значит видны и в снимке. Прежде я
     резал по отступу и разрезал «Ю» пополам. */
  const низ = Math.round(dockHeightPx()*dprNow());
  const h = Math.max(1, cvs.height - низ);
  const c = document.createElement("canvas");
  c.width = cvs.width; c.height = h + bar;
  const x = c.getContext("2d");
  x.drawImage(cvs, 0, 0, cvs.width, h, 0, 0, cvs.width, h);
  /* Цвета — те же, что --ink в style.css, для дня и красного режима;
     холст переменных CSS не читает, поэтому значения повторены здесь и
     названы. Фон полосы — фон карты. */
  x.fillStyle = "#05080c";
  x.fillRect(0, h, c.width, bar);
  x.fillStyle = night ? "#ff4d4d" : "#c8d2dc";
  x.font = `${fh}px system-ui, sans-serif`;
  x.textBaseline = "middle";
  /* Узкий снимок обрезал бы подпись молча. Лучше отбросить хвост —
     части и стоят от важного к частному — чем показать половину слова. */
  const поле = Math.round(0.8*fh);
  const метка = "по карте astronet.ru";
  const место = c.width - 2*поле - x.measureText(метка).width - поле;
  let части = shotCaptionParts();
  while (части.length > 1 && x.measureText(части.join(" · ")).width > место) части.pop();
  x.fillText(части.join(" · "), поле, h + bar/2);
  /* Происхождение — маленько и справа: снимками делятся, и «по карте
     astronet.ru» отвечает, откуда это небо. Те же слова несёт шапка
     собранного файла. */
  x.fillStyle = night ? "#9e2222" : "#8a94a0";
  x.fillText(метка, c.width - x.measureText(метка).width - Math.round(0.8*fh),
             h + bar/2);
  return c;
}

function shotName(){
  const d = cam.date, п = n => String(n).padStart(2, "0");
  const пк = показания(d);
  return `skymap_${пк.y}-${п(пк.mo+1)}-${п(пк.dd)}` +
         `_${п(пк.h)}${п(пк.mi)}.png`;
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
