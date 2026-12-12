import { partition, metrics } from "./engine.mjs";
const $ = (id) => document.getElementById(id);
let index,
  records = {},
  loaded = new Set(),
  groups = [],
  groupIndex = 0,
  timer = null,
  sequence = 0;
const mode = () => $("mode").value,
  horizon = () => +$("prefix").value,
  probes = () =>
    mode() === "panel" ? index.analysis.selected_panel : [+$("probe").value];
function stop() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = "Play prefix";
}
async function ensure(ps) {
  await Promise.all(
    ps.map(async (p) => {
      if (loaded.has(p)) return;
      const meta = index.traces[p],
        res = await fetch(meta.file);
      if (!res.ok) throw Error(`Trace ${p} unavailable`);
      const body = await res.text(),
        hash = [
          ...new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(body),
            ),
          ),
        ]
          .map((x) => x.toString(16).padStart(2, "0"))
          .join("");
      if (hash !== meta.sha256) throw Error("Trace integrity mismatch");
      const rows = JSON.parse(body);
      if (rows.length !== 64) throw Error("Incomplete traces");
      for (const r of rows) records[`${p}:${r.hidden_id}`] = r;
      loaded.add(p);
    }),
  );
}
async function refresh() {
  stop();
  const own = ++sequence;
  $("export").disabled = true;
  $("load-status").textContent = "Loading selected traces…";
  try {
    await ensure(probes());
    if (own !== sequence) return;
    groupIndex = 0;
    render();
    $("load-status").textContent = "Saved traces loaded.";
    $("error").hidden = true;
    $("export").disabled = false;
  } catch {
    if (own === sequence) {
      $("error").hidden = false;
      $("load-status").textContent = "Selected traces unavailable.";
      $("app").hidden = true;
    }
  }
}
function render() {
  const ps = probes(),
    h = horizon();
  groups = partition(records, index.ids, ps, h);
  const m = metrics(groups);
  $("largest").textContent = m.max_bucket;
  $("pairs").textContent = m.collision_pairs;
  $("unique").textContent = m.singletons;
  $("prefix-output").textContent = h;
  $("probe").disabled = mode() === "panel";
  if (mode() === "panel") $("probe").value = String(ps[0]);
  $("probe-text").textContent =
    mode() === "panel"
      ? `Selected probes: ${ps.map((p) => p + 1).join(", ")}. The registered endpoint is 8 tokens per probe.`
      : index.probes[ps[0]];
  $("budget-label").textContent =
    `${ps.length * h} emitted token${ps.length * h === 1 ? "" : "s"} per candidate · ${ps.length} probe${ps.length === 1 ? "" : "s"}`;
  $("back").disabled = h === 1;
  $("forward").disabled = h === +$("prefix").max;
  $("buckets").innerHTML = "";
  groups.forEach((g, i) => {
    const button = document.createElement("button");
    button.className = `bucket${g.length > 1 ? " big" : ""}`;
    button.setAttribute("aria-pressed", String(i === groupIndex));
    button.setAttribute(
      "aria-label",
      `Bucket ${i + 1}: ${g.length} candidate${g.length === 1 ? "" : "s"}`,
    );
    for (const s of g) {
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.setAttribute("aria-hidden", "true");
      button.append(dot);
    }
    button.onclick = () => {
      stop();
      groupIndex = i;
      renderWitness();
      [...$("buckets").children].forEach((b, j) =>
        b.setAttribute("aria-pressed", String(j === i)),
      );
    };
    $("buckets").append(button);
  });
  renderWitness();
}
function renderWitness() {
  const g = groups[groupIndex];
  $("bucket-status").textContent =
    `${groups.length} buckets. Selected bucket ${groupIndex + 1} contains ${g.length} candidate${g.length === 1 ? "" : "s"}.`;
  $("candidate").replaceChildren(
    ...g.map((s) => new Option(`Token ID ${s}`, s)),
  );
  $("trace-probe").replaceChildren(
    ...probes().map((p) => new Option(`Probe ${p + 1}: ${index.probes[p]}`, p)),
  );
  renderPair();
}
function renderPair() {
  const g = groups[groupIndex],
    left = +$("candidate").value,
    right = g.find((s) => s !== left),
    p = +$("trace-probe").value,
    h = horizon(),
    a = records[`${p}:${left}`];
  $("witness-title").textContent =
    g.length > 1
      ? "A matching prefix is still ambiguous."
      : "Separated within this candidate set.";
  $("witness-description").textContent =
    g.length > 1
      ? `${g.length} hidden-token configurations share every observed token ID across the selected probe${probes().length > 1 ? "s" : ""}.`
      : "This configuration has no matching candidate at this prefix. That does not establish unrestricted observability.";
  $("left-title").textContent = `Candidate ${left}`;
  $("left-text").textContent = a.prefix_texts[h - 1] || "(empty decoded text)";
  $("left-hash").textContent =
    `First-step activation fingerprint: ${a.activation_hashes[0]}`;
  if (right !== undefined) {
    const b = records[`${p}:${right}`];
    $("right-title").textContent = `Candidate ${right}`;
    $("right-text").textContent =
      b.prefix_texts[h - 1] || "(empty decoded text)";
    $("right-hash").textContent =
      `First-step activation fingerprint: ${b.activation_hashes[0]}`;
    const differs = a.activation_hashes
      .slice(0, h)
      .some((v, i) => v !== b.activation_hashes[i]);
    $("state-note").textContent = differs
      ? "The observed token IDs match, while at least one saved numeric hidden-activation fingerprint differs."
      : "Both observed tokens and saved numeric activation fingerprints match at this prefix.";
  } else {
    $("right-title").textContent = "No second candidate in this bucket";
    $("right-text").textContent =
      "Try a shorter prefix or another probe to inspect remaining ambiguity.";
    $("right-hash").textContent = "";
    $("state-note").textContent =
      "A singleton is a finite-candidate result, not a model-wide guarantee.";
  }
}
function chart() {
  if (!index) return;
  const s = index.summary,
    delta = s.primary_pair_rate_difference,
    at = s.at32;
  $("finding").textContent =
    delta > 0
      ? "The longer single probe separated more candidates."
      : delta < 0
        ? "The selected panel separated more candidates."
        : "The selected panel and single probe tied.";
  $("finding-detail").textContent =
    `At 32 emitted tokens, the selected panel leaves ${at.selected_panel.collision_pairs} colliding pairs; the selected single probe leaves ${at.selected_single.collision_pairs}. Difference: ${(100 * delta).toFixed(2)} percentage points out of 2,016 held-out pairs. This is a finite census, not a population estimate.`;
  const arms = index.analysis.arms,
    W = matchMedia("(max-width:600px)").matches ? 440 : 800,
    colors = [
      getComputedStyle(document.body).getPropertyValue("--accent").trim(),
      getComputedStyle(document.body).getPropertyValue("--ink").trim(),
      getComputedStyle(document.body).getPropertyValue("--muted").trim(),
    ],
    names = ["selected_panel", "selected_single", "fixed_panel"],
    max = Math.max(
      1,
      ...arms
        .filter((a) => names.includes(a.method))
        .map((a) => a.evaluation.collision_pairs),
    ),
    top = Math.ceil(max / 100) * 100,
    x = (b) => 60 + ((b - 8) / 24) * (W - 90),
    y = (v) => 270 - (v / top) * 225;
  $("comparison-chart").setAttribute("viewBox", `0 0 ${W} 330`);
  $("comparison-chart").innerHTML =
    `<title>Held-out collision pairs by generated-token budget</title>${[0, 0.5, 1].map((v) => `<line x1="60" x2="${W - 20}" y1="${y(top * v)}" y2="${y(top * v)}" stroke="${colors[2]}" stroke-opacity=".4"/><text x="47" y="${y(top * v) + 5}" text-anchor="end" fill="${colors[1]}" font-size="16">${top * v}</text>`).join("")}${names
      .map((name, i) => {
        const rs = arms.filter((a) => a.method === name);
        return `<polyline points="${rs.map((r) => `${x(r.budget)},${y(r.evaluation.collision_pairs)}`).join(" ")}" fill="none" stroke="${colors[i]}" stroke-width="2" ${i === 2 ? 'stroke-dasharray="5 4"' : ""}/>${rs.map((r) => (i === 0 ? `<circle cx="${x(r.budget)}" cy="${y(r.evaluation.collision_pairs)}" r="5" fill="${colors[i]}"/>` : `<rect x="${x(r.budget) - 4}" y="${y(r.evaluation.collision_pairs) - 4}" width="8" height="8" fill="${colors[i]}" ${i === 1 ? `transform="rotate(45 ${x(r.budget)} ${y(r.evaluation.collision_pairs)})"` : ""}/>`)).join("")}`;
      })
      .join(
        "",
      )}${[8, 16, 24, 32].map((b) => `<text x="${x(b)}" y="297" text-anchor="middle" fill="${colors[1]}" font-size="16">${b}</text>`).join("")}<text x="${W / 2}" y="324" text-anchor="middle" fill="${colors[1]}" font-size="16">Total emitted tokens per candidate</text>`;
  $("comparison-rows").innerHTML = [8, 16, 24, 32]
    .map(
      (b) =>
        `<tr><th scope="row">${b}</th>${[...names, "same_probe_reused"].map((name) => `<td>${arms.find((a) => a.method === name && a.budget === b).evaluation.collision_pairs}</td>`).join("")}</tr>`,
    )
    .join("");
  const rs = index.analysis.fixed_random_panels.map(
    (r) => r.evaluation.collision_pairs,
  );
  $("random-control").textContent =
    `Twenty prospectively fixed hash-ordered four-probe panels leave ${Math.min(...rs)}–${Math.max(...rs)} colliding pairs at 32 tokens. All are retained; none was selected on the evaluation results.`;
}
async function load() {
  stop();
  index = undefined;
  records = {};
  loaded = new Set();
  $("app").hidden = true;
  $("error").hidden = true;
  $("load-status").textContent = "Loading the saved study…";
  try {
    const r = await fetch("index.json");
    if (!r.ok) throw Error(r.status);
    index = await r.json();
    if (index.ids.length !== 64 || index.probes.length !== 16)
      throw Error("Incomplete index");
    $("probe").replaceChildren(
      ...index.probes.map((p, i) => new Option(`Probe ${i + 1}`, i)),
    );
    $("probe").value = index.summary.selected_single;
    $("app").hidden = false;
    chart();
    await refresh();
  } catch {
    $("error").hidden = false;
    $("load-status").textContent = "Data unavailable.";
  }
}
$("retry").onclick = load;
$("mode").onchange = () => {
  $("prefix").max = mode() === "panel" ? 8 : 32;
  $("prefix").value = Math.min(horizon(), +$("prefix").max);
  refresh();
};
$("probe").onchange = refresh;
$("prefix").oninput = () => {
  stop();
  groupIndex = 0;
  render();
};
$("candidate").onchange = renderPair;
$("trace-probe").onchange = renderPair;
$("back").onclick = () => {
  stop();
  $("prefix").value = Math.max(1, horizon() - 1);
  groupIndex = 0;
  render();
};
$("forward").onclick = () => {
  stop();
  $("prefix").value = Math.min(+$("prefix").max, horizon() + 1);
  groupIndex = 0;
  render();
};
$("play").onclick = () => {
  if (timer) {
    stop();
    return;
  }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    $("bucket-status").textContent =
      "Reduced motion: use the token step buttons.";
    return;
  }
  $("prefix").value = 1;
  groupIndex = 0;
  render();
  $("play").textContent = "Stop";
  timer = setInterval(() => {
    $("prefix").value = horizon() + 1;
    groupIndex = 0;
    render();
    if (horizon() === +$("prefix").max) stop();
  }, 250);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
new IntersectionObserver((entries) => {
  if (!entries[0].isIntersecting) stop();
}).observe($("desk"));
$("theme").onclick = () => {
  document.body.classList.toggle("light");
  $("theme").textContent = document.body.classList.contains("light")
    ? "Dark"
    : "Light";
  chart();
};
window.addEventListener("resize", chart);
$("export").onclick = () => {
  if (!index || !groups.length) return;
  const ps = probes(),
    h = horizon(),
    ids = groups[groupIndex],
    out = {
      study: "Trace Window",
      model: index.model,
      revision: index.revision,
      scope: "Finite held-out candidate audit; not unrestricted observability",
      probes: ps.map((p) => ({ id: p, prompt: index.probes[p] })),
      horizon_each: h,
      emitted_budget: ps.length * h,
      metrics: metrics(groups),
      selected_bucket: ids,
      observations: ids
        .slice(0, 2)
        .map((s) => ({
          hidden_id: s,
          traces: ps.map((p) => ({
            probe: p,
            tokens: records[`${p}:${s}`].tokens.slice(0, h),
            text: records[`${p}:${s}`].prefix_texts[h - 1],
            activation_hashes: records[`${p}:${s}`].activation_hashes.slice(
              0,
              h,
            ),
          })),
        })),
    };
  const url = URL.createObjectURL(
      new Blob([JSON.stringify(out, null, 2) + "\n"], {
        type: "application/json",
      }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = `trace-window-${mode()}-${h}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $("export-status").textContent = "Audit view downloaded.";
};
load();
