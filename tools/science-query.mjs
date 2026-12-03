/* A minimal stdin/stdout replay adapter. No UI, no network. Run make science. */
import fs from 'node:fs';
import {runScience,scienceModel} from '../dist/skymap-science.mjs';
try {
  if (process.argv[2]==='--model' && process.argv.length===3) console.log(scienceModel);
  else if (process.argv.length===2) console.log(JSON.stringify(runScience(fs.readFileSync(0,'utf8')),null,2));
  else throw new Error('usage: node tools/science-query.mjs [--model] < request.json');
} catch(e){ console.error(e.message); process.exitCode=1; }
