// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

// ======================== Mock i18n (component imports useI18n from @scada-editor/core) ========================
const t = vi.fn((key: string, params?: any) => {
  if (params && typeof params === 'object') return key + JSON.stringify(params);
  return key;
});
vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t }),
}));

// ======================== Mock data query API ========================
const mockQueryTrend = vi.fn();
vi.mock('../api/modules/data-query.api', () => ({
  dataQueryApi: { queryTrend: mockQueryTrend },
}));

// ======================== Browser API mocks ========================
const mockResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));
const mockRequestAnimationFrame = vi.fn();
global.ResizeObserver = mockResizeObserver as any;
global.requestAnimationFrame = mockRequestAnimationFrame as any;

// ======================== Helpers ========================
const BASE_PROPS = {
  visible: false,
  alarmTime: '2026-07-22T11:55:00.000Z',
  triggerValue: 56.07,
  tagId: 'tag-1',
  tagName: 'Temperature',
  deviceId: 'device-1',
  deviceName: 'Controller',
  projectId: 'project-1',
  ruleName: 'HighTemperature',
  level: 'warning',
};

const TREND_PAGES = [
  {
    tagId: 'tag-1',
    data: [
      { timestamp: '2026-07-22T11:50:00.000Z', value: 50.1 },
      { timestamp: '2026-07-22T11:55:00.000Z', value: 56.07 },
      { timestamp: '2026-07-22T12:00:00.000Z', value: 52.3 },
    ],
  },
];

async function mountDialog(overrides: Record<string, any> = {}) {
  const mod = await import('../views/alarms/components/AlarmDataDialog.vue');
  return mount(mod.default, {
    props: { ...BASE_PROPS, ...overrides },
    global: { mocks: { $t: t } },
  });
}

describe('AlarmDataDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQueryTrend.mockResolvedValue({ data: TREND_PAGES });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('formatWindow', () => {
    it('formats durations shorter than one hour as minutes', async () => {
      const wrapper = await mountDialog();
      const vm = wrapper.vm as any;
      expect(vm.formatWindow(5), 'formatWindow(5) should be 5min').toBe('5min');
      expect(vm.formatWindow(30), 'formatWindow(30) should be 30min').toBe('30min');
      expect(vm.formatWindow(59), 'formatWindow(59) should be 59min').toBe('59min');
    });

    it('formats whole hours without a decimal part', async () => {
      const wrapper = await mountDialog();
      const vm = wrapper.vm as any;
      expect(vm.formatWindow(60), 'formatWindow(60) should be 1h').toBe('1h');
      expect(vm.formatWindow(120), 'formatWindow(120) should be 2h').toBe('2h');
      expect(vm.formatWindow(1440), 'formatWindow(1440) should be 24h').toBe('24h');
    });

    it('formats fractional hours with one decimal place', async () => {
      const wrapper = await mountDialog();
      const vm = wrapper.vm as any;
      expect(vm.formatWindow(90), 'formatWindow(90) should be 1.5h').toBe('1.5h');
      expect(vm.formatWindow(150), 'formatWindow(150) should be 2.5h').toBe('2.5h');
      expect(vm.formatWindow(100), 'formatWindow(100) should be 1.7h').toBe('1.7h');
    });
  });

  describe('conditionValue parsing', () => {
    it('parses a JSON array of threshold values', async () => {
      const wrapper = await mountDialog({
        condition: 'range_out',
        conditionValue: '[10, 55.5, 70]',
      });
      const vm = wrapper.vm as any;
      expect(vm.parseConditionValues(), 'JSON array should be parsed into numbers').toEqual([10, 55.5, 70]);
    });

    it('parses a plain numeric string as a single threshold', async () => {
      const wrapper = await mountDialog({ condition: 'gt', conditionValue: '55' });
      const vm = wrapper.vm as any;
      expect(vm.parseConditionValues(), 'plain number should become a single-element array').toEqual([55]);
    });

    it('drops non-numeric entries from a JSON array', async () => {
      const wrapper = await mountDialog({
        condition: 'range_in',
        conditionValue: '["12", "bad", 30]',
      });
      const vm = wrapper.vm as any;
      expect(vm.parseConditionValues(), 'invalid entries should be filtered out').toEqual([12, 30]);
    });

    it('returns an empty array for an invalid conditionValue', async () => {
      const wrapper = await mountDialog({ condition: 'gt', conditionValue: 'not-a-number' });
      const vm = wrapper.vm as any;
      expect(vm.parseConditionValues(), 'invalid value should yield an empty array').toEqual([]);
    });

    it('returns an empty array when condition or conditionValue is missing', async () => {
      const wrapperWithoutCondition = await mountDialog({ condition: '', conditionValue: '55' });
      const wrapperWithoutValue = await mountDialog({ condition: 'gt', conditionValue: '' });
      expect((wrapperWithoutCondition.vm as any).parseConditionValues(), 'missing condition should yield []').toEqual([]);
      expect((wrapperWithoutValue.vm as any).parseConditionValues(), 'missing conditionValue should yield []').toEqual([]);
    });
  });

  describe('threshold resolution by condition', () => {
    it('uses the first threshold as the upper limit for gt and gte', async () => {
      const gtWrapper = await mountDialog({ condition: 'gt', conditionValue: '[55, 99]' });
      const gteWrapper = await mountDialog({ condition: 'gte', conditionValue: '60' });
      expect((gtWrapper.vm as any).thresholdUpper, 'gt upper limit should be 55').toBe(55);
      expect((gtWrapper.vm as any).thresholdLower, 'gt has no lower limit').toBeNull();
      expect((gteWrapper.vm as any).thresholdUpper, 'gte upper limit should be 60').toBe(60);
    });

    it('uses the first threshold as the lower limit for lt and lte', async () => {
      const ltWrapper = await mountDialog({ condition: 'lt', conditionValue: '30' });
      const lteWrapper = await mountDialog({ condition: 'lte', conditionValue: '[30, 10]' });
      expect((ltWrapper.vm as any).thresholdLower, 'lt lower limit should be 30').toBe(30);
      expect((ltWrapper.vm as any).thresholdUpper, 'lt has no upper limit').toBeNull();
      expect((lteWrapper.vm as any).thresholdLower, 'lte lower limit should use the first threshold').toBe(30);
    });

    it('uses the same threshold for both limits for eq and neq', async () => {
      const wrapper = await mountDialog({ condition: 'eq', conditionValue: '42' });
      const vm = wrapper.vm as any;
      expect(vm.thresholdUpper, 'eq upper reference should be 42').toBe(42);
      expect(vm.thresholdLower, 'eq lower reference should be 42').toBe(42);
    });

    it('uses min and max of the interval for range conditions', async () => {
      const wrapper = await mountDialog({ condition: 'range_out', conditionValue: '[20, 80, 50]' });
      const vm = wrapper.vm as any;
      expect(vm.thresholdUpper, 'range upper bound should be 80').toBe(80);
      expect(vm.thresholdLower, 'range lower bound should be 20').toBe(20);
    });

    it('ignores a single-value interval for range conditions', async () => {
      const wrapper = await mountDialog({ condition: 'range_in', conditionValue: '20' });
      const vm = wrapper.vm as any;
      expect(vm.thresholdUpper, 'single value has no upper bound').toBeNull();
      expect(vm.thresholdLower, 'single value has no lower bound').toBeNull();
    });
  });

  describe('message threshold parsing', () => {
    it('extracts the upper limit from a message containing the upper-bound keyword', async () => {
      const wrapper = await mountDialog({
        condition: '',
        message: '[警告] Controller_Status 超过上限 55，当前值: 56.07',
      });
      const vm = wrapper.vm as any;
      expect(vm.parseThresholdFromMessage(), 'upper limit should be parsed from the message').toEqual({ upper: 55, lower: null });
      expect(vm.thresholdUpper, 'thresholdUpper should reflect the message').toBe(55);
    });

    it('extracts the lower limit from a message containing the lower-bound keyword', async () => {
      const wrapper = await mountDialog({
        condition: '',
        message: '[警告] Temperature 低于下限 30.5，当前值: 28.5',
      });
      const vm = wrapper.vm as any;
      expect(vm.parseThresholdFromMessage(), 'lower limit should be parsed from the message').toEqual({ upper: null, lower: 30.5 });
      expect(vm.thresholdLower, 'thresholdLower should reflect the message').toBe(30.5);
    });

    it('falls back to generic over and under keywords when bound-specific wording is absent', async () => {
      const overWrapper = await mountDialog({ condition: '', message: 'Pressure 超过 70 today' });
      const underWrapper = await mountDialog({ condition: '', message: 'Pressure 低于 20 today' });
      expect((overWrapper.vm as any).parseThresholdFromMessage(), 'generic over keyword should yield an upper limit').toEqual({ upper: 70, lower: null });
      expect((underWrapper.vm as any).parseThresholdFromMessage(), 'generic under keyword should yield a lower limit').toEqual({ upper: null, lower: 20 });
    });

    it('returns null thresholds when the message has no threshold wording', async () => {
      const wrapper = await mountDialog({ condition: '', message: 'Device went offline' });
      const vm = wrapper.vm as any;
      expect(vm.parseThresholdFromMessage(), 'unrecognised message should yield nulls').toEqual({ upper: null, lower: null });
      expect(vm.thresholdUpper, 'thresholdUpper should stay null').toBeNull();
      expect(vm.thresholdLower, 'thresholdLower should stay null').toBeNull();
    });

    it('prefers rule thresholds over message text when a condition is present', async () => {
      const wrapper = await mountDialog({
        condition: 'gt',
        conditionValue: '88',
        message: 'Controller 超过上限 55',
      });
      const vm = wrapper.vm as any;
      expect(vm.thresholdUpper, 'rule value should win over message value').toBe(88);
    });
  });

  describe('queryAlarmData', () => {
    it('queries a 10-minute trend window with maxPoints 2000 and raw interpolation', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-07-22T12:00:00.000Z'));
      const wrapper = await mountDialog({ beforeMinutes: 5, afterMinutes: 5 });
      const vm = wrapper.vm as any;
      vm.beforeMinutes = 5;
      vm.afterMinutes = 5;

      await vm.queryAlarmData();
      await flushPromises();

      expect(mockQueryTrend, 'queryTrend should be called once').toHaveBeenCalledTimes(1);
      expect(mockQueryTrend, 'queryTrend payload should match the alarm window').toHaveBeenCalledWith({
        tagIds: ['tag-1'],
        startTime: '2026-07-22T11:50:00.000Z',
        endTime: '2026-07-22T12:00:00.000Z',
        maxPoints: 2000,
        projectId: 'project-1',
        interpolation: 'raw',
      });
      expect(vm.historyData.length, 'historyData should contain three points').toBe(3);
      expect(vm.hasData, 'hasData should be true').toBe(true);
      expect(vm.queryLoading, 'queryLoading should be reset').toBe(false);
      expect(mockRequestAnimationFrame, 'chart redraw should be scheduled').toHaveBeenCalled();
    });

    it('caps the window end time at the current time', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-07-22T11:57:00.000Z'));
      const wrapper = await mountDialog();
      const vm = wrapper.vm as any;

      await vm.queryAlarmData();
      await flushPromises();

      expect(mockQueryTrend.mock.calls[0][0].endTime, 'endTime should be capped at now').toBe('2026-07-22T11:57:00.000Z');
    });

    it('does not call the API when tagId or projectId is missing', async () => {
      const withoutTag = await mountDialog({ tagId: '' });
      await (withoutTag.vm as any).queryAlarmData();
      expect(mockQueryTrend, 'missing tagId should skip the query').not.toHaveBeenCalled();

      const withoutProject = await mountDialog({ projectId: '' });
      await (withoutProject.vm as any).queryAlarmData();
      expect(mockQueryTrend, 'missing projectId should skip the query').not.toHaveBeenCalled();
    });

    it('clears data and resets loading when the API rejects', async () => {
      mockQueryTrend.mockRejectedValueOnce(new Error('backend failure'));
      const wrapper = await mountDialog();
      const vm = wrapper.vm as any;

      await vm.queryAlarmData();
      await flushPromises();

      expect(vm.historyData, 'historyData should be empty after failure').toEqual([]);
      expect(vm.hasData, 'hasData should be false after failure').toBe(false);
      expect(vm.queryLoading, 'queryLoading should be reset after failure').toBe(false);
    });

    it('treats an empty page list as no data', async () => {
      mockQueryTrend.mockResolvedValueOnce({ data: [] });
      const wrapper = await mountDialog();
      const vm = wrapper.vm as any;

      await vm.queryAlarmData();
      await flushPromises();

      expect(vm.historyData, 'historyData should be empty').toEqual([]);
      expect(vm.hasData, 'hasData should be false').toBe(false);
    });
  });

  describe('overlay interactions', () => {
    it('emits update:visible with false when closing', async () => {
      const wrapper = await mountDialog();
      (wrapper.vm as any).handleClose();
      expect(wrapper.emitted('update:visible'), 'close should emit update:visible').toBeTruthy();
      expect(wrapper.emitted('update:visible')![0], 'close should emit false').toEqual([false]);
    });

    it('detects points within three seconds of the alarm time', async () => {
      const wrapper = await mountDialog();
      const vm = wrapper.vm as any;
      expect(vm.isNearAlarmTime('2026-07-22T11:55:02.000Z'), 'two seconds away should be near').toBe(true);
      expect(vm.isNearAlarmTime('2026-07-22T11:55:10.000Z'), 'ten seconds away should not be near').toBe(false);
    });

    it('formats numeric values with three decimals and passes strings through', async () => {
      const wrapper = await mountDialog();
      const vm = wrapper.vm as any;
      expect(vm.formatNum(1.23456), 'non-integer should use three decimals').toBe('1.235');
      expect(vm.formatNum(42), 'integer should stay unchanged').toBe('42');
      expect(vm.formatNum('bad'), 'non-numeric string should be returned as-is').toBe('bad');
      expect(vm.formatNum(null), 'null should render as a dash').toBe('-');
    });
  });
});
