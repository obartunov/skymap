/* ── Панорама горизонта: рисование ────────────────────────────────────

   Развёртка живёт в lib/panorama.js и умеет только считать. Здесь она
   становится картинкой, и это ОТДЕЛЬНОЕ представление: обычная карта не
   тронута ни одной строкой, а панорама рисуется поверх готового кадра —
   тем же приёмом, каким поверх неба ложится Земля, и с той же честно
   названной ценой: пока она открыта, небо считается впустую.

   Почему поверх, а не веткой внутри renderCanvas: у неба два десятка
   слоёв, и каждый спрашивает перспективную проекцию с её углом
   отсечения. Ветка внутри означала бы «а если сейчас панорама» в каждом
   из них. Наверху же граница видна целиком: панорама не пользуется ни
   камерой, ни зумом, ни отсечением — только своей развёрткой.

   Точки берутся у явления, то есть у тех же semantic trace.samples,
   которыми пользуется обычный слой явлений. Своей астрономии здесь нет
   ни строчки. */

function панорамныеДуги(пути){
  const out = [];
  for (const п of пути || [])
    for (const seg of (п.trace && п.trace.segments) || [])
      out.push({ styleRole: п.styleRole,
                 точки: seg.samples.map(s => ({ azimuth: s.position.azimuth,
                                                altitude: s.position.altitude })) });
  return out;
}

/* Ступень высотной разметки: столько градусов, чтобы линий вышло
   немного. Считается от самой дуги — у зимней высота 11°, и шаг в 10°
   оставил бы одну линию. */
function ступеньВысоты(altМакс){
  for (const ш of [2, 5, 10, 15, 20, 30])
    if (altМакс/ш <= 5) return ш;
  return 30;
}

function drawПанораму(c, frame, state, display){
  const vp = frame.viewport, f = frame.flat;
  const дуги = панорамныеДуги(путиЯвления(наблюдательПоказа(state), frame.time.instant));
  const п = панорамныйКадр({ дуги, w: vp.width, h: vp.height,
                             topInset: f.topInset, botInset: f.botInset });
  /* Небо и земля: ровные полосы. Заря здесь не рисуется нарочно — в
     развёртке она означала бы направление, которого у этой картинки
     нет. */
  c.fillStyle = "#070b18";
  c.fillRect(0, 0, vp.width, vp.height);
  c.fillStyle = "#14161c";
  c.fillRect(0, п.горизонтY, vp.width, vp.height - п.горизонтY);

  /* Высотная разметка: та же мерка, что у дуги, поэтому по ней читается
     высота Солнца, а не «примерно повыше». */
  const шаг = ступеньВысоты(п.altМакс);
  c.strokeStyle = "rgba(150,170,200,.16)";
  c.lineWidth = frame.xf.hair(0.7);
  c.font = labelFont(11);
  for (let alt = шаг; alt <= п.altМакс + 1e-9; alt += шаг){
    const y = п.точка(п.азЦентр, alt).y;
    c.beginPath(); c.moveTo(0, y); c.lineTo(vp.width, y); c.stroke();
    c.fillStyle = "rgba(170,190,215,.5)";
    c.fillText(`${alt}°`, frame.xf.px(8, 0), y - frame.xf.px(3, 0));
  }

  /* Горизонт — прямая, и это главная причина, по которой панорама
     вообще заведена. */
  c.strokeStyle = "rgba(210,225,245,.85)";
  c.lineWidth = frame.xf.hair(1.6);
  c.beginPath(); c.moveTo(0, п.горизонтY); c.lineTo(vp.width, п.горизонтY); c.stroke();

  /* Стороны света берутся из того же списка, что и буквы на карте:
     второго списка сторон света в дереве быть не должно. Азимут кладётся
     в окно развёртки; чего в окне нет, того и не рисуем. */
  const ряд = СТОРОНЫ_СВЕТА[state.ui.lang] || СТОРОНЫ_СВЕТА.ru;
  c.font = labelFont(14);
  ряд.forEach((имя, i) => {
    const az = п.вОкне(i*45);
    if (az === null) return;
    const x = п.точка(az, 0).x;
    c.strokeStyle = "rgba(210,225,245,.6)";
    c.lineWidth = frame.xf.hair(1.1);
    c.beginPath();
    c.moveTo(x, п.горизонтY); c.lineTo(x, п.горизонтY + frame.xf.px(7, 0));
    c.stroke();
    c.fillStyle = имя.length === 1 ? "rgba(225,235,250,.9)" : "rgba(190,205,225,.65)";
    const ш = c.measureText(имя).width;
    c.fillText(имя, x - ш/2, п.горизонтY + frame.xf.px(24, 0));
  });

  /* Сами дуги: цвет и толщина — у существующей палитры ролей, чтобы
     сезоны в панораме и на карте назывались одинаково. */
  const палитра = currentPathPalette(frame);
  for (const дуга of п.дуги){
    const стиль = палитра.roles[дуга.styleRole] || палитра.roles["comparison"];
    c.strokeStyle = стиль.strokeStyle;
    c.lineWidth = стиль.lineWidth;
    c.beginPath();
    дуга.азимуты.forEach((az, i) => {
      const т = п.точка(az, дуга.точки[i].altitude);
      if (i === 0) c.moveTo(т.x, т.y); else c.lineTo(т.x, т.y);
    });
    c.stroke();
    /* Концы дуги — то самое, ради чего затевалась развёртка: восход и
       заход стоят НА горизонте, а не обрываются в воздухе. */
    c.fillStyle = стиль.strokeStyle;
    for (const i of [0, дуга.азимуты.length - 1]){
      const т = п.точка(дуга.азимуты[i], дуга.точки[i].altitude);
      c.beginPath(); c.arc(т.x, т.y, frame.xf.px(3.2, 0), 0, 7); c.fill();
    }
  }

  /* Подпись обязана называть картинку развёрткой: выдать её за вид неба
     нельзя, у неё нет ни перспективы, ни поля зрения. */
  c.font = labelFont(13);
  c.fillStyle = "rgba(215,228,245,.8)";
  c.fillText(tr({ ru: "Панорама горизонта", en: "Horizon panorama" }),
             frame.xf.px(10, 0), f.topInset + frame.xf.px(18, 0));
  if (!дуги.length){
    const текст = tr({ ru: "в этот день Солнце не восходит",
                       en: "the Sun does not rise on this day" });
    c.font = labelFont(14);
    c.fillStyle = "rgba(200,215,235,.75)";
    c.fillText(текст, vp.width/2 - c.measureText(текст).width/2,
               п.горизонтY - frame.xf.px(20, 0));
  }
  return п;
}
