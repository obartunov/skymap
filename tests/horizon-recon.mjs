/* WHEN-ABOVE-HORIZON-RECON: границы разведки.

   Стенд держит то, что разведка утверждает, и ловит мутации, ради
   которых она затевалась: замороженную эфемериду, чтение места человека
   вместо места показа, поиск за границей решения, только смену знака и
   середину интервала вместо максимума. */

import { надГоризонтом, высотаКометы, высотаСолнца, doors as P }
  from '../tools/horizon-recon.mjs';

let fails = 0, было = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const ok = (t) => { if (fails === было) console.log('  ok    ' + t); было = fails; };
const jd = (y, m, d, h = 0) => Date.UTC(y, m, d, h)/86400000 + 2440587.5;

P.setInputViewport({ w: 900, h: 900, cssW: 900, cssH: 900, dpr: 1 }, { top: 0, bot: 0 });
Object.assign(P.state.observer, { body: 'earth', latitudeDeg: 55.75, longitudeEastDeg: 37.62,
  air: true, pole: null, spin: null, rotationPeriodMs: null, offset: null });
P.state.latlab = { active: false, latitudeDeg: 55.75 };

/* ── O. ОРАКУЛ ГАЛЛЕЯ ─────────────────────────────────────────────────
   Контрольная точка обязана попасть ВНУТРЬ интервала — и не быть выдана
   за хорошее наблюдение. */
{
  const r = надГоризонтом('1P', '1986', jd(1985, 9, 1), jd(1986, 4, 1), { coarseMin: 20 });
  must(r && r.intervals.length > 100, `интервалов ${r && r.intervals.length}`);
  const кт = jd(1986, 2, 21, 6) + 1/1440;
  const и = r.intervals.find(x => кт >= x.start && кт <= x.end);
  must(и, 'контрольная точка 1986-03-21 06:01 UT не попала ни в один интервал');
  must(Math.abs(высотаКометы(P.cometApparition('1P', '1986').apparition.orbit, кт,
                             P.наблюдательПоказа(P.state)).alt - 4.9) < 0.2,
       'высота в контрольной точке разошлась с картой');
  must(и.sunAtMax > 5, `Солнце в максимум ${и.sunAtMax.toFixed(0)}° — фикстура не про день`);
  /* И ни одного слова о видимости в ответе. */
  const с = JSON.stringify(r);
  for (const слово of ['visible', 'observable', 'bestTime', 'best_time'])
    must(!с.includes(слово), `в ответе появилось ${слово} — это фотометрия, которой нет`);
  /* Лучшее окно ноября 1985 — независимая проверка прежнего замера. */
  const лучший = r.intervals.reduce((a, b) => b.maxAltitude > a.maxAltitude ? b : a);
  must(Math.abs(лучший.maxAltitude - 56.6) < 0.3, `лучший максимум ${лучший.maxAltitude.toFixed(1)}°`);
  must(лучший.sunAtMax < -30, `в лучшем окне Солнце ${лучший.sunAtMax.toFixed(0)}°`);
  ok(`Галлей: ${r.intervals.length} интервалов, контрольная точка внутри ` +
     `(макс ${и.maxAltitude.toFixed(1)}°, Солнце ${и.sunAtMax.toFixed(0)}°), ` +
     `лучший ${лучший.maxAltitude.toFixed(1)}° при Солнце ${лучший.sunAtMax.toFixed(0)}°`);
}

/* ── N. ДВИЖЕНИЕ ПРОТИВ ЗАМОРОЗКИ ─────────────────────────────────────
   Достижимость значения: фикстура обязана ПОКАЗЫВАТЬ, зачем движущемуся
   объекту свой решатель. Замороженная эфемерида должна ошибаться
   измеримо, иначе разведка ничего не доказала. */
{
  const a = jd(2020, 6, 15), b = jd(2020, 6, 25);
  const наст = { coarseMin: 20, thresholdDeg: 20 };
  const дв = надГоризонтом('C/2020 F3', '2020', a, b, наст);
  must(дв.intervals.length >= 8, `движущееся решение дало ${дв.intervals.length} интервалов`);
  for (const где of [дв.intervals[0].start, (дв.intervals[0].start + дв.intervals[0].end)/2]){
    const ст = надГоризонтом('C/2020 F3', '2020', a, b, { ...наст, frozenAt: где });
    let макс = 0;
    for (let i = 0; i < Math.min(дв.intervals.length, ст.intervals.length); i++)
      макс = Math.max(макс, Math.abs(дв.intervals[i].start - ст.intervals[i].start)*1440,
                            Math.abs(дв.intervals[i].end - ст.intervals[i].end)*1440);
    must(макс > 60, `заморозка ошибается всего на ${макс.toFixed(1)} мин — фикстура ничего не доказывает`);
  }
  ok('NEOWISE: замороженная эфемерида ошибается на часы — движущемуся объекту нужен свой решатель');
}

/* ── Ш. ШИРОТА, И ТОЛЬКО ДВЕРЬЮ ПОКАЗА ────────────────────────────────
   Заодно проверка DISPLAY-OBSERVER-1: место человека неприкосновенно. */
{
  const a = jd(1986, 2, 15), b = jd(1986, 2, 25);
  const мск = надГоризонтом('1P', '1986', a, b, { coarseMin: 20 });
  P.state.latlab = { active: true, latitudeDeg: -35 };
  const юг = надГоризонтом('1P', '1986', a, b, { coarseMin: 20 });
  P.state.latlab = { active: false, latitudeDeg: 55.75 };
  const макс = (r) => Math.max(...r.intervals.map(и => и.maxAltitude));
  const часы = (r) => r.intervals.reduce((s, и) => s + и.hours, 0);
  must(макс(юг) - макс(мск) > 40, `широта не изменила максимум: ${макс(мск).toFixed(1)} и ${макс(юг).toFixed(1)}`);
  must(часы(юг) > часы(мск)*2, `часы над горизонтом: ${часы(мск).toFixed(1)} и ${часы(юг).toFixed(1)}`);
  must(мск.observerLat === 55.75 && юг.observerLat === -35, 'решатель взял не ту широту');
  must(P.state.observer.latitudeDeg === 55.75, 'разведка изменила место человека');
  ok(`широта: Москва ${макс(мск).toFixed(1)}° / ${часы(мск).toFixed(1)} ч, ` +
     `−35° ${макс(юг).toFixed(1)}° / ${часы(юг).toFixed(1)} ч; место человека цело`);
}

/* ── Г. ГРАНИЦА РЕШЕНИЯ ───────────────────────────────────────────────
   За окном применимости эфемериды нет — есть экстраполяция. Край окна
   обязан быть НАЗВАН краем, а не выдан за восход. */
{
  const w = P.cometApparition('1P', '1986').apparition.window;
  const r = надГоризонтом('1P', '1986', w[0] - 400, w[1] + 400, { coarseMin: 60 });
  must(r.clipped, 'запрос за окном не помечен обрезанным');
  for (const и of r.intervals){
    must(и.start >= w[0] - 1e-6 && и.end <= w[1] + 1e-6,
         `интервал ${и.start} … ${и.end} вылез за окно ${w[0]} … ${w[1]}`);
  }
  const первый = r.intervals[0], последний = r.intervals[r.intervals.length - 1];
  must(первый.startsAtSolutionBoundary || Math.abs(первый.start - w[0]) > 0.5,
       'первый интервал начался на краю окна и не помечен');
  must(последний.endsAtSolutionBoundary || Math.abs(последний.end - w[1]) > 0.5,
       'последний интервал кончился на краю окна и не помечен');
  ok(`граница решения: всё внутри окна, края помечены, а не названы восходом`);
}

/* ── М. МАКСИМУМ — НЕ СЕРЕДИНА ────────────────────────────────────────
   У движущегося объекта кульминация не обязана быть посередине окна. */
{
  const r = надГоризонтом('C/2020 F3', '2020', jd(2020, 6, 15), jd(2020, 6, 25),
                          { coarseMin: 20, thresholdDeg: 20 });
  let сдвиг = 0, худший = null;
  for (const и of r.intervals){
    const сер = (и.start + и.end)/2;
    const д = Math.abs(и.maxAt - сер)*1440;
    if (д > сдвиг){ сдвиг = д; худший = и; }
    /* И сам максимум обязан быть не хуже, чем на краях и в середине. */
    must(и.maxAltitude >= высотаКометы(P.cometApparition('C/2020 F3', '2020').apparition.orbit,
         сер, P.наблюдательПоказа(P.state)).alt - 1e-6, 'максимум ниже середины интервала');
  }
  must(сдвиг > 1, `максимум всегда в середине (макс. сдвиг ${сдвиг.toFixed(1)} мин)`);
  ok(`максимум ищется отдельно: уходит от середины на ${сдвиг.toFixed(0)} мин`);
}

/* ── Д. МАССИВ, А НЕ ПАРА ─────────────────────────────────────────────
   Один день не обязан давать один восход и один заход. */
{
  const r = надГоризонтом('1P', '1986', jd(1985, 10, 1), jd(1985, 10, 8), { coarseMin: 20 });
  must(Array.isArray(r.intervals), 'ответ не массив');
  must(!('rise' in r) && !('set' in r), 'в ответе завелись rise/set');
  must(r.intervals.length >= 5, `за неделю ${r.intervals.length} интервалов`);
  must(Array.isArray(r.grazing), 'касания не собираются вовсе');
  /* КАСАНИЕ. На обычных фикстурах его не случилось ни разу, и проверка
     «массив на месте» ничего бы не сторожила. Поэтому случай строится
     НАМЕРЕННО: берём порог чуть ВЫШЕ суточного максимума — кривая
     подходит к нему и уходит, не сменив знака. Одной смены знака мало
     ровно здесь. */
  const сут = надГоризонтом('1P', '1986', jd(1985, 10, 3), jd(1985, 10, 5), { coarseMin: 20 });
  const M = Math.max(...сут.intervals.map(и => и.maxAltitude));
  const к = надГоризонтом('1P', '1986', jd(1985, 10, 3), jd(1985, 10, 5),
                          { coarseMin: 20, thresholdDeg: M + 0.15, grazingDeg: 0.6 });
  must(к.intervals.length < сут.intervals.length,
       `порог выше максимума не убрал интервалы: ${к.intervals.length}`);
  must(к.grazing.length > 0,
       `касание при пороге ${(M + 0.15).toFixed(2)}° не найдено — смены знака нет, а событие есть`);
  must(к.grazing.every(g => g.alt <= M + 0.15 + 1e-9), 'касание помечено выше порога');
  ok(`ответ — массив: за неделю ${r.intervals.length} интервалов; ` +
     `порог ${(M + 0.15).toFixed(2)}° даёт ${к.grazing.length} касаний без смены знака`);
}

/* ── П. PRODUCTION НЕ ТРОНУТ ──────────────────────────────────────────
   Разведка не имеет права протечь в дерево. */
{
  const fs = await import('fs');
  const инстр = fs.readFileSync(new URL('../tools/horizon-recon.mjs', import.meta.url), 'utf8');
  /* Смотрим КОД, а не комментарии: слово «state.observer» в объяснении
     запрета — не чтение места человека. */
  const код = инстр.replace(/\/\*[\s\S]*?\*\//g, '').replace(/наблюдательПоказа\(P\.state\)/g, '');
  must(!/state\.observer/.test(код), 'разведка читает место человека напрямую');
  for (const f of ['find.js', 'search.js', 'objects.js']){
    const s = fs.readFileSync(new URL('../app/' + f, import.meta.url), 'utf8');
    must(!/надГоризонтом|horizon-recon/.test(s), `разведка протекла в app/${f}`);
  }
  ok('разведка снаружи: production про неё не знает, место человека не читается');
}

console.log(fails ? `\nПРОВАЛОВ: ${fails}` : '\nкогда над горизонтом: границы держатся');
process.exit(fails ? 1 : 0);
