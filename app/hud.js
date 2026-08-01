/* ══════════════════════════════════════════════════════════════════
   Показания
   ══════════════════════════════════════════════════════════════════ */
const hudDir = document.getElementById("hudDir");
const hudSub = document.getElementById("hudSub");
function compass(azFromSouth){
  const azN = (((azFromSouth + 180) % 360) + 360) % 360;   // от севера
  const names = ["С","ССВ","СВ","ВСВ","В","ВЮВ","ЮВ","ЮЮВ","Ю","ЮЮЗ","ЮЗ","ЗЮЗ","З","ЗСЗ","СЗ","ССЗ"];
  return {name:names[Math.round(azN/22.5)%16], deg:azN};
}
/* в куполе поле определяется вписыванием, а не ползунком */
function fovShown(){
  return cam.dome ? 180/cam.zoom : cam.fov;
}
function updateHud(){
  const c = compass(cam.az);
  /* ширина фиксирована: имя в слоте из трёх букв (ЮЮЗ — самое длинное),
     градусы в трёх цифрах — иначе время правее скачет при каждой смене
     Ю/ЮЗ/ЮЮЗ и на переходе 99°/100°. Шрифт моноширинный, пробелы
     держит white-space:pre. */
  hudDir.textContent = `${c.name.padEnd(3)} ${c.deg.toFixed(0).padStart(3)}°`;
  hudSub.textContent =
    `высота ${cam.alt.toFixed(0)}°   ·   поле ${fovShown().toFixed(0)}°   ·   `+
    /* увеличение показываем только когда оно есть: прибор в руках —
       событие, а «×1» в подстрочнике было бы шумом */
    /* показываем и отдаление: «×0.5» так же важно знать, как «×6» */
    (cam.dome && Math.abs(cam.zoom-1) > 0.005
       ? `×${cam.zoom.toFixed(cam.zoom<10?1:0)}   ·   ` : "")+
    `S ${fmtH(((view.st%24)+24)%24)}`;
}
function fmtH(h){
  const hh=Math.floor(h), mm=Math.floor((h-hh)*60);
  return `${String(hh).padStart(2,"0")}ʰ${String(mm).padStart(2,"0")}ᵐ`;
}

