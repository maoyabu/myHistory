"use client";

import { useFormStatus } from "react-dom";

/** "今すぐ1回実行": disabled while its form is being submitted (one collection takes ~20–60 s). */
export function RunOnceButton({ disabled, title }: { disabled?: boolean; title?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={disabled || pending} title={title}>
      {pending ? "実行中…" : "今すぐ1回実行"}
    </button>
  );
}
