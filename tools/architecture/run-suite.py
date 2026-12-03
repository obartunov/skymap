import sys, subprocess, pathlib, concurrent.futures, json, time
mode,start,end=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); root=pathlib.Path.cwd(); logs=root.parent/'skymap-stage2-logs'/mode; logs.mkdir(exist_ok=True)
fs=sorted(pathlib.Path('tests').glob('*.mjs'))[start:end]
def run(p):
 t=time.monotonic()
 try:
  with (logs/(p.stem+'.log')).open('w') as f: r=subprocess.run(['node',str(p)],stdout=f,stderr=subprocess.STDOUT,timeout=65)
  rc=r.returncode
 except subprocess.TimeoutExpired:rc=124
 info={'test':str(p),'exit':rc,'elapsed':round(time.monotonic()-t,3)}
 (logs/(p.stem+'.json')).write_text(json.dumps(info)+'\n');return info
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 for info in pool.map(run,fs):print(info,flush=True)
