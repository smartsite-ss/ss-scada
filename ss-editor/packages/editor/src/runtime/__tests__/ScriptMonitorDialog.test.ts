// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { reactive, nextTick } from 'vue';
import { mount } from '@vue/test-utils';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

const mockPageStore = reactive({ currentPage: null as any });
const mockWriteText = vi.fn();
const mockExecCommand = vi.fn();
const intervals: Array<{ id: number; callback: () => void }> = [];

vi.mock('@scada-editor/core', async () => {
  // Keep the real core exports where loadable; this environment cannot resolve
  // all optional dependencies of the prebuilt bundle, so restore the consumed
  // exports explicitly as a fallback.
  let actual: any = {};
  try {
    actual = await vi.importActual('@scada-editor/core');
  } catch {
    actual = {};
  }
  return {
    ...actual,
    i18n: { global: { t: (key: string) => key } },
    usePageStore: () => mockPageStore,
  };
});

import ScriptMonitorDialog from '../ScriptMonitorDialog.vue';

let realDoc: Document;
let realWin: any;
let nextIntervalId = 0;
let timerManager: any;

function makeLog(timestamp: number, success: boolean, text: string) {
  return success ? { timestamp, success, output: text, error: '' } : { timestamp, success, error: text, output: '' };
}

function makeTimer(id: string, overrides: Record<string, any> = {}) {
  return {
    id,
    name: `Timer ${id}`,
    executeCount: 2,
    lastExecuteTime: new Date(2026, 0, 2, 3, 4, 5).getTime(),
    interval: 1000,
    ...overrides,
  };
}

function installTimerManager(timers: any[], logs: Record<string, any[]> = {}) {
  timerManager = {
    getAllTimers: vi.fn(() => timers),
    isTimerRunning: vi.fn((id: string) => timers.some((timer) => timer.id === id && timer.running)),
    getExecutionLogs: vi.fn((id: string) => logs[id] ?? []),
    clearExecutionLogs: vi.fn(() => {
      Object.keys(logs).forEach((key) => delete logs[key]);
    }),
  };
  mockPageStore.currentPage = { timerManager };
}

function mountDialog(visible = false) {
  return mount(ScriptMonitorDialog, {
    props: { visible },
    global: { mocks: { $t: (key: string) => key } },
  });
}

async function showDialog(wrapper: any) {
  await wrapper.setProps({ visible: true });
  await nextTick();
}

describe('ScriptMonitorDialog', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    vi.useFakeTimers();
    vi.spyOn(realWin, 'setInterval').mockImplementation(((...args: any[]) => {
      const callback = args[0] as () => void;
      const id = ++nextIntervalId;
      intervals.push({ id, callback });
      return id;
    }) as any);
    const clearIntervalSpy = vi.fn((id: number) => {
      const index = intervals.findIndex((entry) => entry.id === id);
      if (index !== -1) intervals.splice(index, 1);
    });
    vi.spyOn(realWin, 'clearInterval').mockImplementation(clearIntervalSpy as any);
    // The component clears the interval through the global clearInterval, not window.clearInterval.
    vi.stubGlobal('clearInterval', clearIntervalSpy);
    vi.stubGlobal('navigator', {
      userAgent: 'node.js',
      clipboard: { writeText: mockWriteText },
    });
    Object.defineProperty(realDoc, 'execCommand', { configurable: true, value: mockExecCommand });

    intervals.length = 0;
    mockWriteText.mockReset().mockResolvedValue(undefined);
    mockExecCommand.mockReset().mockReturnValue(true);
    mockPageStore.currentPage = null;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does not render while hidden and emits close from the header button', async () => {
    const wrapper = mountDialog(false);
    expect(wrapper.find('.script-monitor-panel').exists()).toBe(false);

    await showDialog(wrapper);
    expect(wrapper.find('.script-monitor-panel').exists()).toBe(true);
    await wrapper.find('.btn-close').trigger('click');
    expect(wrapper.emitted('close'), 'close button emits the close event').toHaveLength(1);
  });

  it('does not refresh an initially visible panel until visibility changes', async () => {
    installTimerManager([makeTimer('a')]);
    const wrapper = mountDialog(true);
    await nextTick();

    // Current implementation: the visibility watcher is not immediate, so the
    // initial `visible: true` render does not fetch data or start auto update.
    expect(timerManager.getAllTimers).not.toHaveBeenCalled();
    expect(intervals).toHaveLength(0);
    expect(wrapper.findAll('.timer-card')).toHaveLength(0);
  });

  it('shows the empty state when the current page has no timer manager', async () => {
    mockPageStore.currentPage = {};
    const wrapper = mountDialog();
    await showDialog(wrapper);

    expect(wrapper.find('.empty-state').exists()).toBe(true);
    expect(wrapper.find('.empty-state').text()).toBe('runtime.scriptMonitor.noTimers');
    expect(wrapper.findAll('.timer-card')).toHaveLength(0);
  });

  it('renders timer status, metadata and formatted execution logs', async () => {
    const ts = new Date(2026, 0, 2, 3, 4, 5).getTime();
    installTimerManager(
      [
        makeTimer('a', { running: true, executeCount: 7, interval: 1500, lastExecuteTime: ts }),
        makeTimer('b', { running: false, executeCount: 0, interval: 500, lastExecuteTime: 0 }),
      ],
      {
        a: [
          makeLog(ts - 2000, true, 'first run'),
          makeLog(ts, false, 'boom'),
        ],
      },
    );
    const wrapper = mountDialog();
    await showDialog(wrapper);

    const cards = wrapper.findAll('.timer-card');
    expect(cards, 'one card per timer is rendered').toHaveLength(2);

    const first = cards[0];
    expect(first.find('.timer-status').classes()).toContain('running');
    expect(first.find('.timer-status').text()).toBe('runtime.scriptMonitor.running');
    expect(first.find('.status-dot').classes()).toContain('running');
    expect(first.text()).toContain('runtime.scriptMonitor.executeCount: 7');
    expect(first.text()).toContain('1.5 s');
    expect(first.text()).toContain('2026-01-02 03:04:05');

    const logs = first.findAll('.log-entry');
    expect(logs, 'logs are rendered in reverse chronological order').toHaveLength(2);
    expect(logs[0].classes()).toContain('log-error');
    expect(logs[0].text()).toContain('boom');
    expect(logs[1].classes()).toContain('log-success');
    expect(logs[1].text()).toContain('first run');

    const second = cards[1];
    expect(second.find('.timer-status').classes()).toContain('stopped');
    expect(second.text()).toContain('runtime.scriptMonitor.executeCount: 0');
    expect(second.text()).toContain('500 ms');
    expect(second.text()).toContain('lastExecute');
    expect(second.find('.log-empty').exists(), 'a timer without logs shows the empty hint').toBe(true);
  });

  it('limits the displayed log list to the ten most recent entries', async () => {
    const logs = Array.from({ length: 12 }, (_, index) => makeLog(1000 + index, true, `run ${index}`));
    installTimerManager([makeTimer('a')], { a: logs });
    const wrapper = mountDialog();
    await showDialog(wrapper);

    expect(wrapper.findAll('.log-entry'), 'only the latest ten logs are displayed').toHaveLength(10);
    expect(wrapper.findAll('.log-entry')[0].text()).toContain('run 11');
    expect(wrapper.findAll('.log-entry')[9].text()).toContain('run 2');
  });

  it('toggles auto update by controlling the refresh interval', async () => {
    installTimerManager([makeTimer('a')]);
    const wrapper = mountDialog();
    await showDialog(wrapper);

    expect(timerManager.getAllTimers, 'opening the panel fetches immediately').toHaveBeenCalledTimes(1);
    expect(intervals, 'auto refresh starts by default').toHaveLength(1);

    const toggle = wrapper.find('.btn-header-action');
    expect(toggle.text()).toBe('runtime.scriptMonitor.stopUpdate');
    await toggle.trigger('click');

    expect(intervals, 'stopping auto update clears the interval').toHaveLength(0);
    expect(toggle.text(), 'button offers to restart after stopping').toBe('runtime.scriptMonitor.startUpdate');
    await wrapper.find('.btn-header-action').trigger('click');

    expect(toggle.text(), 'button label offers to stop again after restart').toBe('runtime.scriptMonitor.stopUpdate');
    expect(intervals, 'restarting auto update installs a new interval').toHaveLength(1);
    expect(timerManager.getAllTimers).toHaveBeenCalledTimes(2);

    intervals[0].callback();
    expect(timerManager.getAllTimers, 'interval callback refreshes timer data').toHaveBeenCalledTimes(3);
  });

  it('copies formatted logs and hides the hint after two seconds', async () => {
    installTimerManager([makeTimer('a', { running: true, executeCount: 3 })], {
      a: [makeLog(1000, true, 'done')],
    });
    const wrapper = mountDialog();
    await showDialog(wrapper);

    const copyButtons = wrapper.findAll('.btn-header-action');
    await copyButtons[1].trigger('click');
    await Promise.resolve();

    expect(mockWriteText, 'clipboard receives the formatted log text').toHaveBeenCalledTimes(1);
    const text = mockWriteText.mock.calls[0][0] as string;
    expect(text).toContain('Timer a');
    expect(text).toContain('[runtime.scriptMonitor.running]');
    expect(text).toContain('runtime.scriptMonitor.executeCount: 3');
    expect(text).toContain('done');

    expect(wrapper.find('.copy-tip').exists(), 'success hint is shown').toBe(true);
    vi.advanceTimersByTime(2000);
    await nextTick();
    expect(wrapper.find('.copy-tip').exists(), 'success hint disappears after 2s').toBe(false);
  });

  it('falls back to execCommand when the Clipboard API rejects', async () => {
    mockWriteText.mockRejectedValueOnce(new Error('denied'));
    installTimerManager([makeTimer('a')]);
    const wrapper = mountDialog();
    await showDialog(wrapper);

    await wrapper.findAll('.btn-header-action')[1].trigger('click');
    await Promise.resolve();
    await Promise.resolve();

    expect(mockExecCommand, 'fallback copy is invoked').toHaveBeenCalledWith('copy');
    expect(wrapper.find('.copy-tip').exists()).toBe(true);
  });

  it('clears timer logs and refreshes the displayed data', async () => {
    installTimerManager([makeTimer('a')], { a: [makeLog(1000, true, 'old')] });
    const wrapper = mountDialog();
    await showDialog(wrapper);

    expect(wrapper.find('.log-entry').exists()).toBe(true);
    await wrapper.find('.btn-clear').trigger('click');

    expect(timerManager.clearExecutionLogs, 'all execution logs are cleared').toHaveBeenCalledTimes(1);
    expect(timerManager.getAllTimers, 'display is refreshed after clearing').toHaveBeenCalledTimes(2);
    expect(wrapper.find('.log-empty').exists()).toBe(true);
  });

  it('stops the refresh interval when visibility is turned off or the panel unmounts', async () => {
    installTimerManager([makeTimer('a')]);
    const wrapper = mountDialog();
    await showDialog(wrapper);

    await wrapper.setProps({ visible: false });
    expect(intervals, 'hiding the panel stops auto refresh').toHaveLength(0);

    await showDialog(wrapper);
    expect(intervals).toHaveLength(1);
    wrapper.unmount();
    expect(intervals, 'unmounting stops auto refresh').toHaveLength(0);
  });
});
