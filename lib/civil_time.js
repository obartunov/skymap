/* ── Местное среднее солнечное время ── */
/* Местное среднее солнечное время (не часовой пояс UI).
   Земная календарная шкала, сдвиг восточной долготы относительно UTC.
   Сохраняем существующую семантику; отдельная шкала других тел — отдельная задача. */
/* Date.UTC treats years 0..99 as 1900..1999. The sky uses astronomical
   year numbering and the proleptic Gregorian calendar throughout. */
function utcDateMs(year, month = 0, day = 1){
  const d = new Date(0);
  d.setUTCFullYear(year, month, day);
  return d.getTime();
}
function сдвигДолготы(observer){ return (observer.longitudeEastDeg/360)*86400000; }
function местныеСутки(observer, instant){
  return Math.floor((instant.getTime() + сдвигДолготы(observer))/86400000);
}
function местнаяПолночь(observer, instant){
  return местныеСутки(observer, instant)*86400000 - сдвигДолготы(observer);
}
function местныйГод(observer, instant){
  return new Date(instant.getTime() + сдвигДолготы(observer)).getUTCFullYear();
}
function началоМестногоГода(observer, instant){
  return utcDateMs(местныйГод(observer, instant), 0, 1) - сдвигДолготы(observer);
}
