import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain ES module shared with the command line
import { LANGUAGES, pathFor, stringsFor } from '../../scripts/ios-infoplist-strings.mjs';

describe('iOS quick-action titles', () => {
  it('are translated for every language, from the catalogues (run scripts/ios-infoplist-strings.mjs)', () => {
    for (const lang of LANGUAGES as string[]) {
      const path = pathFor(lang) as string;
      expect(existsSync(path), path).toBe(true);
      expect(readFileSync(path, 'utf8'), lang).toBe(stringsFor(lang));
    }
  });
});
