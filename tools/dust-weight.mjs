/* COMET-DUST-WEIGHT-RECON: модель веса пылинки. Разведка.

   Production не трогает и не импортируется им. Вывод — docs/comet-dust-
   weight-recon.md; здесь только формулы и ни одной подгонки.

       dN/da ∝ a^(−q),  β ∝ 1/a
         ⇒ dN/dlogβ ∝ β^(q−1)
       σ ∝ a² ∝ β^(−2)
         ⇒ dI/dlogβ ∝ β^(q−3)

   Отсюда главное, ради чего разведка и затеяна: нынешний равный вес у
   логарифмически равных шагов по β есть q = 3, а не отсутствие гипотезы.

   Модуль чистый: ни DOM, ни сборки, ни состояния. Его можно звать и из
   стенда, и из инструмента. */

export const Q_РАВНЫХ_ВЕСОВ = 3;

/* Вес рассеяния на логарифмический интервал по β. Нормирован на β = 1,
   чтобы разные q можно было класть рядом: общий множитель не наблюдаем,
   наблюдаемо только ОТНОШЕНИЕ вкладов вдоль веера. */
export function scatteringPerLogBeta(beta, q){
  return Math.pow(beta, q - 3);
}
/* Радиус зерна в микронах по β, для отчёта: k ≈ 0.6 мкм при ρ = 1 г/см³
   и Q_pr = 1. Число справочное, в метрики не входит. */
export function grainRadiusMicron(beta, k = 0.6){ return k/beta; }

/* История выброса. Отдельная ручка, и смешивать её с q нельзя: q задаёт
   распределение ПОПЕРЁК веера на данном радиусе, f(t) — распределение
   по радиусу. */
export function releaseWeight(age, модель = {}){
  const вид = модель.kind || "constant";
  if (вид === "constant") return 1;
  if (вид === "decay") return Math.exp(-age/Math.max(1e-9, модель.tau || 10));
  if (вид === "impulsive"){
    const t0 = модель.at === undefined ? 10 : модель.at;
    const τ = Math.max(1e-9, модель.tau || 1);
    return Math.exp(-0.5*Math.pow((age - t0)/τ, 2));
  }
  throw new Error("неизвестная история выброса: " + вид);
}
/* Полный вес образца. s(β, age) ≡ 1 — разрушение и потускнение зёрен не
   моделируются, и место для них названо именно здесь, а не забыто. */
export function dustReconWeight(beta, age, { q = 3, release } = {}){
  return releaseWeight(age, release || {})*scatteringPerLogBeta(beta, q);
}

/* ── Метрики. Углы вокруг ядра, никакой проекции на экран и никакой
   тональной кривой: это физические меры, а не показ. ──────────────── */

/* Переводит образцы (направление + вес) в полярные координаты вокруг
   головы: ρ — угловое удаление в градусах, PA — позиционный угол,
   0° север, 90° восток. Кадра здесь нет; есть только небо. */
export function toPolar(head, samples){
  const D = Math.PI/180;
  const н = v => { const r = Math.hypot(Math.hypot(v.x, v.y), v.z);
                   return { x: v.x/r, y: v.y/r, z: v.z/r }; };
  const u = н(head);
  const с = н({ x: -u.x*u.z, y: -u.y*u.z, z: 1 - u.z*u.z });
  const в = н({ x: с.y*u.z - с.z*u.y, y: с.z*u.x - с.x*u.z, z: с.x*u.y - с.y*u.x });
  return samples.map(о => {
    const d = н(о.dir);
    const пр = d.x*u.x + d.y*u.y + d.z*u.z;
    const ρ = Math.acos(Math.max(-1, Math.min(1, пр)))/D;
    const p = { x: d.x - пр*u.x, y: d.y - пр*u.y, z: d.z - пр*u.z };
    const pa = ((Math.atan2(p.x*в.x + p.y*в.y + p.z*в.z,
                            p.x*с.x + p.y*с.y + p.z*с.z)/D) % 360 + 360) % 360;
    return { rho: ρ, pa, weight: о.weight, beta: о.beta, age: о.age };
  });
}
/* Профиль поперёк хвоста на кольце [r1, r2): взвешенная гистограмма по
   позиционному углу. Ядра сглаживания нет вовсе — только ширина корзины,
   и она печатается вместе с результатом. */
export function crossProfile(polar, r1, r2, шагPA = 2){
  const N = Math.round(360/шагPA), корзины = new Float64Array(N);
  let всего = 0, штук = 0;
  for (const т of polar){
    if (т.rho < r1 || т.rho >= r2) continue;
    корзины[Math.floor(т.pa/шагPA) % N] += т.weight;
    всего += т.weight; штук++;
  }
  if (!(всего > 0)) return null;
  /* Хребет и ширина считаются относительно КРУГОВОГО среднего: веер может
     лежать через 0°, и наивное среднее дало бы противоположную сторону. */
  let sx = 0, sy = 0;
  for (let i = 0; i < N; i++){
    const a = (i + 0.5)*шагPA*Math.PI/180;
    sx += корзины[i]*Math.sin(a); sy += корзины[i]*Math.cos(a);
  }
  const среднее = ((Math.atan2(sx, sy)*180/Math.PI) % 360 + 360) % 360;
  const R = Math.hypot(sx, sy)/всего;                       // мера сосредоточенности
  const кругСКО = Math.sqrt(Math.max(0, -2*Math.log(Math.max(1e-12, R))))*180/Math.PI;
  let пик = 0, iПик = 0;
  for (let i = 0; i < N; i++) if (корзины[i] > пик){ пик = корзины[i]; iПик = i; }
  /* Полная ширина на половине высоты — по корзинам, идущим от пика в обе
     стороны, с переходом через 0°. */
  let л = 0, п = 0;
  while (л < N/2 && корзины[((iПик - л - 1) % N + N) % N] > пик/2) л++;
  while (п < N/2 && корзины[(iПик + п + 1) % N] > пик/2) п++;
  /* Двугорбость. Кольцо постоянного радиуса пересекают ДВЕ ветви поля:
     молодая пыль большого β и старая пыль малого β. Хребет перескакивает
     с одной на другую, когда q переходит через 3, и это сам результат, а
     не сбой меры. Молчать о нём нельзя: без флага «ширина хребта» в
     соседних строках таблицы означала бы разные вещи. */
  let второй = 0, iВторой = -1;
  for (let i = 0; i < N; i++){
    const рядом = Math.min(Math.abs(i - iПик), N - Math.abs(i - iПик))*шагPA < 20;
    if (!рядом && корзины[i] > второй){ второй = корзины[i]; iВторой = i; }
  }
  return { ridgePA: (iПик + 0.5)*шагPA, meanPA: среднее, fwhmPA: (л + п + 1)*шагPA,
           circSdPA: кругСКО, total: всего, count: штук, peak: пик,
           secondPA: iВторой < 0 ? null : (iВторой + 0.5)*шагPA,
           secondRatio: пик > 0 ? второй/пик : 0,
           bimodal: пик > 0 && второй/пик > 0.5,
           bins: Array.from(корзины), binPA: шагPA };
}
/* Радиальный профиль вдоль хребта: поверхностная плотность веса в
   ячейке (кольцо × корзина по PA), то есть вес, делённый на площадь
   этой ячейки на небе. Делить обязательно — иначе «профиль» окажется
   рассказом о том, что площадь кольца растёт с радиусом. */
export function radialProfile(polar, кольца, шагPA = 2){
  const строки = [];
  for (let i = 0; i + 1 < кольца.length; i++){
    const r1 = кольца[i], r2 = кольца[i+1];
    const c = crossProfile(polar, r1, r2, шагPA);
    if (!c){ строки.push({ r1, r2, empty: true }); continue; }
    const rс = (r1 + r2)/2;
    const площадь = (шагPA*Math.PI/180)*rс*(r2 - r1);      // кв. градусы
    строки.push({ r1, r2, rMid: rс, ridgePA: c.ridgePA, fwhmPA: c.fwhmPA,
                  circSdPA: c.circSdPA, count: c.count,
                  bimodal: c.bimodal, secondPA: c.secondPA, secondRatio: c.secondRatio,
                  surface: c.peak/Math.max(1e-12, площадь),
                  /* раскрытие веера в градусах поперёк, а не в PA */
                  fanWidthDeg: 2*rс*Math.sin(c.fwhmPA/2*Math.PI/180) });
  }
  return строки;
}
