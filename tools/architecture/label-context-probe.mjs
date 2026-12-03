/* Diagnostic for next gate: explicit frame size and label scale versus
 * ambient currentLabelPolicy/currentLabelPalette. This does not assert the
 * existing adapters were intended as public pure functions. */
import {blocks} from '../../tests/menu/lib/fake-dom.mjs';
const src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
const result=new Function(src+`
setInputViewport({cssW:1000,cssH:700,dpr:1,topInset:0,botInset:0});
state.time.instant=new Date('2026-07-29T21:06:00Z');state.display.labelScale=0.8;rebuildFrame();
const A=frame;
const snapshot=()=>({oldLabelPx:A.xf.labelPx(13),expectedPadPx:A.xf.px(2,0),policy:currentLabelPolicy(),stroke:currentLabelPalette().roles['sun-mark'].lineWidth});
const before=snapshot();
state.display.labelScale=1.6;setInputViewport({cssW:500,cssH:350,dpr:3,topInset:0,botInset:0});rebuildFrame();
return {before,after:snapshot()};`)();
console.log(JSON.stringify(result,null,2));
