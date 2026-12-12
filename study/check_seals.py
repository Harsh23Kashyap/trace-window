import hashlib,json
from pathlib import Path
for sealname in ('PROTOCOL_SEAL.json','EVIDENCE_SEAL.json'):
 p=Path(sealname)
 if not p.exists():continue
 for f,h in json.loads(p.read_text())['files'].items():assert hashlib.sha256(Path(f).read_bytes()).hexdigest()==h,f
print('All current scientific seals pass')
