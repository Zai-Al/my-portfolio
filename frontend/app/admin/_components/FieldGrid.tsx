// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { isWideField, parseField, type FieldConfig } from "../_lib/fields";
import FieldInput from "./FieldInput";

/**
 * A two-column form from a field list: each change is parsed (comma lists, lines, numbers…)
 * and handed up as a one-field patch. Used by the content forms, the profile form and the
 * nested editors (e.g. one layer of a project's "How it works").
 */
export default function FieldGrid<T>({
  fields,
  values,
  onChange,
  token,
}: {
  fields: FieldConfig<T>[];
  values: Partial<T>;
  onChange: (patch: Partial<T>) => void;
  /** The admin's sign-in, for custom editors that call the API. */
  token?: string;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map((f) => (
        <FieldInput
          key={f.key as string}
          field={f}
          value={values[f.key]}
          wide={isWideField(f.type)}
          folder={f.folder?.(values)}
          token={token}
          onChange={(raw) => onChange({ [f.key]: parseField(f.type, raw) } as Partial<T>)}
        />
      ))}
    </div>
  );
}
