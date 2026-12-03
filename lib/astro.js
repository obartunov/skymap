/* ══════════════════════════════════════════════════════════════════
   Астрономия
   ══════════════════════════════════════════════════════════════════ */
const D2R = Math.PI/180, H2R = Math.PI/12;

function julianDay(d){ return d.getTime()/86400000 + 2440587.5; }

/* Гринвичское звёздное время, часы. Стандартная формула — точнее, чем
   comp_s_time() в skyc.c, который считает от равноденствия 1999 года. */
function gmst(date){
  const jd = julianDay(date), T = (jd-2451545)/36525;
  let g = 280.46061837 + 360.98564736629*(jd-2451545)
        + 0.000387933*T*T - T*T*T/38710000;
  g = ((g%360)+360)%360;
  return g/15;
}

/* Экваториальные -> горизонтальные. Ровно skyc.c:452-454.
   longi по соглашению CGI: запад положительный. */
function lst(date, longiWest){ return gmst(date) - longiWest/15; }


/* ══════════════════════════════════════════════════════════════════
   Кометы: положение головы, ионный хвост, путь ядра
   ══════════════════════════════════════════════════════════════════

   Один механизм на все виды орбит. Никаких «если Галлей» и «если
   межзвёздная»: эллипс, парабола и гипербола различаются только знаком
   1−e, и ветка выбирается по числу, а не по имени объекта.

   Точность класса данных — около 0.5° (измерено на NEOWISE против
   внешней эфемериды). Это не эфемерида: статические оскулирующие
   элементы плюс два тела. Негравитационные силы не учитываются даже
   там, где решение их содержит; появление без решения не показывается
   вовсе. */
const КОМ_K = 0.01720209895;                  // гауссова постоянная
const КОМ_МЮ = КОМ_K*КОМ_K;
const КОМ_СВЕТ = 173.144632674;               // AU в сутки

function cometApparition(id, apparitionId){
  const к = (typeof COMETS !== "undefined" ? COMETS : []).find(x => x.id === id);
  if (!к) return null;
  const п = apparitionId ? к.apparitions.find(a => a.id === apparitionId)
                         : к.apparitions.find(a => a.available);
  if (!п || !п.available) return null;         // «не знаю» — законный ответ
  return { comet: к, apparition: п };
}
/* Качество ответа — свойство решения и МОМЕНТА, а не слова «комета».
   Запрос вне окна применимости не запрещён, но обязан честно об этом
   сказать, а не притворяться, что точность прежняя. */
function cometQualityAt(п, jd){
  const w = п.window;
  if (!w) return "unknown";
  if (jd >= w[0] && jd <= w[1]) return п.provenance.quality || "coarse";
  return "degraded";
}

/* Универсальное решение Кеплера через эксцентрическую (e<1) или
   гиперболическую (e>1) аномалию. У гиперболы периода нет как понятия —
   спрашивать его нельзя. */
function _кометаВПлоскости(о, jd){
  const e = о.e, q = о.q, dt = jd - о.tp;
  if (Math.abs(1 - e) < 1e-9){                 // парабола: уравнение Баркера
    const W = 3*КОМ_K*dt/Math.sqrt(2*q*q*q);
    const y = Math.cbrt(W/2 + Math.sqrt(W*W/4 + 1));
    const tanv2 = y - 1/y;
    const r = q*(1 + tanv2*tanv2);
    const v = 2*Math.atan(tanv2);
    return { x: r*Math.cos(v), y: r*Math.sin(v), r, v };
  }
  const a = q/(1 - e);
  if (e < 1){
    const n = КОМ_K/Math.pow(a, 1.5), M = n*dt;
    let E = Math.abs(M) > 1e-12 ? Math.sign(M)*Math.cbrt(Math.abs(M)*6/e) : 0;
    for (let i = 0; i < 100; i++){
      const f = E - e*Math.sin(E) - M, fp = 1 - e*Math.cos(E);
      E -= f/fp;
      if (Math.abs(f/fp) < 1e-14) break;
    }
    const r = a*(1 - e*Math.cos(E));
    return { x: a*(Math.cos(E) - e), y: a*Math.sqrt(1 - e*e)*Math.sin(E), r,
             E, a, n };
  }
  const A = -a, n = КОМ_K/Math.pow(A, 1.5), M = n*dt;   // A > 0
  let H = Math.asinh(M/e) || M;
  for (let i = 0; i < 200; i++){
    const f = e*Math.sinh(H) - H - M, fp = e*Math.cosh(H) - 1;
    H -= f/fp;
    if (Math.abs(f/fp) < 1e-14) break;
  }
  const r = A*(e*Math.cosh(H) - 1);
  return { x: A*(e - Math.cosh(H)), y: A*Math.sqrt(e*e - 1)*Math.sinh(H), r, H, a, n };
}
/* Поворот из плоскости орбиты в экваториальный J2000. Один и тот же
   поворот нужен и положению, и скорости: он линеен, поэтому назван
   отдельно, а не переписан во второй раз. Арифметика та же, что была
   внутри cometHeliocentric, — числа не сдвинулись. */
function _кометаВЭкватор(о, X, Y){
  const D = Math.PI/180, eps = 23.43929111*D;
  const cw = Math.cos(о.peri*D), sw = Math.sin(о.peri*D);
  const ci = Math.cos(о.i*D),    si = Math.sin(о.i*D);
  const cO = Math.cos(о.node*D), sO = Math.sin(о.node*D);
  const xe = (cO*cw - sO*sw*ci)*X + (-cO*sw - sO*cw*ci)*Y;
  const ye = (sO*cw + cO*sw*ci)*X + (-sO*sw + cO*cw*ci)*Y;
  const ze = (sw*si)*X + (cw*si)*Y;
  return { x: xe, y: ye*Math.cos(eps) - ze*Math.sin(eps),
           z: ye*Math.sin(eps) + ze*Math.cos(eps) };
}
/* Гелиоцентрический вектор, экваториальный J2000. */
function cometHeliocentric(о, jd){
  const p = _кометаВПлоскости(о, jd);
  const v = _кометаВЭкватор(о, p.x, p.y);
  return { x: v.x, y: v.y, z: v.z, r: p.r };
}
/* Скорость — численной производной: одна формула на все ветки. */
function cometVelocity(о, jd, h){
  h = h || 0.01;
  const a = cometHeliocentric(о, jd - h), b = cometHeliocentric(о, jd + h);
  return { x: (b.x - a.x)/(2*h), y: (b.y - a.y)/(2*h), z: (b.z - a.z)/(2*h) };
}
/* Геоцентрическое направление с поправкой за время света. Земля
   передаётся вызывающим: астрономия Земли у карты своя. */
function cometGeocentric(о, jd, earth){
  let t = jd, c = null, d = 0;
  for (let i = 0; i < 3; i++){
    c = cometHeliocentric(о, t);
    d = Math.hypot(Math.hypot(c.x - earth.x, c.y - earth.y), c.z - earth.z);
    t = jd - d/КОМ_СВЕТ;
  }
  return { x: c.x - earth.x, y: c.y - earth.y, z: c.z - earth.z,
           distance: d, heliocentric: c, sunDistance: c.r };
}
/* ИОННЫЙ хвост: направление В ПРОСТРАНСТВЕ, от Солнца через комету.
   Не «назад по движению» и не путь ядра. Экранных углов здесь нет —
   проекция делается снаружи, и от камеры этот вектор не зависит.
   Первое приближение: настоящий плазменный хвост слушается солнечного
   ветра и прямым быть не обязан. */
function cometIonTailDirection(о, jd){
  const c = cometHeliocentric(о, jd), r = c.r;
  return { x: c.x/r, y: c.y/r, z: c.z/r };
}
/* Путь ядра — ОТДЕЛЬНАЯ сущность со своим именем: это орбита, а не хвост. */
function cometOrbitalPath(о, jd, назадДней, впередДней, шаг){
  const точки = [];
  for (let t = jd - (назадДней || 0); t <= jd + (впередДней || 0) + 1e-9; t += (шаг || 1))
    точки.push(cometHeliocentric(о, t));
  return точки;
}

/* ══════════════════════════════════════════════════════════════════
   Пыль кометы: пылинка, синдины и синхроны  (COMETS-1B)
   ══════════════════════════════════════════════════════════════════

   Три РАЗНЫЕ памяти, и смешивать их нельзя:

     ионный хвост   текущая геометрия Солнце — комета; памяти нет вовсе
     путь ядра      траектория ядра; помнит орбиту
     пылинка        СОБЫТИЕ выброса + β + собственная динамика

   Пылинка — не прошлое положение ядра и не точка на его пути. Она
   уходит с полным состоянием ядра в момент выброса и дальше живёт
   своей орбитой под ослабленным тяготением

       a = −(1 − β)·μ☉·r/|r|³ ,

   где β — отношение светового давления к тяготению Солнца. Логики по
   имени кометы здесь нет: ветка выбирается по числам.

   Камеры и наблюдателя в этом разделе нет: всё в гелиоцентрике J2000.
   Вычитание Земли и проекция делаются снаружи и на состояние частицы
   не влияют. Это проверяется отдельно.

   β = 1 — не особый случай, а нулевая эффективная гравитация: прямая
   линия. Диапазон рабочей сетки 0 ≤ β ≤ 1; отталкивание (β > 1) — ещё
   один физический режим, и открывать его без нужды мы не будем. */

/* Скорость в плоскости орбиты, аналитически. Три ветви — те же, что у
   положения, и различаются только знаком 1−e. Численная производная
   cometVelocity остаётся на месте: она независимый вывод, и стенд
   сверяет одно с другим. */
function _кометаСкоростьВПлоскости(о, p){
  const e = о.e, q = о.q;
  if (Math.abs(1 - e) < 1e-9){                 // парабола
    const s = p.y/(2*q), c = КОМ_K*Math.sqrt(2/q)/(1 + s*s);
    return { vx: -c*s, vy: c };
  }
  if (e < 1){                                  // эллипс
    const a = p.a, n = p.n, r = p.r;
    return { vx: -a*a*n*Math.sin(p.E)/r,
             vy:  a*a*n*Math.sqrt(1 - e*e)*Math.cos(p.E)/r };
  }
  const A = -p.a, n = p.n, r = p.r;            // гипербола, A > 0
  const dH = n*A/r;
  return { vx: -A*Math.sinh(p.H)*dH,
           vy:  A*Math.sqrt(e*e - 1)*Math.cosh(p.H)*dH };
}
/* Состояние ядра: положение И скорость одним ответом, экваториальный
   J2000. Пылинке нужна точка отрыва целиком — половины не бывает. */
function cometNucleusState(о, jd){
  const p = _кометаВПлоскости(о, jd);
  const s = _кометаСкоростьВПлоскости(о, p);
  const r = _кометаВЭкватор(о, p.x, p.y), v = _кометаВЭкватор(о, s.vx, s.vy);
  return { x: r.x, y: r.y, z: r.z, vx: v.x, vy: v.y, vz: v.z, r: p.r };
}

/* Функции Штумпфа. Ряд около нуля — не украшение: прямые формулы там
   теряют значащие цифры на вычитании почти равных величин. */
function _штумпфC(z){
  if (z > 1e-4) return (1 - Math.cos(Math.sqrt(z)))/z;
  if (z < -1e-4){ const s = Math.sqrt(-z); return (Math.cosh(s) - 1)/(-z); }
  return 1/2 - z/24 + z*z/720 - z*z*z/40320;
}
function _штумпфS(z){
  if (z > 1e-4){ const s = Math.sqrt(z); return (s - Math.sin(s))/(s*s*s); }
  if (z < -1e-4){ const s = Math.sqrt(-z); return (Math.sinh(s) - s)/(s*s*s); }
  return 1/6 - z/120 + z*z/5040 - z*z*z/362880;
}
/* Распространение состояния в задаче двух тел через универсальную
   аномалию: одна формула на эллипс, параболу и гиперболу. Пылевые
   орбиты при заметном β сильно гиперболические, и делить их по типам
   значило бы завести ветвление там, где физика одна.

   Итерация Лагерра (n=5), а не голый Ньютон: у Ньютона на сильной
   гиперболе плохое начальное приближение уводит решение, у Лагерра
   сходимость глобальная. */
function _двухтельноеПродолжение(r0, v0, dt, mu){
  if (!(mu > 0)){                              // β = 1: сил нет, прямая
    return { x: r0.x + v0.x*dt, y: r0.y + v0.y*dt, z: r0.z + v0.z*dt,
             vx: v0.x, vy: v0.y, vz: v0.z };
  }
  if (dt === 0)
    return { x: r0.x, y: r0.y, z: r0.z, vx: v0.x, vy: v0.y, vz: v0.z };
  const R0 = Math.hypot(Math.hypot(r0.x, r0.y), r0.z);
  const V2 = v0.x*v0.x + v0.y*v0.y + v0.z*v0.z;
  const rv = r0.x*v0.x + r0.y*v0.y + r0.z*v0.z;
  const км = Math.sqrt(mu), альфа = 2/R0 - V2/mu;       // альфа = 1/a
  const с0 = rv/км;
  let x = альфа > 1e-9 ? км*альфа*dt : dt/R0*км;        // грубое начало
  for (let i = 0; i < 200; i++){
    const z = альфа*x*x, C = _штумпфC(z), S = _штумпфS(z);
    const F  = с0*x*x*C + (1 - альфа*R0)*x*x*x*S + R0*x - км*dt;
    const F1 = с0*x*(1 - z*S) + (1 - альфа*R0)*x*x*C + R0;
    const F2 = с0*(1 - z*C) + (1 - альфа*R0)*x*(1 - z*S);
    const под = Math.abs(16*F1*F1 - 20*F*F2);
    const зн = F1 >= 0 ? 1 : -1;
    const шаг = 5*F/(F1 + зн*Math.sqrt(под));
    x -= шаг;
    if (!isFinite(x)) return null;
    if (Math.abs(шаг) < 1e-12*(1 + Math.abs(x))) break;
  }
  const z = альфа*x*x, C = _штумпфC(z), S = _штумпфS(z);
  const f = 1 - x*x*C/R0, g = dt - x*x*x*S/км;
  const R = с0*x*(1 - z*S) + (1 - альфа*R0)*x*x*C + R0;
  const df = км*x*(z*S - 1)/(R*R0), dg = 1 - x*x*C/R;
  return { x: f*r0.x + g*v0.x, y: f*r0.y + g*v0.y, z: f*r0.z + g*v0.z,
           vx: df*r0.x + dg*v0.x, vy: df*r0.y + dg*v0.y, vz: df*r0.z + dg*v0.z };
}

/* ПЫЛИНКА. Отпущена в releaseTime с состоянием ядра, дальше — своя
   орбита под μ(1−β). Ни ионного хвоста, ни пути ядра здесь нет.

   Смысл ответа: гелиоцентрическое состояние в момент наблюдения. */
function cometDustParticle(о, observationTime, { releaseTime, beta } = {}){
  return _пылинкаИзСостояния(cometNucleusState(о, releaseTime),
                             releaseTime, observationTime, beta || 0);
}
/* То же самое, но состояние ядра уже посчитано. Отдельная дверь нужна
   сетке: у столбца одно время выброса на все β, и решать Кеплера заново
   для каждой β значило бы делать восемнадцатикратную лишнюю работу.
   Числа при этом те же самые — состояние одно и то же. */
function _пылинкаИзСостояния(я, releaseTime, observationTime, b){
  const s = _двухтельноеПродолжение(
    { x: я.x, y: я.y, z: я.z }, { x: я.vx, y: я.vy, z: я.vz },
    observationTime - releaseTime, КОМ_МЮ*(1 - b));
  if (!s) return null;
  return { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz,
           r: Math.hypot(Math.hypot(s.x, s.y), s.z),
           beta: b, releaseTime, observationTime,
           age: observationTime - releaseTime };
}
/* Качество ответа о пылинке зависит от решения В ОБОИХ моментах: и
   выброса, и наблюдения. Худшее из двух — и никакого растягивания
   решения ради длинного хвоста. */
const _КОМ_ЛЕСТНИЦА = { degraded: 0, unknown: 1, coarse: 2, good: 3 };
function cometDustQualityAt(п, releaseTime, observationTime){
  const a = cometQualityAt(п, releaseTime), b = cometQualityAt(п, observationTime);
  return (_КОМ_ЛЕСТНИЦА[a] ?? 1) <= (_КОМ_ЛЕСТНИЦА[b] ?? 1) ? a : b;
}

/* СЕТКА по ДВУМ независимым осям: β и время выброса. Структура хранится
   именно такой и не сворачивается в одну кривую — иначе синдина и
   синхрона стали бы двумя способами нарисовать одно и то же.

   Значения по умолчанию — политика показа, а не физические постоянные.
   Диапазон β намеренно ограничен единицей. */
const COMET_DUST_BETAS = [0.01, 0.03, 0.1, 0.3, 0.6, 1.0];
const COMET_DUST_AGES  = [1, 3, 7, 10, 20, 40];
function cometDustGrid(о, observationTime, настройки = {}){
  const betas = (настройки.betas || COMET_DUST_BETAS).slice();
  const ages = настройки.releaseTimes
    ? настройки.releaseTimes.map(t => observationTime - t)
    : (настройки.ages || COMET_DUST_AGES).slice();
  const releaseTimes = ages.map(a => observationTime - a);
  for (const b of betas)
    if (!(b >= 0 && b <= 1)) return null;      // β > 1 — другой режим, не наш
  const состояния = releaseTimes.map(t => cometNucleusState(о, t));
  const узлы = betas.map((b, i) => releaseTimes.map((t, j) => {
    const ч = _пылинкаИзСостояния(состояния[j], t, observationTime, b);
    return ч && Object.assign(ч, { betaIndex: i, releaseIndex: j, age: ages[j] });
  }));
  return { observationTime, betas, ages, releaseTimes, nodes: узлы };
}
/* СИНДИНА: одно β, РАЗНОЕ время выброса — след частиц одного размера,
   выпущенных в разные дни.
   СИНХРОНА: одно время выброса, РАЗНОЕ β — то, что вылетело в один миг
   и разошлось по размерам.
   Это не два способа провести кривую: у них разные постоянные оси, и
   стенд ловит перестановку определений. */
function cometSyndynes(сетка){
  if (!сетка) return [];
  return сетка.betas.map((b, i) => ({ kind: 'syndyne', beta: b,
    nodes: сетка.nodes[i].slice() }));
}
function cometSynchrones(сетка){
  if (!сетка) return [];
  return сетка.releaseTimes.map((t, j) => ({ kind: 'synchrone', releaseTime: t,
    age: сетка.ages[j], nodes: сетка.betas.map((b, i) => сетка.nodes[i][j]) }));
}

/* ══════════════════════════════════════════════════════════════════
   Натуральный вид кометы: СЕМАНТИКА  (COMETS-NATURAL-PRESENTATION-1)
   ══════════════════════════════════════════════════════════════════

   Здесь не появляется второго источника геометрии. Путь остаётся один:

     физическое состояние → кома / ионная ось / поле пылинок
        → поле показа → отрисовка

   Ни одной двери вида «нарисовать красивую комету» нет и быть не
   должно: натуральный вид — это ПОКАЗ поверх физической модели.

   Что физика, а что калибровка, разделено честно. Направление, кривизна
   и разделение структур приходят из решения и из динамики 1B. Мягкость,
   контраст и относительная яркость — калибровка показа из каталога, и
   называется она так же. Абсолютной звёздной величины здесь нет: «видно
   ли это глазом» — другой слой.

   Камеры в этом разделе по-прежнему нет: направления единичные,
   размеры угловые. Экран считается снаружи. */
const КОМЕТА_КАЛИБРОВКА = { comaScale: 0.20, dustStrength: 0.6, dustBreadth: 0.25,
                            ionStrength: 0.40, naturalExtent: 20 };
/* Плотность выборки поля — политика показа, а не физика. По β идёт
   логарифмический шаг: мелкие зёрна уносит несравнимо дальше, и равный
   шаг оставил бы половину веера без образцов. По возрасту шаг сгущается
   к голове, где кривизна синдины наибольшая.

   Оговорка, которую нельзя прятать: равный вес у логарифмически равных
   шагов по β — это УЖЕ предположение о распределении зёрен по размеру
   (dN/dlogβ = const). Своего мы не знаем, измерять его нечем, и здесь
   оно стоит как самое простое, а не как измеренное. Отсюда же следует
   наблюдаемое ограничение приёмки: яркость поперёк веера падает на
   порядки, и на экране полное поле не отличается от одной размытой
   синдины. Разделить их сможет только настоящее распределение по β —
   работа следующего milestone, а не подкрутка здесь. */
const КОМЕТА_ПОЛЕ_БЕТ = 18, КОМЕТА_ПОЛЕ_ВОЗРАСТОВ = 40;
function _полеБет(){
  const b = [];
  for (let i = 0; i < КОМЕТА_ПОЛЕ_БЕТ; i++)
    b.push(0.005*Math.pow(1.0/0.005, i/(КОМЕТА_ПОЛЕ_БЕТ - 1)));
  return b;
}
function _полеВозрастов(предел){
  const a = [];
  for (let i = 1; i <= КОМЕТА_ПОЛЕ_ВОЗРАСТОВ; i++)
    a.push(предел*Math.pow(i/КОМЕТА_ПОЛЕ_ВОЗРАСТОВ, 1.7));
  return a;
}
/* ВЕС ПОКАЗА пылинки. Имя честное: это не плотность и не масса. У нас
   нет ни производства пыли во времени, ни распределения зёрен по
   размеру, ни фазовой функции, поэтому вес несёт ровно одно —
   затухание вклада со временем полёта. Всю остальную структуру веера
   даёт СГУЩЕНИЕ образцов, то есть якобиан отображения (β, возраст) на
   небо, а это уже физика 1B, а не рисование. */
function dustPresentationWeight(beta, age, кал){
  return кал.dustStrength*Math.exp(-age/(0.55*кал.naturalExtent));
}
/* Поле пылинок: много образцов сетки, каждый — направление и вес. */
function cometDustField(о, jd, кал, E){
  const сетка = cometDustGrid(о, jd,
    { betas: _полеБет(), ages: _полеВозрастов(кал.naturalExtent) });
  if (!сетка) return null;
  const образцы = [];
  for (const ряд of сетка.nodes) for (const ч of ряд)
    образцы.push({ dir: _норм({ x: ч.x - E.x, y: ч.y - E.y, z: ч.z - E.z }),
                   weight: dustPresentationWeight(ч.beta, ч.age, кал),
                   beta: ч.beta, age: ч.age });
  return образцы;
}
/* Натуральная геометрия: кома, ионная ось и поле пылинок. Ни одного
   пикселя. */
function cometNaturalGeometry(п, о, jd, E, голова){
  if (п.comet.kind === "interstellar-object") return null;   // хвоста нет
  /* Калибровка принадлежит ОБЪЕКТУ: кома и пылевой отклик — его свойство,
     а не свойство даты. Появление может её уточнить (активность от
     возвращения к возвращению меняется), но обязано это сделать явно. */
  const кал = Object.assign({}, КОМЕТА_КАЛИБРОВКА,
                            п.comet.presentation || {}, п.apparition.presentation || {});
  const образцы = cometDustField(о, jd, кал, E);
  if (!образцы) return null;
  /* Угловой размах пыли меряется по самим образцам, а не назначается. */
  let размах = 0;
  for (const о2 of образцы){
    const c = Math.max(-1, Math.min(1, о2.dir.x*голова.x + о2.dir.y*голова.y + о2.dir.z*голова.z));
    размах = Math.max(размах, Math.acos(c)*180/Math.PI);
  }
  /* Ионный хвост длиннее и уже пылевого — это наблюдаемое соотношение, и
     здесь оно записано как калибровка показа, а не выведено из плазмы.
     ОСЬ при этом физическая: cometIonTailDirection, не трогается. */
  const ион = cometIonTailDirection(о, jd);
  return {
    calibration: кал,
    coma: { scaleDeg: кал.comaScale },
    ion: { dir: ион, lengthDeg: Math.max(0.5, размах*1.4),
           width0Deg: кал.comaScale*0.4, width1Deg: кал.comaScale*1.2,
           strength: кал.ionStrength,
           /* Продольная неоднородность детерминирована объектом и сутками:
              от кадра к кадру она не пляшет. Случайности здесь нет. */
           seed: _кометнаяЗатравка(п.comet.id, jd) },
    dust: { samples: образцы, breadthDeg: кал.dustBreadth,
            extentDays: кал.naturalExtent, spanDeg: размах,
            /* сколько узлов вдоль одной синдины — показу нужно знать шаг
               выборки, чтобы не рисовать бусины вместо хвоста */
            samplesPerSyndyne: КОМЕТА_ПОЛЕ_ВОЗРАСТОВ },
  };
}
/* Затравка текстуры: число из имени объекта и НОМЕРА СУТОК. Одинаковый
   кадр обязан рисоваться одинаково, поэтому Math.random здесь запрещён. */
function _кометнаяЗатравка(id, jd){
  let h = 2166136261;
  const s = id + "|" + Math.floor(jd);
  for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0)/4294967296;
}

/* Земля для кометных задач: точность класса 0.5° большего не требует. */
function _кометнаяЗемля(jd){
  const D = Math.PI/180, T = (jd - 2451545.0)/36525, eps = 23.43929111*D;
  const L = ((280.46646 + 36000.76983*T) % 360)*D, g = ((357.52911 + 35999.05029*T) % 360)*D;
  const lam = L + (1.914602*Math.sin(g) + 0.019993*Math.sin(2*g))*D;
  const R = 1.000001018*(1 - 0.016708634*0.016708634)/(1 + 0.016708634*Math.cos(g + (lam - L)));
  return { x: -R*Math.cos(lam), y: -R*Math.sin(lam)*Math.cos(eps), z: -R*Math.sin(lam)*Math.sin(eps) };
}
const _норм = (v) => { const r = Math.hypot(Math.hypot(v.x, v.y), v.z);
                       return { x: v.x/r, y: v.y/r, z: v.z/r }; };

/* СЦЕНА КОМЕТЫ. Пять РАЗНЫХ сущностей, и объединять их нельзя:
   голова, ионный хвост, путь ядра, направление на Солнце, направление
   движения. Последние два — учебные указатели, а не физика показа.

   Здесь только геометрия в J2000; ни камеры, ни экрана. Блеска нет
   намеренно: честной модели яркости у нас пока не существует, и
   выдумывать её ради красивой картинки мы не будем. Выбранная комета
   показывается ПОТОМУ ЧТО ВЫБРАНА, а не потому что «сейчас видна». */
function deriveCometScene(instant, выбор){
  if (!выбор || !выбор.id) return null;
  const п = cometApparition(выбор.id, выбор.apparition);
  if (!п) return null;                       // нет решения — нет и показа
  const jd = 2440587.5 + (+instant)/86400000;
  const о = п.apparition.orbit;
  const E = _кометнаяЗемля(jd);
  const g = cometGeocentric(о, jd, E);
  const V = cometVelocity(о, jd);
  const путь = cometOrbitalPath(о, jd, выбор.pastDays || 25, выбор.futureDays || 10,
                                выбор.pathStepDays || 0.5)
    .map(c => _норм({ x: c.x - E.x, y: c.y - E.y, z: c.z - E.z }));
  return {
    id: п.comet.id, kind: п.comet.kind, name: п.comet.name,
    apparition: п.apparition.id, quality: cometQualityAt(п.apparition, jd),
    provenance: п.apparition.provenance,
    /* Хвост и кома положены только КОМЕТЕ. Межзвёздный объект идёт тем же
       орбитальным механизмом, но хвоста не получает: kind решает. */
    hasTail: п.comet.kind !== "interstellar-object",
    head: _норм(g), distance: g.distance, sunDistance: g.sunDistance,
    ionTail: cometIonTailDirection(о, jd),   // физический вектор, не экранный
    motion: _норм(V),
    toSun: _норм({ x: -g.heliocentric.x, y: -g.heliocentric.y, z: -g.heliocentric.z }),
    path: путь,
    /* Пыль — ОТДЕЛЬНАЯ сущность рядом с хвостом и путём, а не их вариант.
       Просят её явно: это учебная диагностика, а не обычный вид неба. */
    dust: выбор.dust
      ? _кометнаяПыль(п, о, jd - g.distance/КОМ_СВЕТ, jd, E, выбор) : null,
    /* Натуральный вид — ПОКАЗ поверх этой же физики, а не второй её
       источник. Момент тот же запаздывающий, что у головы и у пыли. */
    natural: cometNaturalGeometry(п, о, jd - g.distance/КОМ_СВЕТ, E, _норм(g)),
  };
}
/* Пыль на сцене. Сетка β × время выброса НЕ сворачивается: в кадр идут
   оба среза и сами узлы. Проекции здесь нет — только направления от
   наблюдателя, ровно как у пути ядра; экран считается снаружи.

   Момент здесь ЗАПАЗДЫВАЮЩИЙ — тот же, на который посчитана голова.
   Это не педантизм: у NEOWISE смещение суточной пылинки и сдвиг ядра за
   время света вышли одного порядка (7.3e−5 против 8.2e−5 AU), и смесь
   двух геометрий разворачивала направление свежей пыли на десятки
   градусов. Стенд поймал это раньше картинки.

   Возраст частицы отсчитывается от того же запаздывающего момента,
   поэтому «10 суток» на сцене и «10 суток» у cometDustParticle — одно и
   то же время полёта, а не два разных. Путь ядра остаётся мгновенным,
   как был в 1A: на его масштабе поправка ниже толщины линии. */
function _кометнаяПыль(п, о, jd, jdНабл, E, выбор){
  const сетка = cometDustGrid(о, jd, { betas: выбор.dustBetas, ages: выбор.dustAges });
  if (!сетка) return null;
  const напр = (ч) => _норм({ x: ч.x - E.x, y: ч.y - E.y, z: ч.z - E.z });
  const кач = (ч) => cometDustQualityAt(п.apparition, ч.releaseTime, jdНабл);
  const линия = (к) => ({
    kind: к.kind, beta: к.beta, age: к.age, releaseTime: к.releaseTime,
    quality: к.nodes.map(кач).reduce((a, b) =>
      (_КОМ_ЛЕСТНИЦА[a] ?? 1) <= (_КОМ_ЛЕСТНИЦА[b] ?? 1) ? a : b),
    points: к.nodes.map(напр),
  });
  const частицы = [];
  for (const ряд of сетка.nodes) for (const ч of ряд)
    частицы.push({ kind: 'particle', beta: ч.beta, age: ч.age,
                   releaseTime: ч.releaseTime, quality: кач(ч), dir: напр(ч) });
  return {
    betas: сетка.betas, ages: сетка.ages,
    syndynes: cometSyndynes(сетка).map(линия),
    synchrones: cometSynchrones(сетка).map(линия),
    particles: частицы,
    /* Качество — худшее по всей сетке: длинный хвост уходит в прошлое и
       легко вылезает за окно применимости решения. Молчать нельзя. */
    quality: частицы.map(ч => ч.quality).reduce((a, b) =>
      (_КОМ_ЛЕСТНИЦА[a] ?? 1) <= (_КОМ_ЛЕСТНИЦА[b] ?? 1) ? a : b),
  };
}

const norm360 = v => ((v%360)+360)%360;
