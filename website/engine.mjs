export function partition(records, ids, probes, horizon) {
  const groups = new Map();
  for (const s of ids) {
    const signature = JSON.stringify(
      probes.map((p) => records[`${p}:${s}`].tokens.slice(0, horizon)),
    );
    if (!groups.has(signature)) groups.set(signature, []);
    groups.get(signature).push(s);
  }
  return [...groups.values()].sort(
    (a, b) => b.length - a.length || a[0] - b[0],
  );
}
export function metrics(groups) {
  return {
    max_bucket: Math.max(...groups.map((g) => g.length)),
    collision_pairs: groups.reduce(
      (s, g) => s + (g.length * (g.length - 1)) / 2,
      0,
    ),
    singletons: groups.filter((g) => g.length === 1).length,
  };
}
