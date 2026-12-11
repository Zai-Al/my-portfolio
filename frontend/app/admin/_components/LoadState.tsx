// Copyright (c) 2026 Zainab Alawi. All rights reserved.

/** A tab's error line, or "loading…" until its data is in. */
export default function LoadState({ error, loading }: { error: string; loading: boolean }) {
  if (error)
    return (
      <p role="alert" className="font-mono text-sm text-red-400">
        {error}
      </p>
    );
  return loading ? <p className="font-mono text-sm text-gray-500">loading…</p> : null;
}
