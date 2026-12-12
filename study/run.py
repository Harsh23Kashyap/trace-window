"""Collect a fixed Type-1 adaptation; no outcome-dependent retries or tuning."""
import argparse,hashlib,json,platform,time
from pathlib import Path
import numpy as np
import torch,transformers
from transformers import AutoTokenizer,AutoModelForCausalLM

def main():
 p=argparse.ArgumentParser();p.add_argument('--output',default='results/first-run.jsonl');a=p.parse_args();out=Path(a.output);out.parent.mkdir(parents=True,exist_ok=True)
 if out.exists():raise FileExistsError(out)
 d=json.loads(Path('inputs/design.json').read_text());torch.manual_seed(0);torch.set_num_threads(8)
 device='mps' if torch.backends.mps.is_available() else 'cpu'
 tok=AutoTokenizer.from_pretrained(d['model'],revision=d['revision'],local_files_only=True)
 model=AutoModelForCausalLM.from_pretrained(d['model'],revision=d['revision'],local_files_only=True,dtype=torch.float32,attn_implementation='eager').to(device).eval()
 ids=d['selection_ids']+d['evaluation_ids'];contexts=[]
 for prompt in d['probes']:
  row=tok.encode(prompt,add_special_tokens=False)[-d['visible_context']:];contexts.append([tok.eos_token_id]*(d['visible_context']-len(row))+row)
 env={'model':d['model'],'revision':d['revision'],'device':device,'torch':torch.__version__,'transformers':transformers.__version__,'python':platform.python_version(),'dtype':'float32','attention':'eager','context_tokens':contexts,'eos_id':tok.eos_token_id,'candidate_labels':{str(s):tok.decode([s]) for s in ids},'threads':8,'batch':d['batch'],'decode':'argmax, fixed horizon, EOS retained'}
 Path(str(out)+'.environment.json').write_text(json.dumps(env,ensure_ascii=True,indent=2)+'\n');start=time.monotonic();done=0
 with out.open('x') as handle,torch.inference_mode():
  for pi,context in enumerate(contexts):
   for lo in range(0,len(ids),d['batch']):
    group=ids[lo:lo+d['batch']];hidden=torch.tensor(group,device=device).reshape(-1,1);window=torch.tensor([context]*len(group),device=device);outputs=[[] for _ in group];hashes=[[] for _ in group]
    for step in range(d['horizon']):
     inputs=torch.cat([hidden,window],dim=1);r=model(input_ids=inputs,attention_mask=torch.ones_like(inputs),use_cache=False,output_hidden_states=True,return_dict=True)
     emitted=r.logits[:,-1].argmax(-1);states=r.hidden_states[-1][:,-1].cpu().numpy().astype('<f4',copy=False)
     for j,v in enumerate(emitted.cpu().tolist()):outputs[j].append(v);hashes[j].append(hashlib.sha256(states[j].tobytes()).hexdigest())
     window=torch.cat([window[:,1:],emitted.reshape(-1,1)],dim=1)
    for j,s in enumerate(group):
     record={'probe':pi,'hidden_id':s,'split':'selection' if s in d['selection_ids'] else 'evaluation','tokens':outputs[j],'activation_hashes':hashes[j],'prefix_texts':[tok.decode(outputs[j][:k],clean_up_tokenization_spaces=False) for k in range(1,d['horizon']+1)]}
     handle.write(json.dumps(record,ensure_ascii=True,separators=(',',':'))+'\n')
    handle.flush();done+=len(group);print(json.dumps({'complete_traces':done,'expected':len(ids)*len(contexts),'seconds':round(time.monotonic()-start,2)}),flush=True)
 Path(str(out)+'.complete.json').write_text(json.dumps({'traces':done,'tokens':done*d['horizon'],'seconds':time.monotonic()-start,'sha256':hashlib.sha256(out.read_bytes()).hexdigest()},indent=2)+'\n')
if __name__=='__main__':main()
