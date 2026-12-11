// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// A project's highlights as a dotted list. No hooks, so the details (client) and the Case
// study (server) share it.

export default function HighlightList({ items }: { items: string[] }) {
  return (
    <ul className="mt-2 space-y-1.5 text-sm text-gray-300">
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent/70" />
          <span dir="auto">{item}</span>
        </li>
      ))}
    </ul>
  );
}
