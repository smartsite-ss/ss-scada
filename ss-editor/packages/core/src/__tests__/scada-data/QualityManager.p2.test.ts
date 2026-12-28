// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { QualityManager } from '../../scada-data/engine/QualityManager';
import { QualityVisualManager } from '../../scada-data/engine/QualityVisualManager';
import { QUALITY_VISUAL_MAP, type QualityCode } from '../../scada-data/types/quality.types';

describe('QualityManager P2', () => {
  let manager: QualityManager;

  beforeEach(() => {
    manager = new QualityManager();
  });

  describe('evaluateQuality defaults and rules', () => {
    it('should default to good when no metadata or rules are registered', () => {
      expect(manager.evaluateQuality('unknown-tag', 42)).toBe('good');
    });

    it('should evaluate registered rules in insertion order and stop at the first match', () => {
      manager.registerRule('tag-1', { condition: 'value > 100', code: 'bad', message: 'too high' });
      manager.registerRule('tag-1', { condition: 'value > 50', code: 'uncertain', message: 'high' });

      expect(manager.evaluateQuality('tag-1', 150)).toBe('bad');
      expect(manager.evaluateQuality('tag-1', 80)).toBe('uncertain');
      expect(manager.evaluateQuality('tag-1', 10)).toBe('good');
    });

    it('should accumulate rules registered in separate calls', () => {
      manager.registerRule('tag-2', { condition: 'value < 0', code: 'bad', message: 'negative' });
      manager.registerRule('tag-2', { condition: 'value === 0', code: 'uncertain', message: 'zero' });

      expect(manager.evaluateQuality('tag-2', -1)).toBe('bad');
      expect(manager.evaluateQuality('tag-2', 0)).toBe('uncertain');
      expect(manager.evaluateQuality('tag-2', 5)).toBe('good');
    });

    it('should isolate rules between tags', () => {
      manager.registerRule('tag-a', { condition: 'value > 10', code: 'bad', message: 'a' });
      expect(manager.evaluateQuality('tag-b', 999)).toBe('good');
    });

    it('should ignore rules with invalid condition expressions', () => {
      manager.registerRule('tag-3', { condition: 'value >>>', code: 'bad', message: 'syntax error' });
      manager.registerRule('tag-3', { condition: 'value > 5', code: 'uncertain', message: 'valid' });

      expect(manager.evaluateQuality('tag-3', 10)).toBe('uncertain');
    });

    it('should return good when every rule condition throws or is invalid', () => {
      manager.registerRule('tag-4', { condition: 'unknownFn(value)', code: 'bad', message: 'throws' });
      expect(manager.evaluateQuality('tag-4', 1)).toBe('good');
    });

    it('should support string comparisons in rule conditions', () => {
      manager.registerRule('tag-5', { condition: 'value === "offline"', code: 'disconnected', message: 'off' });
      expect(manager.evaluateQuality('tag-5', 'offline')).toBe('disconnected');
      expect(manager.evaluateQuality('tag-5', 'online')).toBe('good');
    });
  });

  describe('stale detection', () => {
    it('should return stale when the cached value exceeds the stale threshold', () => {
      const now = 1_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);
      manager.registerTag('tag-stale', { staleThresholdMs: 1000, qualityRules: [] });
      manager.setCacheLookup(() => ({ value: 1, timestamp: now - 5000, quality: 'good' }));

      expect(manager.evaluateQuality('tag-stale', 1)).toBe('stale');
    });

    it('should not return stale when the cached value is within the threshold', () => {
      const now = 1_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);
      manager.registerTag('tag-fresh', { staleThresholdMs: 1000, qualityRules: [] });
      manager.setCacheLookup(() => ({ value: 1, timestamp: now - 500, quality: 'good' }));

      expect(manager.evaluateQuality('tag-fresh', 1)).toBe('good');
    });

    it('should give stale precedence over registered rules', () => {
      const now = 1_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);
      manager.registerTag('tag-stale-rule', { staleThresholdMs: 1000, qualityRules: [] });
      manager.registerRule('tag-stale-rule', { condition: 'value > 0', code: 'bad', message: 'bad' });
      manager.setCacheLookup(() => ({ value: 5, timestamp: now - 9999, quality: 'good' }));

      expect(manager.evaluateQuality('tag-stale-rule', 5)).toBe('stale');
    });

    it('should skip the stale check when no cached value exists', () => {
      const now = 1_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);
      manager.registerTag('tag-missing-cache', { staleThresholdMs: 1000, qualityRules: [] });
      manager.setCacheLookup(() => undefined);

      expect(manager.evaluateQuality('tag-missing-cache', 1)).toBe('good');
    });

    it('should skip the stale check when no cache lookup has been configured', () => {
      manager.registerTag('tag-no-lookup', { staleThresholdMs: 1, qualityRules: [] });
      expect(manager.evaluateQuality('tag-no-lookup', 1)).toBe('good');
    });

    it('should skip the stale check when a tag has metadata without a threshold', () => {
      const now = 1_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);
      manager.registerTag('tag-no-threshold', { qualityRules: [] } as any);
      manager.setCacheLookup(() => ({ value: 1, timestamp: now - 99999, quality: 'good' }));

      expect(manager.evaluateQuality('tag-no-threshold', 1)).toBe('good');
    });
  });

  describe('evaluateBatch', () => {
    it('should prefer the quality carried by the tag value', () => {
      manager.registerRule('tag-batch', { condition: 'value > 0', code: 'bad', message: 'bad' });
      const tagValue: any = { value: 10, quality: 'uncertain', timestamp: Date.now() };

      expect(manager.evaluateBatch('tag-batch', tagValue)).toBe('uncertain');
    });

    it('should fall back to rule evaluation when tag value quality is empty', () => {
      manager.registerRule('tag-batch-2', { condition: 'value > 0', code: 'bad', message: 'bad' });
      const tagValue: any = { value: 10, quality: '', timestamp: Date.now() };

      expect(manager.evaluateBatch('tag-batch-2', tagValue)).toBe('bad');
    });

    it('should fall back to rule evaluation when tag value quality is undefined', () => {
      const tagValue: any = { value: 1, timestamp: Date.now() };
      expect(manager.evaluateBatch('tag-batch-3', tagValue)).toBe('good');
    });
  });

  describe('removeTag and clear', () => {
    it('should remove both metadata and rules for a tag', () => {
      const now = 1_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);
      manager.registerTag('tag-remove', { staleThresholdMs: 1000, qualityRules: [] });
      manager.registerRule('tag-remove', { condition: 'value > 0', code: 'bad', message: 'bad' });
      manager.setCacheLookup(() => ({ value: 1, timestamp: now - 9999, quality: 'good' }));

      manager.removeTag('tag-remove');

      expect(manager.evaluateQuality('tag-remove', 10)).toBe('good');
    });

    it('should clear metadata and rules for all tags', () => {
      const now = 1_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);
      manager.registerTag('tag-1', { staleThresholdMs: 1000, qualityRules: [] });
      manager.registerRule('tag-1', { condition: 'value > 0', code: 'bad', message: 'bad' });
      manager.registerRule('tag-2', { condition: 'value > 0', code: 'uncertain', message: 'uncertain' });
      manager.setCacheLookup(() => ({ value: 1, timestamp: now - 9999, quality: 'good' }));

      manager.clear();

      expect(manager.evaluateQuality('tag-1', 10)).toBe('good');
      expect(manager.evaluateQuality('tag-2', 10)).toBe('good');
    });

    it('should be safe to remove or clear unknown tags', () => {
      expect(() => manager.removeTag('missing')).not.toThrow();
      expect(() => manager.clear()).not.toThrow();
    });
  });
});

describe('QualityVisualManager P2', () => {
  let visual: QualityVisualManager;

  beforeEach(() => {
    visual = new QualityVisualManager();
  });

  describe('base styles from QUALITY_VISUAL_MAP', () => {
    const expected: Record<QualityCode, { borderStyle: string; pulse: boolean }> = {
      good: { borderStyle: 'solid', pulse: false },
      uncertain: { borderStyle: 'dashed', pulse: true },
      bad: { borderStyle: 'solid', pulse: false },
      stale: { borderStyle: 'solid', pulse: false },
      disconnected: { borderStyle: 'dashed', pulse: true },
    };

    (Object.keys(expected) as QualityCode[]).forEach((code) => {
      it(`should map "${code}" to its indicator colors and border behavior`, () => {
        const style = visual.getVisualStyle(code);
        expect(style.borderColor).toBe(QUALITY_VISUAL_MAP[code].color);
        expect(style.opacity).toBe(QUALITY_VISUAL_MAP[code].opacity);
        expect(style.borderWidth).toBe(2);
        expect(style.borderStyle).toBe(expected[code].borderStyle);
        expect(style.pulseAnimation).toBe(expected[code].pulse);
        expect(style.overlayColor).toBe('');
      });
    });

    it('should treat dotted borders as solid and non-pulsing', () => {
      const staleStyle = visual.getVisualStyle('stale');
      expect(QUALITY_VISUAL_MAP.stale.borderStyle).toBe('dotted');
      expect(staleStyle.borderStyle).toBe('solid');
      expect(staleStyle.pulseAnimation).toBe(false);
    });

    it('should return a detached style object that cannot mutate internal state', () => {
      const first = visual.getVisualStyle('good');
      first.borderColor = '#000000';

      expect(visual.getVisualStyle('good').borderColor).toBe(QUALITY_VISUAL_MAP.good.color);
    });
  });

  describe('unknown quality codes', () => {
    it('should fall back to the default gray style', () => {
      const style = visual.getVisualStyle('unknown' as QualityCode);
      expect(style).toEqual({
        borderColor: '#9E9E9E',
        borderWidth: 1,
        borderStyle: 'solid',
        opacity: 1,
        overlayColor: '',
        pulseAnimation: false,
      });
    });
  });

  describe('overrides', () => {
    it('should merge partial overrides over the base style', () => {
      visual.configureOverride('bad', { borderWidth: 5, overlayColor: '#FF0000' });

      const style = visual.getVisualStyle('bad');
      expect(style.borderWidth).toBe(5);
      expect(style.overlayColor).toBe('#FF0000');
      expect(style.borderColor).toBe(QUALITY_VISUAL_MAP.bad.color);
      expect(style.opacity).toBe(QUALITY_VISUAL_MAP.bad.opacity);
    });

    it('should apply overrides to unknown codes on top of the fallback style', () => {
      visual.configureOverride('weird' as QualityCode, { borderStyle: 'dashed' });

      const style = visual.getVisualStyle('weird' as QualityCode);
      expect(style.borderColor).toBe('#9E9E9E');
      expect(style.borderWidth).toBe(1);
      expect(style.borderStyle).toBe('dashed');
    });

    it('should reset all overrides with clearOverrides', () => {
      visual.configureOverride('good', { borderWidth: 9 });
      visual.clearOverrides();

      expect(visual.getVisualStyle('good').borderWidth).toBe(2);
    });

    it('should replace a previous override for the same code', () => {
      visual.configureOverride('good', { borderWidth: 4 });
      visual.configureOverride('good', { opacity: 0.5 });

      const style = visual.getVisualStyle('good');
      expect(style.borderWidth).toBe(2);
      expect(style.opacity).toBe(0.5);
    });
  });
});

describe('QUALITY_VISUAL_MAP invariants', () => {
  it('should define the five quality codes with unique colors', () => {
    const codes: QualityCode[] = ['good', 'uncertain', 'bad', 'stale', 'disconnected'];
    const colors = codes.map((code) => QUALITY_VISUAL_MAP[code].color);

    expect(new Set(colors).size).toBe(5);
    codes.forEach((code) => {
      expect(QUALITY_VISUAL_MAP[code].code).toBe(code);
      expect(QUALITY_VISUAL_MAP[code].label.length).toBeGreaterThan(0);
    });
  });
});
