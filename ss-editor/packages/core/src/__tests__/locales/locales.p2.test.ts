// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  SUPPORTED_LOCALES,
  SUPPORTED_LOCALE_CODES,
  LOCALE_OPTIONS,
  LANGUAGE_STORAGE_KEY,
  getLocale,
  setLocale,
  translate,
  registerLocaleMessages,
  registerLocaleModules,
  i18n,
} from '../../locales';
import type { SupportedLocale } from '../../locales';

import zhCN from '../../locales/zh-CN.json';
import enUS from '../../locales/en-US.json';
import zhTW from '../../locales/zh-TW.json';
import jaJP from '../../locales/ja-JP.json';
import koKR from '../../locales/ko-KR.json';
import thTH from '../../locales/th-TH.json';
import deDE from '../../locales/de-DE.json';
import frFR from '../../locales/fr-FR.json';
import ruRU from '../../locales/ru-RU.json';
import ptBR from '../../locales/pt-BR.json';
import idID from '../../locales/id-ID.json';
import viVN from '../../locales/vi-VN.json';
import esMX from '../../locales/es-MX.json';
import trTR from '../../locales/tr-TR.json';
import msMY from '../../locales/ms-MY.json';

const LOCALE_PACKS: Record<SupportedLocale, Record<string, any>> = {
  'zh-CN': zhCN,
  'en-US': enUS,
  'zh-TW': zhTW,
  'ja-JP': jaJP,
  'ko-KR': koKR,
  'th-TH': thTH,
  'de-DE': deDE,
  'fr-FR': frFR,
  'ru-RU': ruRU,
  'pt-BR': ptBR,
  'id-ID': idID,
  'vi-VN': viVN,
  'es-MX': esMX,
  'tr-TR': trTR,
  'ms-MY': msMY,
};

function flattenKeys(value: unknown, prefix = '', out: string[] = []): string[] {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      flattenKeys(nested, prefix ? `${prefix}.${key}` : key, out);
    }
  } else {
    out.push(prefix);
  }
  return out;
}

describe('core locale registry P2', () => {
  beforeEach(() => {
    setLocale('zh-CN');
  });

  afterEach(() => {
    setLocale('zh-CN');
  });

  describe('registry metadata', () => {
    it('should register exactly 15 supported locales', () => {
      expect(Object.keys(SUPPORTED_LOCALES)).toHaveLength(15);
      expect(SUPPORTED_LOCALE_CODES).toHaveLength(15);
    });

    it('should expose UI options for every supported locale', () => {
      const optionCodes = LOCALE_OPTIONS.map((option) => option.code);
      expect(optionCodes).toEqual([...SUPPORTED_LOCALE_CODES]);

      for (const option of LOCALE_OPTIONS) {
        expect(option.label.trim().length).toBeGreaterThan(0);
        expect(option.flag.trim().length).toBeGreaterThan(0);
      }
    });

    it('should provide at least one alias for every locale', () => {
      for (const [code, definition] of Object.entries(SUPPORTED_LOCALES)) {
        expect(definition.aliases.length, `aliases for ${code}`).toBeGreaterThan(0);
      }
    });

    it('should share the shared language storage key', () => {
      expect(LANGUAGE_STORAGE_KEY).toBe('scada-language');
    });

    it('should bind every locale definition to its matching JSON pack', () => {
      for (const code of SUPPORTED_LOCALE_CODES) {
        expect(SUPPORTED_LOCALES[code].messages).toBe(LOCALE_PACKS[code]);
      }
    });
  });

  describe('locale pack integrity', () => {
    const baseKeys = flattenKeys(zhCN);

    it('should contain a non-trivial number of translation keys', () => {
      expect(baseKeys.length).toBeGreaterThan(1000);
    });

    (Object.keys(LOCALE_PACKS) as SupportedLocale[]).forEach((code) => {
      it(`should keep key parity and non-empty values for ${code}`, () => {
        const keys = flattenKeys(LOCALE_PACKS[code]);
        expect(keys.length).toBe(baseKeys.length);
        expect(new Set(keys).size).toBe(keys.length);
        expect([...keys].sort()).toEqual([...baseKeys].sort());

        const flat = flattenValues(LOCALE_PACKS[code]);
        const emptyKeys = Object.entries(flat)
          .filter(([, value]) => typeof value !== 'string' || value.trim().length === 0)
          .map(([key]) => key);
        expect(emptyKeys).toEqual([]);
      });
    });

    it('should actually translate the same key differently across languages', () => {
      expect(zhCN.format).toBe('格式刷');
      expect(enUS.format).toBe('Format Painter');
      expect(jaJP.format).toBe('書式コピー');
    });
  });

  describe('getLocale / setLocale / translate', () => {
    it('should return the current locale and switch between primary codes', () => {
      expect(getLocale()).toBe('zh-CN');
      setLocale('en-US');
      expect(getLocale()).toBe('en-US');
      setLocale('ja-JP');
      expect(getLocale()).toBe('ja-JP');
    });

    it('should translate through the global facade for the active locale', () => {
      setLocale('zh-CN');
      expect(translate('format')).toBe(zhCN.format);
      setLocale('en-US');
      expect(translate('format')).toBe(enUS.format);
    });

    it('should resolve short aliases to the primary locale messages', () => {
      setLocale('en' as SupportedLocale);
      expect(translate('format')).toBe(enUS.format);
      setLocale('ja' as SupportedLocale);
      expect(translate('format')).toBe(jaJP.format);
    });

    it('should resolve a real translation key in every supported locale', () => {
      (SUPPORTED_LOCALE_CODES as readonly SupportedLocale[]).forEach((code) => {
        setLocale(code);
        const text = translate('format');
        expect(typeof text, `translation for ${code}`).toBe('string');
        expect(text.length, `translation for ${code}`).toBeGreaterThan(0);
        expect(text, `translation for ${code}`).not.toBe('format');
      });
    });

    it('should return the key itself for unknown translation keys', () => {
      const result = translate('__missing__.section.key');
      expect(result === '__missing__.section.key' || result.includes('__missing__')).toBe(true);
    });
  });

  describe('registerLocaleMessages', () => {
    it('should merge messages into the primary locale and its aliases', () => {
      registerLocaleMessages('zh-CN', { __p2: { hello: 'p2-zh-hello' } });

      setLocale('zh-CN');
      expect(translate('__p2.hello')).toBe('p2-zh-hello');

      setLocale('zh' as SupportedLocale);
      expect(translate('__p2.hello')).toBe('p2-zh-hello');
    });

    it('should merge messages into non-Chinese primary locales and aliases', () => {
      registerLocaleMessages('de-DE', { __p2: { hello: 'p2-de-hello' } });

      setLocale('de-DE');
      expect(translate('__p2.hello')).toBe('p2-de-hello');

      setLocale('de' as SupportedLocale);
      expect(translate('__p2.hello')).toBe('p2-de-hello');
    });

    it('should register messages for locales without alias definitions', () => {
      expect(() =>
        registerLocaleMessages('xx-YY', { __p2: { hello: 'p2-xx-hello' } }),
      ).not.toThrow();

      setLocale('xx-YY' as SupportedLocale);
      expect(translate('__p2.hello')).toBe('p2-xx-hello');
    });

    it('should deep-merge nested message trees without dropping existing keys', () => {
      registerLocaleMessages('en-US', { __p2: { nested: { label: 'nested-label' } } });

      setLocale('en-US');
      expect(translate('__p2.nested.label')).toBe('nested-label');
      expect(translate('format')).toBe(enUS.format);
    });
  });

  describe('registerLocaleModules', () => {
    it('should register module values wrapped with a default export', () => {
      registerLocaleModules({
        './locales/zz-ZZ.json': { default: { __p2: { hello: 'module-default-hello' } } },
      });

      setLocale('zz-ZZ' as SupportedLocale);
      expect(translate('__p2.hello')).toBe('module-default-hello');
    });

    it('should register plain module objects without a default export', () => {
      registerLocaleModules({
        './locales/yy-YY.json': { __p2: { hello: 'module-plain-hello' } },
      });

      setLocale('yy-YY' as SupportedLocale);
      expect(translate('__p2.hello')).toBe('module-plain-hello');
    });

    it('should skip entries whose filename has no locale name', () => {
      expect(() =>
        registerLocaleModules({ './locales/.json': { __p2: { hello: 'ignored' } } }),
      ).not.toThrow();
    });

    it('should derive locale codes from nested module paths', () => {
      registerLocaleModules({
        'deep/nested/path/xyz-XYZ.json': { default: { __p2: { hello: 'module-nested-hello' } } },
      });

      setLocale('xyz-XYZ' as SupportedLocale);
      expect(translate('__p2.hello')).toBe('module-nested-hello');
    });
  });
});

function flattenValues(value: unknown, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      flattenValues(nested, prefix ? `${prefix}.${key}` : key, out);
    }
  } else {
    out[prefix] = value;
  }
  return out;
}

describe('core i18n facade', () => {
  it('should expose the active locale through the facade', () => {
    setLocale('pt-BR');
    expect(i18n.global.locale.value).toBe('pt-BR');
    setLocale('zh-CN');
  });
});
