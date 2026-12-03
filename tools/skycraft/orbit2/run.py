"""Reproducible driver. Child estimator receives a training-only JSON file."""
import argparse,json,os,subprocess,sys
from pathlib import Path
HERE=Path(__file__).resolve().parent

def main():
    p=argparse.ArgumentParser();p.add_argument('out',type=Path);p.add_argument('--arc',type=int,choices=[7,34,182,365]);p.add_argument('--sigma',type=int,choices=[1,10,60]);args=p.parse_args();out=args.out.resolve();out.mkdir(parents=True,exist_ok=True)
    subprocess.run([sys.executable,str(HERE/'generate.py'),str(out)],check=True)
    for arc in [args.arc] if args.arc else [7,34,182,365]:
        for sig in [args.sigma] if args.sigma else [1,10,60]:
            d=json.loads((out/f'obs-{sig}.json').read_text());d['observations']=[r for r in d['observations'] if r['day']<=arc]
            req=out/f'train-{arc}-{sig}.json';req.write_text(json.dumps(d,indent=2)+'\n')
            result=subprocess.check_output([sys.executable,str(HERE/'fit.py'),str(req)],text=True)
            (out/f'fit-{arc}-{sig}.json').write_text(result)
            print('DONE',arc,sig,flush=True)
    if not args.arc and not args.sigma:
        (out/'summary.json').write_text(subprocess.check_output([sys.executable,str(HERE/'evaluate.py'),str(out)],text=True))
if __name__=='__main__': main()
