from huggingface_hub import snapshot_download
path=snapshot_download('openai-community/gpt2',revision='607a30d783dfa663caf39e06633721c8d4cfcd7e',allow_patterns=['config.json','model.safetensors','tokenizer.json','tokenizer_config.json','vocab.json','merges.txt','README.md'])
print(path)
