from pathlib import Path
import json,hashlib

def main():
 d=json.loads(Path('inputs/design.json').read_text());analysis=json.loads(Path('results/analysis.json').read_text());summary=json.loads(Path('results/summary.json').read_text());rows=[json.loads(x) for x in Path('results/first-run.jsonl').read_text().splitlines()];files={}
 for p in range(16):
  rs=[r for r in rows if r['probe']==p and r['split']=='evaluation'];assert len(rs)==64
  path=Path(f'website/traces/probe-{p:02}.json');path.parent.mkdir(exist_ok=True,parents=True);body=(json.dumps(rs,separators=(',',':'),ensure_ascii=True)+'\n').encode();path.write_bytes(body);files[str(p)]={'file':str(path.relative_to('website')),'sha256':hashlib.sha256(body).hexdigest()}
 public={'model':d['model'],'revision':d['revision'],'ids':d['evaluation_ids'],'probes':d['probes'],'analysis':analysis,'summary':summary,'traces':files}
 Path('website/index.json').write_text(json.dumps(public,separators=(',',':'),ensure_ascii=True)+'\n')
if __name__=='__main__':main()
