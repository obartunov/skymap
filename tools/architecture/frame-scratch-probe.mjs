/* Diagnostic, not a regression expectation: the existing renderer's
 * camera-vector API explicitly returns scratch storage. It cannot serve
 * as an owned-value API for independent SkyCraft computations yet. */
import {P} from '../../tests/menu/lib/harness.mjs';
const viewport={w:1000,h:700,topInset:0,botInset:0};
const A=P.deriveFrame(P.state,viewport);
const B=P.deriveFrame({...P.state,time:{...P.state.time,instant:new Date('2000-01-01T12:00:00Z')}},viewport);
const a=A.xf.j2000ToCamera(10,20),saved={...a};
const b=B.xf.j2000ToCamera(6,-30);
console.log(JSON.stringify({sameObject:a===b,oldValue:saved,afterOtherFrame:{...a},newValue:{...b}}));
