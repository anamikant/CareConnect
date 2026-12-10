import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Static SQL check (plan §8.2, T6.1). Besides the ESLint rule against template-literal SQL, every
 * raw SQL call in `src/` must take a string literal or an UPPER_CASE module constant as its SQL,
 * so a value can only reach MySQL through `?` bindings.
 */
const SRC = fileURLToPath(new URL('../../src', import.meta.url));
const RAW_CALL =
  /\b(raw|whereRaw|orWhereRaw|joinRaw|orderByRaw|havingRaw|groupByRaw|selectRaw)\(\s*/g;
const SAFE_START = /^(['"][^'"]*['"]|`[^`$]*`|[A-Z][A-Z0-9_]*\b)/;

function sources(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return path.endsWith('.js') ? [path] : [];
  });
}

describe('SQL safety', () => {
  it('builds no raw SQL from variables or interpolation', () => {
    const offenders = [];
    for (const file of sources(SRC)) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(RAW_CALL)) {
        const rest = text.slice(match.index + match[0].length);
        if (!SAFE_START.test(rest)) {
          const line = text.slice(0, match.index).split('\n').length;
          offenders.push(`${file.slice(SRC.length + 1)}:${line} ${rest.slice(0, 40)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
