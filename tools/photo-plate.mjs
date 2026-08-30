/* COMET-PHOTO-OBSERVATION-RECON: наблюдательная сторона. Разведка.

   Production не трогает и не импортируется им. Здесь только то, что
   нужно, чтобы ПОЛОЖИТЬ рассчитанную геометрию на фотографию и мерить по
   ней — не подменяя физику обработкой изображения.

   Опасность на этом шаге поменялась. Раньше можно было подогнать
   renderer; теперь можно незаметно подогнать физическую меру под
   свойства самого снимка: проекцию, кроп, PSF, нелинейную растяжку,
   насыщение. Поэтому здесь два раздельных слоя и жёсткая граница между
   ними:

     пластинка (astrometry)   небо → пиксели, и только
     меры                     считаются В НЕБЕ, по (ρ, PA) вокруг ядра

   Пластинка НЕ имеет права влиять на измеряемые величины. Стенд
   tests/comet-photo-observation.mjs проверяет это прямо.

   Решения астрометрии по звёздам здесь НЕТ: чтобы её решить, нужен сам
   снимок. Модель пластинки — то, что решение вернёт; сам решатель
   появится вместе с фотографией. Оценивать пластинку по хвосту кометы
   запрещено договором и здесь невозможно по устройству: хвост в эти
   функции не входит вовсе. */

const D = Math.PI/180;

/* ── ПЛАСТИНКА ────────────────────────────────────────────────────────
   Гномоническая (TAN) проекция — то, что даёт обычное astrometric
   solution. Условности названы, потому что их легко перепутать и
   ошибка будет выглядеть как физика:

     x вправо, y ВНИЗ (как в растре)
     rotationDeg — позиционный угол направления «вверх по кадру»,
       считается от севера к востоку
     parity = −1 — обычный снимок неба: при севере вверху восток СЛЕВА
     parity = +1 — зеркальный кадр
     scaleArcsec — угловой размер пикселя */
export function makePlate({ raDeg, decDeg, scaleArcsec, rotationDeg = 0,
                            parity = -1, width = 1000, height = 1000,
                            crpixX, crpixY } = {}){
  return { raDeg, decDeg, scaleArcsec, rotationDeg, parity, width, height,
           crpixX: crpixX === undefined ? width/2 : crpixX,
           crpixY: crpixY === undefined ? height/2 : crpixY };
}
/* Небо → пиксели. Возвращает null для точек за полусферой пластинки. */
export function skyToPixel(plate, raDeg, decDeg){
  const a0 = plate.raDeg*D, d0 = plate.decDeg*D, a = raDeg*D, d = decDeg*D;
  const cosc = Math.sin(d0)*Math.sin(d) + Math.cos(d0)*Math.cos(d)*Math.cos(a - a0);
  if (cosc <= 1e-6) return null;
  const ξ = Math.cos(d)*Math.sin(a - a0)/cosc/D;                        // восток, градусы
  const η = (Math.cos(d0)*Math.sin(d) - Math.sin(d0)*Math.cos(d)*Math.cos(a - a0))/cosc/D;
  const s = plate.scaleArcsec/3600, θ = plate.rotationDeg*D, p = plate.parity;
  return { x: plate.crpixX + p*(ξ*Math.cos(θ) - η*Math.sin(θ))/s,
           y: plate.crpixY - (ξ*Math.sin(θ) + η*Math.cos(θ))/s };
}
export function vecToRaDec(v){
  const r = Math.hypot(Math.hypot(v.x, v.y), v.z);
  return { raDeg: ((Math.atan2(v.y, v.x)/D) % 360 + 360) % 360,
           decDeg: Math.asin(Math.max(-1, Math.min(1, v.z/r)))/D };
}
export function vecToPixel(plate, v){
  const { raDeg, decDeg } = vecToRaDec(v);
  return skyToPixel(plate, raDeg, decDeg);
}
/* Направление на кадре → позиционный угол НА НЕБЕ. Обратное к правилу
   выше; нужно затем, чтобы измеренное по пикселям можно было назвать
   астрономической величиной — и чтобы неверная пластинка это ломала. */
export function imageAngleToSkyPA(plate, dx, dy){
  const φ = plate.rotationDeg + Math.atan2(plate.parity*dx, -dy)/D;
  return ((φ % 360) + 360) % 360;
}

/* ── ГЕОМЕТРИЯ НА НЕБЕ ────────────────────────────────────────────────
   Базис вокруг головы: север и восток в картинной плоскости. Всё, что
   меряется, меряется здесь, а пиксели — только способ прочитать снимок. */
export function skyBasis(head){
  const н = v => { const r = Math.hypot(Math.hypot(v.x, v.y), v.z);
                   return { x: v.x/r, y: v.y/r, z: v.z/r }; };
  const u = н(head);
  const с = н({ x: -u.x*u.z, y: -u.y*u.z, z: 1 - u.z*u.z });
  const в = н({ x: с.y*u.z - с.z*u.y, y: с.z*u.x - с.x*u.z, z: с.x*u.y - с.y*u.x });
  return { u, север: с, восток: в };
}
/* Направление на удалении ρ и позиционном угле pa от головы. */
export function arcDirection(head, rhoDeg, paDeg){
  const { u, север, восток } = skyBasis(head);
  const c = Math.cos(rhoDeg*D), s = Math.sin(rhoDeg*D);
  const cp = Math.cos(paDeg*D), sp = Math.sin(paDeg*D);
  return { x: u.x*c + (север.x*cp + восток.x*sp)*s,
           y: u.y*c + (север.y*cp + восток.y*sp)*s,
           z: u.z*c + (север.z*cp + восток.z*sp)*s };
}

/* ── P4: НЕВЗВЕШЕННАЯ НАКЛАДКА ────────────────────────────────────────
   Ядро, антисолнечная ось, выбранные синдины и синхроны — и ни одного
   веса. Совпадать обязаны КООРДИНАТЫ. Если не совпали, весами это
   исправлять запрещено: q не двигает точки, и первым же движением такая
   «поправка» была бы подлогом. */
export function unweightedOverlay(plate, поле, { syndyneBetas, synchroneAges } = {}){
  const ядро = vecToPixel(plate, поле.head);
  const ось = [];
  for (let i = 0; i <= 40; i++){
    const т = vecToPixel(plate, arcDirection(поле.head, i*0.5, ionPA(поле)));
    if (т) ось.push(т);
  }
  const поβ = new Map(), поВозр = new Map();
  for (const о of поле.samples){
    if (!поβ.has(о.beta)) поβ.set(о.beta, []);
    if (!поВозр.has(о.age)) поВозр.set(о.age, []);
    поβ.get(о.beta).push(о); поВозр.get(о.age).push(о);
  }
  const ближайшее = (ключи, знач) =>
    ключи.reduce((a, b) => Math.abs(b - знач) < Math.abs(a - знач) ? b : a);
  const кβ = [...поβ.keys()].sort((a, b) => a - b);
  const кВ = [...поВозр.keys()].sort((a, b) => a - b);
  const линия = (список, поле2) => список
    .sort((a, b) => a[поле2] - b[поле2])
    .map(о => vecToPixel(plate, о.dir)).filter(Boolean);
  return {
    nucleus: ядро,
    ionAxis: ось,
    syndynes: (syndyneBetas || [0.05, 0.2, 0.6]).map(b => {
      const к = ближайшее(кβ, b);
      return { beta: к, points: линия(поβ.get(к).slice(), 'age') };
    }),
    synchrones: (synchroneAges || [3, 10, 20]).map(a => {
      const к = ближайшее(кВ, a);
      return { age: к, points: линия(поВозр.get(к).slice(), 'beta') };
    }),
  };
}
/* Позиционный угол антисолнечного направления — из физики поля, не из
   снимка. */
export function ionPA(поле){
  const { u, север, восток } = skyBasis(поле.head);
  const i = поле.ion;
  const пр = i.x*u.x + i.y*u.y + i.z*u.z;
  const p = { x: i.x - пр*u.x, y: i.y - пр*u.y, z: i.z - пр*u.z };
  return ((Math.atan2(p.x*восток.x + p.y*восток.y + p.z*восток.z,
                      p.x*север.x + p.y*север.y + p.z*север.z)/D) % 360 + 360) % 360;
}

/* ── СИНТЕТИЧЕСКИЙ КАДР ───────────────────────────────────────────────
   Нужен ТОЛЬКО стенду: на нём проверяется, что растяжка и пластинка не
   могут изменить геометрические меры. Настоящей фотографии он не
   заменяет и в сравнение с наблюдением не входит. */
export function rasteriseSamples(plate, образцы, { sigmaPx = 3 } = {}){
  const W = plate.width, H = plate.height, буф = new Float64Array(W*H);
  const R = Math.ceil(3*sigmaPx), k = 1/(2*sigmaPx*sigmaPx);
  for (const о of образцы){
    const т = vecToPixel(plate, о.dir);
    if (!т) continue;
    const x0 = Math.max(0, Math.floor(т.x - R)), x1 = Math.min(W - 1, Math.ceil(т.x + R));
    const y0 = Math.max(0, Math.floor(т.y - R)), y1 = Math.min(H - 1, Math.ceil(т.y + R));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){
      const d2 = (x - т.x)**2 + (y - т.y)**2;
      if (d2 > R*R) continue;
      буф[y*W + x] += (о.weight === undefined ? 1 : о.weight)*Math.exp(-d2*k);
    }
  }
  return буф;
}
/* Профиль по дуге, ПРОЧИТАННЫЙ С КАДРА. Точки дуги строятся в небе и
   переводятся в пиксели пластинкой — так измеренная величина остаётся
   астрономической, а не «углом на картинке». */
export function arcFromImage(plate, буф, head, rhoDeg, шагPA = 1){
  const W = plate.width, H = plate.height, ряд = [];
  for (let pa = 0; pa < 360; pa += шагPA){
    const т = vecToPixel(plate, arcDirection(head, rhoDeg, pa));
    if (!т){ ряд.push({ pa, value: 0, outside: true }); continue; }
    const x = Math.round(т.x), y = Math.round(т.y);
    ряд.push({ pa, value: (x < 0 || y < 0 || x >= W || y >= H) ? 0 : буф[y*W + x],
               outside: x < 0 || y < 0 || x >= W || y >= H });
  }
  return ряд;
}
/* Хребет и вторичный горб по дуге. Монотонная растяжка кадра не может
   изменить ни то, ни другое — на этом и держится граница между
   геометрией и фотометрией. */
export function ridgeFromArc(ряд, разделение = 20){
  let пик = -Infinity, iПик = -1;
  ряд.forEach((т, i) => { if (т.value > пик){ пик = т.value; iПик = i; } });
  if (iПик < 0 || !(пик > 0)) return null;
  const шаг = ряд.length ? 360/ряд.length : 1;
  let второй = -Infinity, iВторой = -1;
  ряд.forEach((т, i) => {
    const d = Math.min(Math.abs(i - iПик), ряд.length - Math.abs(i - iПик))*шаг;
    if (d >= разделение && т.value > второй){ второй = т.value; iВторой = i; }
  });
  return { ridgePA: ряд[iПик].pa, peak: пик,
           secondPA: iВторой < 0 ? null : ряд[iВторой].pa,
           secondRatio: второй > 0 ? второй/пик : 0,
           bimodal: второй > 0 && второй/пик > 0.5 };
}
