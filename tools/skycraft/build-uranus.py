#!/usr/bin/env python3
"""Build a scoped experiment module from the exact Science API build; no network."""
import hashlib,pathlib,subprocess,sys
root=pathlib.Path(__file__).resolve().parents[2]
out=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else root/'dist/skycraft-uranus.mjs'
out.parent.mkdir(parents=True,exist_ok=True)
subprocess.run([sys.executable,str(root/'tools/build-science.py'),str(out)],check=True)
kernel=pathlib.Path(__file__).with_name('uranus-kernel.mjs').read_bytes()
identity=hashlib.sha256(hashlib.sha256(pathlib.Path(__file__).read_bytes()).digest()+hashlib.sha256(kernel).digest()).hexdigest() # fixed length digests, builder then kernel
with out.open('a') as f:f.write('\nconst URANUS_EXPERIMENT_HASH = "sha256:'+identity+'";\n'+kernel.decode())
print(out)
