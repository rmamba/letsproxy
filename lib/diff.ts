// Dependency-free unified diff for config previews.
// Produces standard @@ hunks with a few lines of context. For very large
// inputs it falls back to a summary rather than building a big LCS table.

export type DiffOp = { tag: " " | "+" | "-"; text: string };

const MAX_LINES = 4000;

function lcsOps(a: string[], b: string[]): DiffOp[] {
  const n = a.length;
  const m = b.length;
  // dp[i][j] = LCS length of a[i:], b[j:]
  const dp: Int32Array[] = Array.from(
    { length: n + 1 },
    () => new Int32Array(m + 1),
  );
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] =
        a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ tag: " ", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ tag: "-", text: a[i] });
      i++;
    } else {
      ops.push({ tag: "+", text: b[j] });
      j++;
    }
  }
  while (i < n) ops.push({ tag: "-", text: a[i++] });
  while (j < m) ops.push({ tag: "+", text: b[j++] });
  return ops;
}

// Group ops into unified-diff hunks with `context` unchanged lines around
// each run of changes. Returns the rendered diff text ("" when identical).
export function unifiedDiff(
  aText: string,
  bText: string,
  context = 3,
): { text: string; changed: boolean } {
  const a = aText === "" ? [] : aText.split("\n");
  const b = bText === "" ? [] : bText.split("\n");

  if (a.length > MAX_LINES || b.length > MAX_LINES) {
    return {
      text: `# Configs are large (${a.length} vs ${b.length} lines); diff skipped.`,
      changed: aText !== bText,
    };
  }

  const ops = lcsOps(a, b);
  if (ops.every((o) => o.tag === " ")) {
    return { text: "", changed: false };
  }

  // Mark which ops to keep (changes + context window around them).
  const keep = new Array(ops.length).fill(false);
  for (let k = 0; k < ops.length; k++) {
    if (ops[k].tag !== " ") {
      for (
        let w = Math.max(0, k - context);
        w <= Math.min(ops.length - 1, k + context);
        w++
      ) {
        keep[w] = true;
      }
    }
  }

  // Emit hunks, tracking original/new line numbers.
  const lines: string[] = [];
  let aLine = 1;
  let bLine = 1;
  let k = 0;
  while (k < ops.length) {
    if (!keep[k]) {
      if (ops[k].tag !== "+") aLine++;
      if (ops[k].tag !== "-") bLine++;
      k++;
      continue;
    }
    // start a hunk
    const aStart = aLine;
    const bStart = bLine;
    const body: string[] = [];
    let aCount = 0;
    let bCount = 0;
    while (k < ops.length && keep[k]) {
      const op = ops[k];
      body.push(`${op.tag}${op.text}`);
      if (op.tag !== "+") {
        aCount++;
        aLine++;
      }
      if (op.tag !== "-") {
        bCount++;
        bLine++;
      }
      k++;
    }
    lines.push(
      `@@ -${aStart},${aCount} +${bStart},${bCount} @@`,
      ...body,
    );
  }

  return { text: lines.join("\n"), changed: true };
}
