/* Строгая проба непрозрачности: один и тот же диск рисуется на ДВУХ
   разных фонах — чёрном и ярком, — и цвета внутри тела сравниваются.
   У твёрдого тела цвет не может зависеть от того, что за ним.

   Почему именно так, а не «яркая звезда за диском»: сперва я и написал
   пробу через яркий фон под телом, и она прошла НА СТАРОЙ СБОРКЕ — при
   alpha .9 фон даёт лишь десятую долю, и порог «пиксель светлый» её не
   ловил, а с белым фоном освещённая сторона (почти белая) сама считалась
   бы пережившим фоном. Сравнение двух фонов не зависит ни от порога, ни
   от цвета тела: разница либо ноль, либо её нет. На старой сборке проба
   даёт расхождение 50 из 255 на всех фазах Луны. */
import { createServer } from "node:http"; import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path"; import puppeteer from "puppeteer-core";
const { default:s } = await import("@sparticuz/chromium"); const путь = await s.executablePath();
function срв(к){ const sv=createServer(async(rq,rs)=>{ const п=resolve(к,decodeURIComponent(rq.url.split("?")[0]).replace(/^\/+/,"")||"skymap.html");
  try{ const т=await readFile(п); rs.writeHead(200,{"content-type":extname(п)===".html"?"text/html; charset=utf-8":"application/octet-stream"}); rs.end(т);}catch{rs.writeHead(404);rs.end();}});
  return new Promise(ok=>sv.listen(0,"127.0.0.1",()=>ok({url:`http://127.0.0.1:${sv.address().port}/skymap.html`,закрыть:()=>new Promise(r=>sv.close(r))}))); }
const сер=await срв(process.argv[2]||"/home/claude/other/skymap/dist");
const б=await puppeteer.launch({executablePath:путь,headless:"new",args:[...s.args,"--no-sandbox"],protocolTimeout:120000});
const стр=await б.newPage();
await стр.setViewport({width:800,height:600,deviceScaleFactor:2});
await стр.goto(сер.url,{waitUntil:"load"}); await new Promise(r=>setTimeout(r,1000));
let провалов=0;
const пров=(и,г,ч="")=>{ console.log(`  ${и.padEnd(50,".")} ${г?"ok  ":"FAIL"} ${ч}`); if(!г) провалов++; };
const о = await стр.evaluate(()=>{
  const х=document.createElement("canvas"); х.width=200; х.height=200;
  const c=х.getContext("2d");
  const итог=[];
  const тела = [
    ["Луна", (ц, k, угол) => drawMoonLayer(ц, {glyph:"disc",screen:{x:100,y:100},alpha:1,
        glyphRadiusPx:60,hairPx:2,phaseFraction:k,limbAngleScreenRad:угол,halo:{visible:false}},
        {layers:{moon:true}})],
    ["Земля с Луны", (ц, k, угол) => drawEarthLayer(ц, {glyph:"disc",screen:{x:100,y:100},
        alpha:1,glyphRadiusPx:60,phaseFraction:k,limbAngleScreenRad:угол}, {layers:{pl:true}})],
  ];
  for (const [имя, рисуй] of тела)
    for (const [фаза, k] of [["почти новая",0.02],["серп",0.15],["четверть",0.5],["почти полная",0.97]]){
      for (const [край, dx, dy] of [["тёмный край",-0.6,0],["терминатор",0,0]]){
        /* Один и тот же диск на ДВУХ разных фонах. У твёрдого тела цвет
           внутри не может зависеть от того, что за ним: если зависит —
           фон просвечивает, и никакая «почти непрозрачность» этого не
           оправдывает. */
        const снять = (фон) => { c.fillStyle=фон; c.fillRect(0,0,200,200);
          рисуй(c, k, 0);
          const R=8, cx=100+dx*60, cy=100+dy*60;
          return c.getImageData(Math.round(cx-R),Math.round(cy-R),2*R,2*R).data; };
        const наЧёрном = снять("#000000"), наЯрком = снять("#ff00ff");
        let худ = 0, разных = 0;
        for (let i=0;i<наЧёрном.length;i+=4){
          const d = Math.abs(наЧёрном[i]-наЯрком[i]) + Math.abs(наЧёрном[i+1]-наЯрком[i+1])
                  + Math.abs(наЧёрном[i+2]-наЯрком[i+2]);
          if (d > 6) разных++;
          худ = Math.max(худ, d);
        }
        итог.push({тело:имя, фаза, край, разных, всего:наЧёрном.length/4, худ});
      }
    }
  return итог;
});
console.log("\nзависит ли цвет тела от того, что за ним (два фона, один диск)");
for (const з of о){
  пров(`${з.тело}, ${з.фаза}, ${з.край}`, з.разных === 0,
       `пикселей, зависящих от фона: ${з.разных} из ${з.всего} (худшее расхождение ${з.худ})`);
}
await б.close(); await сер.закрыть();
console.log(провалов?`\nНЕПРОЗРАЧНОСТЬ: провалов ${провалов}`:"\nНЕПРОЗРАЧНОСТЬ: в порядке");
process.exit(провалов?1:0);
