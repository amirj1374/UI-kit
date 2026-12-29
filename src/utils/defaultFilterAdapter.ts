export function defaultFilterAdapter(raw: Record<string, unknown>) {
  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(raw)) {
    if (value === '' || value === null || value === undefined) continue;

    out[key] = value;
  }

  return out;
}
