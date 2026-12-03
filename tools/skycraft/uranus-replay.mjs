import fs from 'node:fs';
import {uranusRequest,runUranusExperiment} from '../../dist/skycraft-uranus.mjs';
const request=process.argv.includes('--request')?null:fs.readFileSync(0,'utf8');
console.log(JSON.stringify(request===null?uranusRequest():runUranusExperiment(request),null,2));
