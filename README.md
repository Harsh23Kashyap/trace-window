# Trace Window

[Open the application](https://harsh23kashyap.github.io/trace-window/).

A finite hidden-token observability audit based on Liu, Soatto, Marchi, Chaudhari and Tabuada's [*Observability of Latent States in Generative AI Models*](https://proceedings.mlr.press/v288/liu25b.html), PMLR288,2025. It compares a selected short probe panel against a selected longer single probe on disjoint controlled candidates.

The panel loses the primary comparison:132 versus14held-out colliding pairs at32emitted tokens. This negative result is prominent in the application. The protocol and limits are in `PROTOCOL.md`; complete paper coverage in `READING.md`; results in `FINDINGS.md`; original and fresh traces in `results/`.

The experiment uses MIT-licensed [openai-community/gpt2](https://huggingface.co/openai-community/gpt2), pinned607a30d783dfa663caf39e06633721c8d4cfcd7e, without weight changes. Neither model weights nor the paper PDF are redistributed. Model output is saved as observed data, not advice. There are no private prompts, paid endpoints or outbound messages.

Validation (Python3.11+ and Node20+):

```sh
python3 study/check_seals.py
python3 study/check.py
node study/check_site.mjs
python3 -m http.server 8000 --directory website
```

To collect a separate reproduction, install the versions recorded in `results/first-run.jsonl.environment.json`, acquire the pinned model using `study/acquire_model.py`, then run `python study/run.py --output results/another-run.jsonl`. Existing files are never overwritten. The original two complete runs are retained. This uses local PyTorch; do not confuse CI checks of recorded evidence with a fresh inference run.

`study/analyze.py` computes registered choices and comparisons from the completed first run. `study/build_site.py` creates exact held-out public projections; browser-side SHA256 checks bind lazy trace downloads to their index. `website/` is the explicit Pages allowlist, with runtime hashes in `WEBSITE_RELEASE.json`. Private sources and local QA are excluded.
