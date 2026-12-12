"""Independent pairwise reconstruction, including greedy panel replay."""
import json,hashlib,re,itertools
from pathlib import Path

def main():
 d=json.loads(Path('inputs/design.json').read_text());raw=Path('results/first-run.jsonl').read_bytes();rows=[json.loads(line) for line in raw.splitlines()];assert len(rows)==2048
 terminal=json.loads(Path('results/first-run.jsonl.complete.json').read_text());assert terminal['sha256']==hashlib.sha256(raw).hexdigest();assert terminal['tokens']==65536
 ids=sorted(range(50256),key=lambda i:hashlib.sha256(f'prompt-trace-hidden-v1:{i}'.encode()).digest())[:128];assert ids[:64]==d['selection_ids'] and ids[64:]==d['evaluation_ids']
 records={}
 for row in rows:
  key=row['probe'],row['hidden_id'];assert key not in records;records[key]=row
  assert len(row['tokens'])==len(row['activation_hashes'])==len(row['prefix_texts'])==32
  assert all(isinstance(t,int) and 0<=t<50257 for t in row['tokens'])
  assert all(re.fullmatch('[0-9a-f]{64}',h) for h in row['activation_hashes'])
  assert row['split']==('selection' if row['hidden_id'] in d['selection_ids'] else 'evaluation')
 assert set(records)==set(itertools.product(range(16),ids))
 def measure(candidates,ps,h):
  equal=lambda a,b:all(records[p,a]['tokens'][:h]==records[p,b]['tokens'][:h] for p in ps)
  pairs=sum(equal(a,b) for a,b in itertools.combinations(candidates,2));sizes={s:sum(equal(s,t) for t in candidates) for s in candidates}
  return {'max_bucket':max(sizes.values()),'collision_pairs':pairs,'pair_rate':pairs/2016,'singletons':sum(v==1 for v in sizes.values())}
 a=json.loads(Path('results/analysis.json').read_text());chosen=[]
 for step in range(4):
  options=[]
  for p in range(16):
   if p not in chosen:
    m=measure(d['selection_ids'],chosen+[p],8);options.append((m['max_bucket'],m['collision_pairs'],p))
  chosen.append(min(options)[2])
 assert chosen==a['selected_panel']
 options=[]
 for p in range(16):
  m=measure(d['selection_ids'],[p],32);options.append((m['max_bucket'],m['collision_pairs'],p))
 assert min(options)[2]==a['selected_single']
 for row in a['fixed_random_panels']:
  expected=sorted(range(16),key=lambda p:hashlib.sha256(f"prompt-trace-panel-v1:{row['seed']}:{p}".encode()).digest())[:4]
  assert expected==row['probes']==d['random_panels'][row['seed']]
 for row in a['numeric_activation_comparisons']:
  p,h=row['probe'],row['horizon'];pairs=different=0
  for x,y in itertools.combinations(d['evaluation_ids'],2):
   if records[p,x]['tokens'][:h]==records[p,y]['tokens'][:h]:
    pairs+=1;different+=records[p,x]['activation_hashes'][:h]!=records[p,y]['activation_hashes'][:h]
  assert pairs==row['colliding_token_pairs'] and different==row['different_numeric_activation_pairs']
 for row in a['arms']+[a['larger_budget']]:
  for split in ('selection','evaluation'):
   if split not in row:continue
   m=measure(d[split+'_ids'],row['probes'],row['horizon_each']);assert all(row[split][k]==v for k,v in m.items())
 for row in a['fixed_random_panels']:
  m=measure(d['evaluation_ids'],row['probes'],8);assert all(row['evaluation'][k]==v for k,v in m.items())
 Path('results/independent-check.json').write_text(json.dumps({'state':'pass','traces':2048,'tokens':65536,'methods_checked':len(a['arms'])+len(a['fixed_random_panels'])+1,'selection_replayed':True},indent=2)+'\n');print('Independent pairwise checks passed')
if __name__=='__main__':main()
