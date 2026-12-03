/* Diagnostic only: a retained object card still depends on live time;
 * snapshotDisplay drops comet diagnostics. Keep these open rather than
 * claiming independent UI. Actual assembled code, fake DOM. */
import {blocks} from '../../tests/menu/lib/fake-dom.mjs';
const src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
const r=new Function(src+`
state.time.instant=new Date('2026-08-12T23:00:00Z');
state.observer=createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6});
state.ui.lang='ru';rebuildFrame();
const obj={kind:'точка эклиптики',entityId:'ecliptic:90',name:{ru:'летнее солнцестояние',en:'summer solstice'}};
const pickDecl=rows=>rows.find(r=>r.k?.en==='declination')?.v;
const first=pickDecl(objectInfo(obj));
state.time.instant=new Date('-002999-06-21T12:00:00Z');rebuildFrame();
const later=pickDecl(objectInfo(obj));
state.display.comet={id:'1P',apparition:'1986',diagnostic:true};
const snap=snapshotDisplay(state.display);
return {retainedCard:{first,later,changed:first!==later},cometDiagnostic:{live:state.display.comet.diagnostic,snapshot:snap.comet?.diagnostic??null}};
`)();
console.log(JSON.stringify(r,null,2));
if(!r.retainedCard.first||!r.retainedCard.later)throw Error('missing declination fixture');
