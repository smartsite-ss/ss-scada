// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect } from 'vitest';
import zhCN from '../locales/zh-CN.json';
import enUS from '../locales/en-US.json';

function getKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const key of Object.keys(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    const val = obj[key];
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      keys.push(...getKeys(val as Record<string, unknown>, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys;
}

function getAllValues(obj: Record<string, unknown>): string[] {
  const values: string[] = [];
  for (const val of Object.values(obj)) {
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      values.push(...getAllValues(val as Record<string, unknown>));
    } else if (typeof val === 'string') {
      values.push(val);
    }
  }
  return values;
}

function findDuplicates(arr: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const item of arr) {
    if (seen.has(item)) {
      dupes.add(item);
    } else {
      seen.add(item);
    }
  }
  return [...dupes];
}

function hasChineseChars(str: string): boolean {
  return /[\u4e00-\u9fff]/.test(str);
}

const THEME_NAMES = ['light', 'dark', 'techLightBlue', 'techDarkBlue', 'blue', 'highContrast'];
const NAV_KEYS = ['overview', 'projects', 'devices', 'alarms', 'scripts', 'reports', 'settings'];

describe('i18n Validation', () => {
  describe('locale files exist and parse', () => {
    it('zh-CN.json should be valid and have system key', () => {
      expect(zhCN).toBeDefined();
      expect(typeof zhCN).toBe('object');
      expect(zhCN.system).toBeDefined();
    });

    it('en-US.json should be valid and have system key', () => {
      expect(enUS).toBeDefined();
      expect(typeof enUS).toBe('object');
      expect(enUS.system).toBeDefined();
    });
  });

  describe('same key structure', () => {
    it('both locales should have the same top-level keys', () => {
      const zhKeys = Object.keys(zhCN).sort();
      const enKeys = Object.keys(enUS).sort();
      expect(zhKeys).toEqual(enKeys);
    });

    it('both locales should have the same nested key structure', () => {
      const zhKeys = getKeys(zhCN).sort();
      const enKeys = getKeys(enUS).sort();

      const zhSet = new Set(zhKeys);
      const enSet = new Set(enKeys);

      const missingInEN = zhKeys.filter(k => !enSet.has(k));
      const missingInZH = enKeys.filter(k => !zhSet.has(k));

      expect(missingInEN).toEqual([]);
      expect(missingInZH).toEqual([]);
    });
  });

  describe('no empty translations', () => {
    it('zh-CN.json should have no empty or null values', () => {
      const zhValues = getAllValues(zhCN);
      const emptyValues = zhValues.filter(v => v === '' || v === null || v === undefined);
      expect(emptyValues).toEqual([]);
    });

    it('en-US.json should have no empty or null values', () => {
      const enValues = getAllValues(enUS);
      const emptyValues = enValues.filter(v => v === '' || v === null || v === undefined);
      expect(emptyValues).toEqual([]);
    });
  });

  describe('no English in Chinese locale', () => {
    it('zh-CN.json values should contain Chinese characters or mixed content', () => {
      const zhValues = getAllValues(zhCN);
      const pureEnglishValues: string[] = [];

      for (const val of zhValues) {
        if (!hasChineseChars(val) && /^[a-zA-Z0-9\s\-→.,!?()]+$/.test(val)) {
          pureEnglishValues.push(val);
        }
      }

      const allowedEnglish = [
        'Smart Scada', 'Node', 'CPU', '0, 0\n50, 25\n100, 100',
        'Modbus TCP', 'Modbus RTU', 'OPC UA', 'MQTT', 'Siemens S7', 'TID', 'unitId',
        // Technical identifiers such as version numbers / file names / database names
        '1.0.0', 'projectinfo.json', 'system.db', 'event.db',
        // OPC UA security policy names
        'Basic128Rsa15', 'Basic256', 'Basic256Sha256',
        // Protocol / technology names
        'WebSocket', 'JSONPath', 'InfluxDB', 'PDF', 'Excel',
        // Language names (shown in the language switcher)
        'English',
        // Common abbreviations / units
        'IP', 'ID', 'MB', 'ENV', 'URL', 'User-Agent',
        // Technical terms in WS monitoring / system configuration
        'Socket ID', 'i18n Key', 'Token', 'Bucket', 'API Key',
        // Fixed system health status label
        'SYSTEM READY',
        // Technical acronyms / format names
        'MCP', 'HTML',
      ];
      const unallowed = pureEnglishValues.filter(v => !allowedEnglish.includes(v));
      expect(unallowed).toEqual([]);
    });
  });

  describe('brand name consistent', () => {
    it('system.brand should be "Smart Scada" in both locales', () => {
      expect(zhCN.system.brand).toBe('Smart Scada');
      expect(enUS.system.brand).toBe('Smart Scada');
    });
  });

  describe('specific key validation', () => {
    it('system.title should be 数据中台 in zh-CN and "Data Center" in en-US', () => {
      expect(zhCN.system.title).toBe('数据中台');
      expect(enUS.system.title).toBe('Data Center');
    });

    it('system.login.username should be 用户名 in zh-CN and "Username" in en-US', () => {
      expect(zhCN.system.login.username).toBe('用户名');
      expect(enUS.system.login.username).toBe('Username');
    });

    it('system.login.password should be 密码 in zh-CN and "Password" in en-US', () => {
      expect(zhCN.system.login.password).toBe('密码');
      expect(enUS.system.login.password).toBe('Password');
    });
  });

  describe('theme names exist', () => {
    it('zh-CN should have all 6 theme names', () => {
      for (const theme of THEME_NAMES) {
        expect(zhCN.system.layout.theme[theme as keyof typeof zhCN.system.layout.theme]).toBeDefined();
        expect(typeof zhCN.system.layout.theme[theme as keyof typeof zhCN.system.layout.theme]).toBe('string');
      }
    });

    it('en-US should have all 6 theme names', () => {
      for (const theme of THEME_NAMES) {
        expect(enUS.system.layout.theme[theme as keyof typeof enUS.system.layout.theme]).toBeDefined();
        expect(typeof enUS.system.layout.theme[theme as keyof typeof enUS.system.layout.theme]).toBe('string');
      }
    });
  });

  describe('nav structure complete', () => {
    it('zh-CN nav should have all 7 sections', () => {
      for (const key of NAV_KEYS) {
        expect(zhCN.system.nav[key as keyof typeof zhCN.system.nav]).toBeDefined();
        expect(typeof zhCN.system.nav[key as keyof typeof zhCN.system.nav]).toBe('string');
      }
    });

    it('en-US nav should have all 7 sections', () => {
      for (const key of NAV_KEYS) {
        expect(enUS.system.nav[key as keyof typeof enUS.system.nav]).toBeDefined();
        expect(typeof enUS.system.nav[key as keyof typeof enUS.system.nav]).toBe('string');
      }
    });
  });

  describe('no duplicate keys', () => {
    it('zh-CN.json should have no duplicate keys', () => {
      const allKeys = getKeys(zhCN);
      const duplicates = findDuplicates(allKeys);
      expect(duplicates).toEqual([]);
    });

    it('en-US.json should have no duplicate keys', () => {
      const allKeys = getKeys(enUS);
      const duplicates = findDuplicates(allKeys);
      expect(duplicates).toEqual([]);
    });
  });
});

// ======================== P2: 15 locales & page copy map ========================

const LOCALE_CODES = [
  'zh-CN', 'en-US', 'zh-TW', 'ja-JP', 'ko-KR', 'th-TH', 'de-DE',
  'fr-FR', 'ru-RU', 'pt-BR', 'id-ID', 'vi-VN', 'es-MX', 'tr-TR', 'ms-MY',
] as const;

const ALL_LOCALES: Record<string, any> = {
  'zh-CN': zhCN,
  'en-US': enUS,
  'zh-TW': (await import('../locales/zh-TW.json')).default,
  'ja-JP': (await import('../locales/ja-JP.json')).default,
  'ko-KR': (await import('../locales/ko-KR.json')).default,
  'th-TH': (await import('../locales/th-TH.json')).default,
  'de-DE': (await import('../locales/de-DE.json')).default,
  'fr-FR': (await import('../locales/fr-FR.json')).default,
  'ru-RU': (await import('../locales/ru-RU.json')).default,
  'pt-BR': (await import('../locales/pt-BR.json')).default,
  'id-ID': (await import('../locales/id-ID.json')).default,
  'vi-VN': (await import('../locales/vi-VN.json')).default,
  'es-MX': (await import('../locales/es-MX.json')).default,
  'tr-TR': (await import('../locales/tr-TR.json')).default,
  'ms-MY': (await import('../locales/ms-MY.json')).default,
};

const LOGIN_COPY_KEYS = ['username', 'password', 'login', 'register'];

describe('P2 locale switching and page copy map branches', () => {
  it('ships all 15 declared locales with a system section', () => {
    expect(LOCALE_CODES).toHaveLength(15);
    for (const code of LOCALE_CODES) {
      expect(ALL_LOCALES[code], `locale ${code} should exist`).toBeDefined();
      expect(ALL_LOCALES[code].system, `locale ${code} should define system section`).toBeDefined();
    }
  });

  it('provides complete login-page copy in every locale', () => {
    for (const code of LOCALE_CODES) {
      const login = ALL_LOCALES[code].system.login;
      for (const key of LOGIN_COPY_KEYS) {
        expect(typeof login[key], `${code} system.login.${key} should be a string`).toBe('string');
        expect(login[key].trim().length, `${code} system.login.${key} should not be blank`).toBeGreaterThan(0);
      }
    }
  });

  it('provides navigation, theme and brand copy in every locale', () => {
    for (const code of LOCALE_CODES) {
      expect(ALL_LOCALES[code].system.brand, `${code} brand`).toBe('Smart Scada');
      for (const key of NAV_KEYS) {
        expect(typeof ALL_LOCALES[code].system.nav[key], `${code} nav.${key}`).toBe('string');
      }
      for (const theme of THEME_NAMES) {
        expect(typeof ALL_LOCALES[code].system.layout.theme[theme], `${code} theme.${theme}`).toBe('string');
      }
    }
  });

  it('has no empty or null values in any of the 15 locales', () => {
    for (const code of LOCALE_CODES) {
      const values = getAllValues(ALL_LOCALES[code]);
      expect(values.length, `${code} should have translations`).toBeGreaterThan(3000);
      const empty = values.filter((v) => v === '' || v === null || v === undefined);
      expect(empty, `${code} should have no empty translations`).toEqual([]);
    }
  });

  it('keeps all 15 locales aligned with en-US except the two known alarm-field gaps', () => {
    const enKeys = new Set(getKeys(enUS));
    const knownMissingKeys = new Set([
      'system.deviceTemplate.alarmSetpoint',
      'system.deviceTemplate.alarmRate',
    ]);

    for (const code of LOCALE_CODES) {
      const localeKeys = new Set(getKeys(ALL_LOCALES[code]));
      const missing = [...enKeys].filter((k) => !localeKeys.has(k) && !knownMissingKeys.has(k));
      const extra = [...localeKeys].filter((k) => !enKeys.has(k));
      expect(missing, `${code} should not miss page copy keys`).toEqual([]);
      expect(extra, `${code} should not add unexpected keys`).toEqual([]);
    }
  });

  it('registers exactly 15 locales via setupSystemLocales', async () => {
    const registerLocaleMessages = vi.fn();
    vi.doMock('@scada-editor/core', () => ({ registerLocaleMessages }));
    const { setupSystemLocales } = await import('../locales/index');
    setupSystemLocales();
    vi.doUnmock('@scada-editor/core');

    expect(registerLocaleMessages).toHaveBeenCalledTimes(15);
    expect(registerLocaleMessages.mock.calls.map((c) => c[0]).sort()).toEqual([...LOCALE_CODES].sort());
    for (const [, messages] of registerLocaleMessages.mock.calls) {
      expect(messages.system).toBeDefined();
    }
  });
});