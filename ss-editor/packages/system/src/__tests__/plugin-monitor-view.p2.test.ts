// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

const t = vi.fn((key: string) => key);
const push = vi.fn();
const getByProtocol = vi.fn();
const getDeviceStats = vi.fn();
const getMonitor = vi.fn();
const clearMonitorLogs = vi.fn();
const showConfirm = vi.fn(() => true);

const mockStore = {
  loading: false,
  error: null as string | null,
  clearError: vi.fn(),
};

vi.mock('vue-router', () => ({
  useRouter: () => ({ push }),
  useRoute: () => ({ params: { protocol: 'modbus-tcp' } }),
}));

vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t }),
}));

vi.mock('@scada-editor/shared', () => ({
  SsLoading: { name: 'SsLoading', template: '<div class="ss-loading" />' },
}));

vi.mock('../stores/plugin.store', () => ({
  usePluginStore: () => mockStore,
}));

vi.mock('../api/modules/plugin.api', () => ({
  pluginApi: { getByProtocol, getDeviceStats, getMonitor, clearMonitorLogs },
}));

vi.mock('../utils/messageBox', () => ({
  showConfirm,
}));

async function mountMonitor() {
  const mod = await import('../views/plugins/PluginMonitorView.vue');
  return mount(mod.default, { global: { mocks: { $t: t } } });
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('PluginMonitorView P2 metrics, log parsing and failure branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStore.loading = false;
    mockStore.error = null;
    showConfirm.mockResolvedValue(true);
    getByProtocol.mockResolvedValue(ok({
      protocol: 'modbus-tcp', displayName: 'Modbus TCP', status: 'active', version: '1.2.0',
      category: 'industrial_bus', description: 'Industrial bus',
    }));
    getDeviceStats.mockResolvedValue(ok({
      'modbus-tcp': { total: 5, online: 3, offline: 1, error: 1, other: 0 },
    }));
    getMonitor.mockResolvedValue(ok({
      processName: 'modbus-worker',
      isolationMode: 'worker_thread',
      threadId: 42,
      metrics: { heapUsed: 64.25, heapTotal: 128, rss: 200, cpuUsage: 12.3, uptime: 3661 },
      logs: [
        '[2026-01-01 10:00:00] [ERROR] read failed',
        'plain log line without structure',
      ],
    }));
    clearMonitorLogs.mockResolvedValue(ok({ cleared: true }));
  });

  it('loads plugin info, device stats and monitor data on mount', async () => {
    const wrapper = await mountMonitor();
    await flushPromises();

    expect(getByProtocol).toHaveBeenCalledWith('modbus-tcp');
    expect(getDeviceStats).toHaveBeenCalledTimes(1);
    expect(getMonitor).toHaveBeenCalledWith('modbus-tcp');
    expect(wrapper.find('.info-title h2').text()).toBe('Modbus TCP');
    expect(wrapper.findAll('.device-stat-value')[0].text()).toBe('5');
    expect(wrapper.findAll('.process-item')[0].text()).toContain('64.3 MB / 128 MB');
    expect(wrapper.find('.log-entry').exists()).toBe(true);
    expect(wrapper.findAll('.log-entry')[0].classes()).toContain('log-error');
    expect(wrapper.findAll('.log-entry')[1].classes()).toContain('log-info');
    expect(wrapper.find('.log-entry .log-timestamp').text()).toBe('2026-01-01 10:00:00');
    wrapper.unmount();
  });

  it('degrades gracefully when all three API calls reject', async () => {
    getByProtocol.mockRejectedValueOnce(new Error('404'));
    getDeviceStats.mockRejectedValueOnce(new Error('500'));
    getMonitor.mockRejectedValueOnce(new Error('503'));

    const wrapper = await mountMonitor();
    await flushPromises();

    expect(wrapper.find('.monitor-content').exists()).toBe(true);
    expect(wrapper.findAll('.device-stat-value').map((el) => el.text())).toEqual(['0', '0', '0', '0']);
    expect(wrapper.find('.log-empty').exists()).toBe(true);
    wrapper.unmount();
  });

  it('keeps existing monitor data when refreshMonitor fails', async () => {
    const wrapper = await mountMonitor();
    await flushPromises();
    getMonitor.mockRejectedValueOnce(new Error('temporary'));

    await wrapper.findAll('.log-actions .sys-btn')[0].trigger('click');
    await flushPromises();

    expect(wrapper.find('.log-entry').exists()).toBe(true);
    wrapper.unmount();
  });

  it('clears logs after confirmation and skips clearing when cancelled', async () => {
    const wrapper = await mountMonitor();
    await flushPromises();

    showConfirm.mockResolvedValueOnce(false);
    await wrapper.findAll('.log-actions .sys-btn')[1].trigger('click');
    await flushPromises();
    expect(clearMonitorLogs).not.toHaveBeenCalled();

    await wrapper.findAll('.log-actions .sys-btn')[1].trigger('click');
    await flushPromises();
    expect(clearMonitorLogs).toHaveBeenCalledWith('modbus-tcp');
    expect(wrapper.find('.log-empty').exists()).toBe(true);
    wrapper.unmount();
  });

  it('navigates back to the plugin list and to plugin detail', async () => {
    const wrapper = await mountMonitor();
    await flushPromises();

    await wrapper.findAll('.page-header .sys-btn')[0].trigger('click');
    expect(push).toHaveBeenCalledWith('/system/plugins');

    await wrapper.findAll('.page-header .sys-btn')[1].trigger('click');
    expect(push).toHaveBeenCalledWith('/system/plugins/modbus-tcp');
    wrapper.unmount();
  });
});
