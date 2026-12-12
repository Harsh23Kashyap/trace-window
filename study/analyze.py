"""Bucket-based finite-candidate analysis; selection never sees evaluation IDs."""
from pathlib import Path
from collections import defaultdict
import json

def load():
 d=json.loads(Path('inputs/design.json').read_text());rows=[json.loads(line) for line in Path('results/first-run.jsonl').read_text().splitlines()];assert len(rows)==2048;assert Path('results/first-run.jsonl.complete.json').exists();return d,{(r['probe'],r['hidden_id']):r for r in rows}
def groups(ids,panel,horizon,records):
 buckets=defaultdict(list)
 for s in ids:buckets[tuple(tuple(records[p,s]['tokens'][:horizon]) for p in panel)].append(s)
 return sorted(buckets.values(),key=lambda g:(-len(g),g))
def metrics(ids,panel,horizon,records):
 bucket=groups(ids,panel,horizon,records);pairs=sum(len(g)*(len(g)-1)//2 for g in bucket)
 return {'max_bucket':max(map(len,bucket)),'collision_pairs':pairs,'pair_rate':pairs/(len(ids)*(len(ids)-1)//2),'singletons':sum(len(g)==1 for g in bucket),'groups':bucket}
def main():
 d,r=load();train=d['selection_ids'];test=d['evaluation_ids'];panel=[];selection=[]
 for j in range(4):
  choices=[]
  for p in range(16):
   if p not in panel:
    m=metrics(train,panel+[p],8,r);choices.append((m['max_bucket'],m['collision_pairs'],p))
  winner=min(choices);panel.append(winner[2]);selection.append({'panel':panel.copy(),'max_bucket':winner[0],'collision_pairs':winner[1]})
 single=min((metrics(train,[p],32,r)['max_bucket'],metrics(train,[p],32,r)['collision_pairs'],p) for p in range(16))[2]
 arms=[]
 for j in range(1,5):
  for name,ps,h in [('selected_panel',panel[:j],8),('selected_single',[single],8*j),('fixed_panel',list(range(j)),8),('same_probe_reused',[panel[0]]*j,8)]:
   arms.append({'method':name,'budget':8*j,'probes':ps,'horizon_each':h,'evaluation':metrics(test,ps,h,r),'selection':metrics(train,ps,h,r)})
 random=[{'seed':i,'probes':ps,'evaluation':metrics(test,ps,8,r)} for i,ps in enumerate(d['random_panels'])]
 wide={'method':'all_probes_descriptive','budget':128,'probes':list(range(16)),'horizon_each':8,'evaluation':metrics(test,list(range(16)),8,r)}
 distinct=[]
 for p in range(16):
  for h in (8,16,24,32):
   gs=groups(test,[p],h,r);pairs=0;different=0
   for g in gs:
    for a in range(len(g)):
     for b in range(a+1,len(g)):
      pairs+=1;different+=r[p,g[a]]['activation_hashes'][:h]!=r[p,g[b]]['activation_hashes'][:h]
   distinct.append({'probe':p,'horizon':h,'colliding_token_pairs':pairs,'different_numeric_activation_pairs':different})
 result={'selected_panel':panel,'selected_single':single,'selection_steps':selection,'arms':arms,'fixed_random_panels':random,'larger_budget':wide,'numeric_activation_comparisons':distinct,'scope':'finite held-out hidden-token census, not unrestricted observability or equal FLOPs'}
 Path('results/analysis.json').write_text(json.dumps(result,indent=2)+'\n')
 final={a['method']:a['evaluation'] for a in arms if a['budget']==32};summary={'evaluation_candidates':64,'pair_denominator':2016,'selected_panel':panel,'selected_single':single,'primary_pair_rate_difference':final['selected_panel']['pair_rate']-final['selected_single']['pair_rate'],'at32':{k:{a:b for a,b in v.items() if a!='groups'} for k,v in final.items()}}
 Path('results/summary.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps(summary))
if __name__=='__main__':main()
