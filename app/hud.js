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
  return cam.dome ? 180 : cam.fov;   // купол по построению показывает 180°
}
function updateHud(){
  const c = compass(cam.az);
  hudDir.textContent = `${c.name}  ${c.deg.toFixed(0)}°`;
  hudSub.textContent =
    `высота ${cam.alt.toFixed(0)}°   ·   поле ${fovShown().toFixed(0)}°   ·   `+
    `S ${fmtH(((view.st%24)+24)%24)}`;
}
function fmtH(h){
  const hh=Math.floor(h), mm=Math.floor((h-hh)*60);
  return `${String(hh).padStart(2,"0")}ʰ${String(mm).padStart(2,"0")}ᵐ`;
}

