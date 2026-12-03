#!/usr/bin/env python3
"""Run an explicit slice of test stands; persist per-file status and output.
The build must already exist. The optional log directory isolates checkpoints.
Usage: run-suite.py MODE START END [LOG_ROOT]
"""
import sys, subprocess, pathlib, concurrent.futures, json, time
mode,start,end=sys.argv[1],int(sys.argv[2]),int(sys.argv[3])
root=pathlib.Path.cwd()
log_root=pathlib.Path(sys.argv[4]) if len(sys.argv)>4 else root.parent/'skymap-stage2-logs'
logs=log_root/mode; logs.mkdir(parents=True,exist_ok=True)
fs=sorted(pathlib.Path('tests').glob('*.mjs'))[start:end]
def run(p):
    t=time.monotonic()
    try:
        with (logs/(p.stem+'.log')).open('w') as f:
            r=subprocess.run(['node',str(p)],stdout=f,stderr=subprocess.STDOUT,timeout=65)
        rc=r.returncode
    except subprocess.TimeoutExpired:
        rc=124
    info={'test':str(p),'exit':rc,'elapsed':round(time.monotonic()-t,3)}
    (logs/(p.stem+'.json')).write_text(json.dumps(info)+'\n')
    return info
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results=list(pool.map(run,fs))
for info in results: print(info,flush=True)
sys.exit(int(any(r['exit'] for r in results)))
