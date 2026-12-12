import { describe, expect, it } from 'vitest';
import { defaultInputs } from '../src/engine/defaults';
import { decodeShare, encodeShare, mergeDefaults } from '../src/ui/state';

describe('case sharing', () => {
  it('share link round trip keeps all inputs', () => {
    const x = defaultInputs();
    x.units[3].fte = 12;
    x.meta.caseName = 'Test case';
    const back = decodeShare(encodeShare(x));
    expect(back).toEqual(x);
  });

  it('imported cases from older versions get missing fields from the defaults', () => {
    const old = JSON.parse(JSON.stringify(defaultInputs())) as Record<string, unknown>;
    delete old.method;
    delete old.qualitative;
    const merged = mergeDefaults(defaultInputs(), old);
    expect(merged.method.hypercare.months).toBe(6);
    expect(merged.qualitative.criteria.length).toBeGreaterThan(0);
  });
});
