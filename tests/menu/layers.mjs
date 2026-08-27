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
  /* Апекс — направление, а не тело: ему нужен миг, когда Геркулес в
     кадре, иначе переключатель «ничего не меняет» и стенд ловил бы
     себя. Летний вечер, взгляд на восток повыше. */
  ["tApex","apex","Куда летим"],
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
                    dso: [2026,0,15,21, 330, 55],   /* Туманность Андромеды высоко */
                    apex: [2026,6,15,23, 90, 55] };  /* Геркулес высоко на востоке */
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
/* Аналемма стоит в том же списке «Показать», но она НЕ слой: у неё нет
   ключа в opt и она не входит в счётчик слоёв. Поэтому и проверка своя:
   переключатель ведёт state.analemma.active, кадр от него меняется, а
   ни один слой при этом не трогается. */
check("tAnalemma", "переключатель «Аналемма» — орган, а не слой", () => {
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.cam.azimuthNorthDeg = 211; P.cam.altitudeDeg = 30; P.cam.dome = true;
  P.rebuildFrame();
  const слоиДо = P.LAYER_KEYS.map(k => !!P.opt[k]).join("");
  const a = frame();
  fire("tAnalemma", "click");
  must(P.state.analemma.active === true, "аналемма не включилась");
  must(P.opt.analemma === undefined, "аналемма завела себе ключ в слоях");
  const b = frame();
  must(a.arcs !== b.arcs || a.strokes !== b.strokes || a.moves !== b.moves
       || a.texts.join("|") !== b.texts.join("|"), "включение ничего не изменило в кадре");
  must(P.LAYER_KEYS.map(k => !!P.opt[k]).join("") === слоиДо, "аналемма тронула слои неба");
  fire("tAnalemma", "click");
  must(P.state.analemma.active === false, "аналемма не выключилась");
  return "включается, слои не трогает";
});
/* Профиль показа звёзд — не слой: он не в LAYER_KEYS, в счётчик слоёв не
   входит и физики не трогает. Переключатель обязан менять ТОЛЬКО слабую
   размерную подсказку: свет, предел, видимость и число звёзд общие. */
check("tStarProf", "«Как глазом» и «Учебный вид» — показ, а не физика", () => {
  P.cam.date = new Date(Date.UTC(2026,7,26,21,30));
  P.opt.stars = true; P.rebuildFrame();
  const слои = P.LAYER_KEYS.map(k => !!P.opt[k]).join("");
  const до = { профиль: P.state.display.starProfile,
               предел: P.state.display.magnitudeLimit,
               mlim: +P.кадр().sky.mlim.toFixed(4),
               свет: [-1,0,2,4,6].map(m => P.stellarLuminance(m).toFixed(3)).join("/"),
               радиусы: [-1,0,2,4,6].map(m => +P.starRadius(m).toFixed(3)) };
  must(до.профиль === "eye", `умолчание не «как глазом», а «${до.профиль}»`);
  fire("tStarProf", "click");
  P.rebuildFrame();
  const после = { профиль: P.state.display.starProfile,
                  предел: P.state.display.magnitudeLimit,
                  mlim: +P.кадр().sky.mlim.toFixed(4),
                  свет: [-1,0,2,4,6].map(m => P.stellarLuminance(m).toFixed(3)).join("/"),
                  радиусы: [-1,0,2,4,6].map(m => +P.starRadius(m).toFixed(3)) };
  must(после.профиль === "learning", `после нажатия профиль «${после.профиль}»`);
  must(после.свет === до.свет, "переключатель изменил СВЕТ — это уже физика");
  must(после.предел === до.предел && после.mlim === до.mlim,
       "переключатель тронул предел величин или яркость неба");
  must(P.LAYER_KEYS.map(k => !!P.opt[k]).join("") === слои, "тронуты слои неба");
  const ростДо = до.радиусы[1]/до.радиусы[4], ростПосле = после.радиусы[1]/после.радиусы[4];
  must(ростПосле > ростДо + 0.2,
       `размерная подсказка не усилилась: ×${ростДо.toFixed(2)} → ×${ростПосле.toFixed(2)}`);
  fire("tStarProf", "click");
  must(P.state.display.starProfile === "eye", "обратно не вернулся");
  return `свет один и тот же, подсказка ×${ростДо.toFixed(2)} → ×${ростПосле.toFixed(2)}`;
});

/* ── день, ночь, вид, меню, яркость ── */
