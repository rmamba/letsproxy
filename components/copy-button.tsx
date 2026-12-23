"use client";

import { useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable (e.g. insecure context) — fail quietly.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center rounded-md border border-line px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.15em] text-mist transition-colors hover:border-amber hover:text-amber"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
