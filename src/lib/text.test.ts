import { describe, expect, it } from 'vitest';
import { cleanText, safeHttpsUrl, textDiff } from './text';

const apply = (s: string, d: ReturnType<typeof textDiff>) => (d ? s.slice(0, d.index) + d.insert + s.slice(d.index + d.remove) : s);

describe('textDiff', () => {
  it.each([
    ['', 'abc'], ['abc', ''], ['abc', 'abc'], ['début fin', 'début ALICE fin'], ['aaaa', 'aa'], ['océan', 'océans'], ['abcdef', 'abXYef'],
  ])('turns %j into %j with a minimal edit', (a, b) => {
    const d = textDiff(a, b);
    expect(apply(a, d)).toBe(b);
    if (d) expect(d.remove + d.insert.length).toBeLessThanOrEqual(Math.max(a.length, b.length));
  });
});

describe('cleanText', () => {
  it('strips control and bidi-override characters, trims and caps length', () => {
    expect(cleanText('  a\u0000b‮c\u0007  ', 10)).toBe('abc');
    expect(cleanText('ligne 1\nligne 2', 100)).toBe('ligne 1\nligne 2');
    expect(cleanText('x'.repeat(50), 5)).toBe('xxxxx');
  });
});

describe('safeHttpsUrl', () => {
  it('accepts https only', () => {
    expect(safeHttpsUrl('https://example.org/a b')).toBe('https://example.org/a%20b');
    expect(safeHttpsUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeHttpsUrl('http://example.org')).toBeUndefined();
    expect(safeHttpsUrl('pas une url')).toBeUndefined();
  });
});
