import { describe, expect, it } from 'vitest';
import { detectLanguage, isLanguage } from './language';
import { en } from './locales/en';
import { ja } from './locales/ja';

function keyPaths(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keyPaths(child, prefix ? `${prefix}.${key}` : key),
  );
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1] ?? '').sort();
}

function lookup(messages: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => {
    if (typeof node !== 'object' || node === null) return undefined;
    return (node as Record<string, unknown>)[key];
  }, messages);
}

describe('locales', () => {
  it('ja has exactly the same keys as en', () => {
    expect(keyPaths(ja).sort()).toEqual(keyPaths(en).sort());
  });

  it('every message is a non-empty string', () => {
    for (const messages of [en, ja]) {
      for (const path of keyPaths(messages)) {
        const value = lookup(messages, path);
        expect(typeof value, path).toBe('string');
        expect((value as string).trim(), path).not.toBe('');
      }
    }
  });

  it('interpolation placeholders match between en and ja', () => {
    for (const path of keyPaths(en)) {
      expect(placeholders(lookup(ja, path) as string), path).toEqual(
        placeholders(lookup(en, path) as string),
      );
    }
  });
});

describe('detectLanguage', () => {
  it('prefers a valid stored language', () => {
    expect(detectLanguage('ja', 'en-US')).toBe('ja');
    expect(detectLanguage('en', 'ja-JP')).toBe('en');
  });

  it('ignores an invalid stored value and falls back to the browser language', () => {
    expect(detectLanguage('fr', 'ja-JP')).toBe('ja');
    expect(detectLanguage(null, 'JA')).toBe('ja');
    expect(detectLanguage(null, 'de-DE')).toBe('en');
    expect(detectLanguage(null, undefined)).toBe('en');
  });

  it('isLanguage only accepts supported codes', () => {
    expect(isLanguage('en')).toBe(true);
    expect(isLanguage('ja')).toBe(true);
    expect(isLanguage('EN')).toBe(false);
    expect(isLanguage(1)).toBe(false);
  });
});
