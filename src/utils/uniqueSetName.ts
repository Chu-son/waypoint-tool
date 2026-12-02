/** `base` made unique among `existingNames` by appending " (2)", " (3)", ... (layer visibility and suppression sets). */
export function uniqueSetName(base: string, existingNames: string[]): string {
  const taken = new Set(existingNames);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}
