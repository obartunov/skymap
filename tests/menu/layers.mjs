/* Переключатели слоёв: пятнадцать кнопок, у каждой своё следствие в
   кадре. Проверки заводятся циклом, поэтому в описи их нет поимённо.

   Выделено из tests/menu/main.mjs (TEST-SPLIT, Stage 4): проверки, их
   порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { arcs, texts, images, strokes, moves, styles } from './lib/fake-dom.mjs';
import { P, вид, frame, fire, check, must } from './lib/harness.mjs';
/* ── переключатели слоёв ── */
const layers = [
  ["tFig","fig","Фигуры"], ["tBnd","bnd","Границы"], ["tCol","col","Цвет"],
  ["tStars","stars","Звёзды"], ["tEcl","ecl","Эклиптика"], ["tNam","nam","Названия"],
  ["tSun","sun","Солнце"], ["tMoon","moon","Луна"], ["tPl","pl","Планеты"], ["tMw","mw","Млечный Путь"], ["tMet","met","Потоки"],
  ["tCl","cl","Скопления"], ["tDso","dso","Галактики"],
  ["tBh","bh","Чёрные дыры"], ["tSn","sn","Сверхновые"],
];
/* «Шкала» из этого списка вышла: прибор величин и цветов теперь в
   разметке, а не на холсте, и кадр от его переключателя не меняется —
   меняется видимость элемента. Проверяется ниже, вместе с самим
   прибором. */
/* потокам и сверхновым нужен момент, когда они точно в кадре */
/* Солнцу нужен день: ночью его в кадре нет, и переключатель «ничего не
   меняет» — стенд ловил бы себя, а не карту. */
/* Планетам тоже нужен свой момент: ночью 29 июля в кадре на юге их может
   не оказаться вовсе, и переключатель «ничего не меняет». */
const layerWhen = { sun: [2026,6,29,10, 0, 40], pl: [2026,0,15,21, 0, 30],
                    met: [2026,8,12,23, 20, 45], sn: [2026,7,29,23, 0, 40],
                    cl: [2026,0,15,21, 350, 45],   /* Плеяды и Гиады высоко */
                    dso: [2026,0,15,21, 330, 55] };  /* Туманность Андромеды высоко */
for (const [id, key, name] of layers){
  check(id, `переключатель «${name}»`, () => {
    const w = layerWhen[key];
    if (w){ P.cam.date=new Date(Date.UTC(w[0],w[1]-1,w[2],w[3])); P.cam.azimuthNorthDeg=w[4]; P.cam.altitudeDeg=w[5]; }
    else  { P.cam.date=new Date(Date.UTC(2026,6,29,21,6)); P.cam.azimuthNorthDeg = 211; P.cam.altitudeDeg=30; }
    P.cam.dome = true; P.rebuildFrame();
    const was = P.opt[key];
    const a = frame();
    fire(id, "click");
    must(P.opt[key] === !was, `opt.${key} не переключился`);
    const b = frame();
    const changed = a.arcs !== b.arcs || a.images !== b.images || a.strokes !== b.strokes
                 || a.moves !== b.moves || a.styles !== b.styles
                 || a.texts.join("|") !== b.texts.join("|");
    must(changed, "переключение ничего не изменило в кадре");
    fire(id, "click");
    must(P.opt[key] === was, "не вернулся обратно");
    return `${key}: ${was} -> ${!was}`;
  });
}
/* ── день, ночь, вид, меню, яркость ── */
