/* ── Измерение углов у Луны: общая мерка двух стендов ─────────────────
   Вынесено из tests/moon-analemma.mjs без единой правки счёта: те же
   двери карты, те же формулы. Второй мерки заводить нельзя — стенд
   лаборатории месяца и стенд опыта с широтой обязаны спорить об одном и
   том же числе, иначе они меряют разное и согласия между ними не имеет
   смысла требовать.

   Главное здесь — направления берутся МЕСТНЫЕ, касательными к большому
   кругу. Хорда через весь экран на стереографической проекции идёт не
   туда, и первая версия этого измерения давала 17° мнимого расхождения.

   P — дверь стенда в карту, D — градус в радианах. */
export function сделатьУглы(P, D){
  const между = (a, b) => { let d = ((a - b)*180/Math.PI) % 180;
    if (d > 90) d -= 180; if (d < -90) d += 180; return Math.abs(d); };
  return function углы(к){
  const м = к.sky.moon, с = к.sky.sun, л = к.scene.luminaries.moon;
  const в = { x:0, y:0, z:0 };
  к.xf.cameraToHorizontal(к.xf.ofDateToCamera(м.ra, м.dec), в);
  const аз = (Math.atan2(в.x, в.y)/D - 180 + 720) % 360, выс = Math.asin(в.z)/D;
  const напр = (a, h) => { const A = (a + 180)*D, H = h*D, c = Math.cos(H);
    return { x: Math.sin(A)*c, y: Math.cos(A)*c, z: Math.sin(H) }; };
  const пр = (v) => { const o = {x:0,y:0};
    к.xf.project(к.xf.horizontalToCamera(v, {x:0,y:0,z:0}), o); return o; };
  const p0 = пр(напр(аз - 2, выс)), p1 = пр(напр(аз + 2, выс));
  const горизонталь = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  /* Направление на Солнце берём МЕСТНОЕ, а не по прямой через весь
     экран: в четверть и полнолуние Солнце в 90–180° от Луны, и хорда на
     стереографической проекции идёт совсем не туда, куда касательная. А
     светлый край смотрит именно вдоль большого круга. */
  const ед = (ra, dec) => { const a = ra*15*D, d = dec*D, c = Math.cos(d);
    return [c*Math.cos(a), c*Math.sin(a), Math.sin(d)]; };
  const vм = ед(м.ra, м.dec), vс = ед(с.ra, с.dec);
  const скл = vм[0]*vс[0] + vм[1]*vс[1] + vм[2]*vс[2];
  const кас = [0,1,2].map(i => vс[i] - скл*vм[i]);
  const дл = Math.hypot(...кас) || 1;
  const шаг = 1*D;
  const рядом = [0,1,2].map(i => vм[i]*Math.cos(шаг) + кас[i]/дл*Math.sin(шаг));
  const вКамеру = (v) => к.xf.ofDateToCamera(
    ((Math.atan2(v[1], v[0])/D/15) % 24 + 24) % 24,
    Math.asin(Math.max(-1, Math.min(1, v[2])))/D);
  const pм = {x:0,y:0}, pс = {x:0,y:0};
  к.xf.project(вКамеру(vм), pм);
  к.xf.project(вКамеру(рядом), pс);
  const наСолнце = Math.atan2(pс.y - pм.y, pс.x - pм.x);
  const лимб = л.limbAngleScreenRad;
  /* Касательная к эклиптике в точке Луны: сдвиг по долготе на градус при
     нулевой широте — та же эклиптика, что рисует карта. */
  const jd = P.julianDay(к.time.instant);
  const eps = P.obliq((jd - 2451545)/36525);
  const точкаЭкл = (l) => { const lr = l*D;
    const x = Math.cos(lr), y = Math.sin(lr)*Math.cos(eps), z = Math.sin(lr)*Math.sin(eps);
    return { ra: ((Math.atan2(y, x)/D/15) % 24 + 24) % 24, dec: Math.asin(z)/D }; };
  const λ = к.lab.луна.λmoon;
  const q0 = {x:0,y:0}, q1 = {x:0,y:0};
  к.xf.project(к.xf.ofDateToCamera(точкаЭкл(λ - 1).ra, точкаЭкл(λ - 1).dec), q0);
  к.xf.project(к.xf.ofDateToCamera(точкаЭкл(λ + 1).ra, точкаЭкл(λ + 1).dec), q1);
  const эклиптика = Math.atan2(q1.y - q0.y, q1.x - q0.x);
  return { высота: выс, азимут: аз, лимб, горизонталь, наСолнце,
           эклиптикаКГоризонтали: между(эклиптика, горизонталь),
           рогаКЭклиптике: лимб === undefined ? null : между(лимб + Math.PI/2, эклиптика),
           рогаКГоризонтали: лимб === undefined ? null : между(лимб + Math.PI/2, горизонталь),
           светлаяКСолнцу:   лимб === undefined ? null : между(лимб, наСолнце) };
}
}
