/** Deterministic SVG IDs from a caller prefix and a stable suffix. */
export function svgId(idPrefix: string | undefined, suffix: string): string {
  const prefix = (idPrefix ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  return prefix ? `${prefix}${suffix}` : suffix;
}

/**
 * Id prefix used when the caller passes none: an FNV-1a hash of the source
 * and options. SVGs inlined in one HTML page share one id namespace, so two
 * different diagrams must not both define `#arrowhead`; the hash keeps them
 * apart while the same input still renders byte-identically.
 */
export function defaultIdPrefix(source: string, options: object): string {
  const input = `${source}\u0000${JSON.stringify(options)}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `bm${(hash >>> 0).toString(36)}-`;
}
