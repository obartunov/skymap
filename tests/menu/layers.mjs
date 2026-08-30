/* Переключатели слоёв: пятнадцать кнопок, у каждой своё следствие в
   кадре. Проверки заводятся циклом, поэтому в описи их нет поимённо.

   Выделено из tests/menu/main.mjs (TEST-SPLIT, Stage 4): проверки, их
   порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { arcs, texts, images, strokes, moves, styles, els } from './lib/fake-dom.mjs';
import { P, вид, frame, fire, check, must, К, checked } from './lib/harness.mjs';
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
/* Фигуры и названия созвездий — ДВА независимых показа одной сущности.
   Четыре сочетания законны, и «названия без фигур» — учебный режим
   «найди фигуру», а не ошибка. */
check("tFigNam", "фигуры и названия созвездий независимы", () => {
  const было = { fig: P.opt.fig, figNam: P.opt.figNam, nam: P.opt.nam };
  /* Подписи собираются ПРИ РИСОВАНИИ, в кадре их нет — спрашиваем
     производителя напрямую, как это делает стенд кадра. Прежняя запись
     читала frame.marks, которого не существует, и «ноль подписей»
     означал не договор, а опечатку. */
  const сцена = () => { P.rebuildFrame();
    const к = P.кадр(), дн = { layers: { ...P.opt } };
    const фиг = (к.scene.figures || []).filter(ф => ф.glyph !== "hidden").length;
    const подписи = P.deriveFigureMarks(к.scene.figures, дн).length;
    const цели = P.deriveFigureObjectTargets(к.scene.figures, дн, () => 7).length;
    return { фиг, подписи, цели }; };
  P.opt.stars = true; P.opt.nam = true;
  P.opt.fig = true;  P.opt.figNam = false;
  const узнай = сцена();
  must(узнай.фиг > 0 && узнай.подписи === 0,
       `«узнай созвездие»: фигур ${узнай.фиг}, подписей ${узнай.подписи}`);
  P.opt.fig = false; P.opt.figNam = true;
  const найди = сцена();
  must(найди.подписи > 0 && найди.цели > 0,
       `«найди фигуру»: подписей ${найди.подписи}, целей ${найди.цели}`);
  must(узнай.цели === 0, `«узнай созвездие»: остались призрачные цели (${узнай.цели})`);
  /* Геометрия одной и той же фигуры не зависит от того, показаны ли имена. */
  P.opt.fig = true; P.opt.figNam = false; const г1 = сцена().фиг;
  P.opt.figNam = true;                     const г2 = сцена().фиг;
  must(г1 === г2, `включение имён пересобрало фигуры: ${г1} против ${г2}`);
  Object.assign(P.opt, было);
  return `узнай ${узнай.фиг}/${узнай.подписи}, найди ${найди.подписи} подписей`;
});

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
/* Вид неба — не слой: его нет в LAYER_KEYS, в счётчик слоёв он не входит
   и физики не трогает. Кнопка ставит ПАРУ осей (освещение и показ звёзд)
   и обязана оставить нетронутым всё остальное: предел величин, слои,
   дату, камеру. Свет профиля и предел — не её дело. */
check("tSkyView", "«Учебный вид» и «Как видно» — пара осей, а не физика", () => {
  P.cam.date = new Date(Date.UTC(2026,7,26,21,30));
  P.opt.stars = true; P.rebuildFrame();
  const слои = P.LAYER_KEYS.map(k => !!P.opt[k]).join("");
  const до = { режим: P.текущийВидНеба(),
               освещение: P.state.display.lighting,
               профиль: P.state.display.starProfile,
               предел: P.state.display.magnitudeLimit,
               дата: +P.cam.date,
               свет: [-1,0,2,4,6].map(m => P.stellarLuminance(m).toFixed(3)).join("/"),
               радиусы: [-1,0,2,4,6].map(m => +P.starRadius(m).toFixed(3)) };
  must(до.режим === "learning" && до.освещение === "catalog" && до.профиль === "learning",
       /* Умолчание — учебный вид: карта прежде всего работает как карта,
          и ребёнок, открывший её днём, видит звёздное небо. «Как видно» —
          осознанный переход к тому, что доступно наблюдению сейчас. */
       `умолчание не «учебный вид», а «${до.режим}»`);
  fire("tSkyView", "click");
  P.rebuildFrame();
  const после = { режим: P.текущийВидНеба(),
                  освещение: P.state.display.lighting,
                  профиль: P.state.display.starProfile,
                  предел: P.state.display.magnitudeLimit,
                  дата: +P.cam.date,
                  свет: [-1,0,2,4,6].map(m => P.stellarLuminance(m).toFixed(3)).join("/"),
                  радиусы: [-1,0,2,4,6].map(m => +P.starRadius(m).toFixed(3)) };
  must(после.режим === "visible" && после.освещение === "realistic"
       && после.профиль === "eye", `после нажатия «${после.режим}»`);
  must(после.свет === до.свет, "переключатель изменил СВЕТ — это уже физика");
  must(после.предел === до.предел, "переключатель тронул предел величин");
  must(после.дата === до.дата, "переключатель тронул дату");
  must(P.LAYER_KEYS.map(k => !!P.opt[k]).join("") === слои, "тронуты слои неба");
  /* Показ звёзд сменился вместе с освещением: размерная подсказка в
     «как видно» ОСЛАБЕВАЕТ — величину там несёт свет, а не размер. */
  const ростДо = до.радиусы[1]/до.радиусы[4], ростПосле = после.радиусы[1]/после.радиусы[4];
  must(ростДо > ростПосле + 0.2,
       `размерная подсказка не ослабла: ×${ростДо.toFixed(2)} → ×${ростПосле.toFixed(2)}`);
  fire("tSkyView", "click");
  must(P.текущийВидНеба() === "learning" && P.state.display.lighting === "catalog"
       && P.state.display.starProfile === "learning", "обратно не вернулся");
  /* «Свой вид» — производный СТАТУС пары, а не третье положение кнопки:
     смешанную пару кнопка обязана признать словом, но нажатие из неё
     ведёт в настоящий пресет, потому что применять «свой вид» нечего. */
  P.звёздныйПрофильПереключить("eye");                // catalog + eye
  P.syncT();
  const кн = els["tSkyView"];
  must(P.текущийВидНеба() === null, "смешанная пара названа известным режимом");
  must(кн.textContent === "Свой вид", `на кнопке «${кн.textContent}», а не «Свой вид»`);
  must(кн.getAttribute("aria-pressed") === "false", "«свой вид» показан как нажатый режим");
  fire("tSkyView", "click");
  must(P.текущийВидНеба() === "learning",
       `из своего вида кнопка увела в «${P.текущийВидНеба()}»`);
  return `пара ставится целиком, подсказка ×${ростДо.toFixed(2)} → ×${ростПосле.toFixed(2)}`;
});

/* Кометы: выбрать комету — значит попросить карту показать её. Кнопка
   обязана перенести время и камеру через публичное действие, а не
   поставить id. Выключенное появление не меняет вообще ничего. */
/* Кнопки списка проверяются одной проверкой — она жмёт каждую, — поэтому
   отмечаем их покрытыми явно: сторож разметки не знает, что список
   обходится целиком. */
for (const id of ["cometNeowise","cometHaleBopp","cometHalley1910","cometHalley1986",
                  "cometHalley2061","cometBorisov","comet67P","cometOumuamua"]) checked.add(id);
check("cometPick", "выбор кометы переносит к ней, а недоступное появление молчит", () => {
  const было = { дата: +P.cam.date, аз: P.cam.azimuthNorthDeg, выс: P.cam.altitudeDeg };
  fire("cometHalley2061", "click");
  must(+P.cam.date === было.дата && P.cam.azimuthNorthDeg === было.аз
       && P.cam.altitudeDeg === было.выс, "недоступное появление 2061 тронуло время или камеру");
  const итоги = [];
  for (const [id, ожидГод, хвост] of [["cometNeowise", 2020, true], ["cometHaleBopp", 1997, true],
        ["cometHalley1910", 1910, true], ["cometHalley1986", 1986, true],
        ["cometBorisov", 2019, true], ["comet67P", 2015, true],
        ["cometOumuamua", 2017, false]]){
    fire(id, "click");
    const год = new Date(P.cam.date).getUTCFullYear();
    must(год === ожидГод, `${id}: карта осталась в ${год}, а появление ${ожидГод}`);
    P.rebuildFrame();
    const сц = К().comet;
    must(сц, `${id}: сцены кометы нет`);
    must(сц.quality !== "degraded", `${id}: качество ${сц.quality} — дата не та`);
    must(сц.hasTail === хвост, `${id}: хвост ${сц.hasTail ? "есть" : "нет"}, а ожидалось иное`);
    const h = сц.head;
    const ra = ((Math.atan2(h.y, h.x)*12/Math.PI) + 24) % 24;
    const dec = Math.asin(Math.max(-1, Math.min(1, h.z)))*180/Math.PI;
    const v = К().xf.j2000ToCamera(ra, dec);
    const откл = Math.acos(Math.max(-1, Math.min(1, v.y)))*180/Math.PI;
    must(откл < 20, `${id}: голова в ${откл.toFixed(0)}° от центра камеры`);
    итоги.push(`${год}`);
  }
  const now = els["cometNow"];
  must(now && /2017/.test(now.textContent), `надпись органа не назвала объект и год: «${now && now.textContent}»`);
  return `перенос состоялся: ${итоги.join(", ")}; 2061 не тронуло ни времени, ни камеры`;
});

/* ── день, ночь, вид, меню, яркость ── */
