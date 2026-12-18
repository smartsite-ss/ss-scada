// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import type { AxiosInstance } from 'axios';

// ======================== Mock i18n (view imports useI18n from vue-i18n) ========================
const t = vi.fn((key: string) => key);
vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>();
  return {
    ...actual,
    useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
  };
});

// ======================== Mock shared UI and message box ========================
vi.mock('@scada-editor/shared', () => ({
  SsLoading: {
    name: 'SsLoading',
    props: ['text'],
    template: '<div class="ss-loading-mock">{{ text }}</div>',
  },
}));

const mockShowSuccess = vi.fn();
const mockShowError = vi.fn();
vi.mock('../utils/messageBox', () => ({
  showSuccess: mockShowSuccess,
  showError: mockShowError,
}));

// ======================== Mock axios client ========================
const mockGet = vi.fn();
const mockPut = vi.fn();
const mockPost = vi.fn();
const mockClient = {
  get: mockGet,
  post: mockPost,
  put: mockPut,
  patch: vi.fn(),
  delete: vi.fn(),
} as unknown as AxiosInstance;

vi.mock('../api/client', () => ({
  default: mockClient,
}));

async function importTimerConfigApi() {
  const mod = await import('../api/modules/timer-config.api');
  return mod.timerConfigApi;
}

// ======================== Fixtures ========================
const CONFIG_FIXTURES: any[] = [
  {
    id: 'timer-1',
    name: 'DevicePolling',
    module: 'collection',
    currentInterval: 5000,
    defaultInterval: 5000,
    description: 'Poll device data',
    runtimeUpdate: true,
  },
  {
    id: 'timer-2',
    name: 'AlarmCheck',
    module: 'alarm',
    currentInterval: 10000,
    defaultInterval: 30000,
    description: 'Check alarm rules',
    runtimeUpdate: false,
  },
];

async function mountView() {
  const mod = await import('../views/settings/TimerConfigView.vue');
  return mount(mod.default, {
    global: { mocks: { $t: t } },
  });
}

describe('timerConfigApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('gets all configurations from GET /system/timer-configs', async () => {
    const api = await importTimerConfigApi();
    const wrapper = { data: CONFIG_FIXTURES };
    mockGet.mockResolvedValueOnce(wrapper);

    const result = await api.getAll();

    expect(mockGet, 'GET should target the timer config collection').toHaveBeenCalledWith('/system/timer-configs');
    expect(result, 'response data should be returned directly').toBe(wrapper.data);
  });

  it('gets one configuration from GET /system/timer-configs/:id', async () => {
    const api = await importTimerConfigApi();
    mockGet.mockResolvedValueOnce({ data: CONFIG_FIXTURES[0] });

    const result = await api.getById('timer-1');

    expect(mockGet, 'GET should target the detail URL').toHaveBeenCalledWith('/system/timer-configs/timer-1');
    expect(result, 'single config should be returned').toEqual(CONFIG_FIXTURES[0]);
  });

  it('updates an interval with PUT /system/timer-configs/:id', async () => {
    const api = await importTimerConfigApi();
    const updated = { ...CONFIG_FIXTURES[0], currentInterval: 15000 };
    mockPut.mockResolvedValueOnce({ data: updated });

    const result = await api.updateInterval('timer-1', 15000);

    expect(mockPut, 'PUT should include the interval payload').toHaveBeenCalledWith('/system/timer-configs/timer-1', { interval: 15000 });
    expect(result, 'updated config should be returned').toEqual(updated);
  });

  it('resets an interval with POST /system/timer-configs/:id/reset', async () => {
    const api = await importTimerConfigApi();
    mockPost.mockResolvedValueOnce({ data: CONFIG_FIXTURES[0] });

    const result = await api.resetInterval('timer-1');

    expect(mockPost, 'POST should target the reset URL').toHaveBeenCalledWith('/system/timer-configs/timer-1/reset');
    expect(result, 'reset config should be returned').toEqual(CONFIG_FIXTURES[0]);
  });
});

describe('TimerConfigView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const fixtures = () => JSON.parse(JSON.stringify(CONFIG_FIXTURES));
    mockGet.mockResolvedValue({ data: fixtures() });
    mockPut.mockResolvedValue({ data: fixtures()[0] });
    mockPost.mockResolvedValue({ data: fixtures()[0] });
  });

  describe('loading configurations', () => {
    it('loads configurations on mount and clears the loading flag', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      expect(mockGet, 'getAll should be called once').toHaveBeenCalledTimes(1);
      expect(vm.configs.length, 'both configs should be loaded').toBe(2);
      expect(vm.loading, 'loading should be false').toBe(false);
      expect(vm.error, 'no error should be present').toBe('');
      wrapper.unmount();
    });

    it('accepts a response with a nested data wrapper', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: CONFIG_FIXTURES } });
      const wrapper = await mountView();
      await flushPromises();
      expect((wrapper.vm as any).configs.length, 'nested data list should be used').toBe(2);
      wrapper.unmount();
    });

    it('records an error message when loading fails', async () => {
      mockGet.mockRejectedValueOnce(new Error('network down'));
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      expect(vm.error, 'error message should be stored').toBe('network down');
      expect(vm.configs, 'configs should be empty').toEqual([]);
      expect(vm.loading, 'loading should be false').toBe(false);
      wrapper.unmount();
    });

    it('falls back to the i18n load error when the error has no message', async () => {
      mockGet.mockRejectedValueOnce({});
      const wrapper = await mountView();
      await flushPromises();
      expect((wrapper.vm as any).error, 'i18n key should be used').toBe('common.loadError');
      wrapper.unmount();
    });
  });

  describe('saveEdit', () => {
    it('updates a valid interval and replaces the local configuration', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      const updated = { ...CONFIG_FIXTURES[0], currentInterval: 15000 };
      mockPut.mockResolvedValueOnce({ data: updated });

      vm.editingId = 'timer-1';
      vm.editValue = 15000;
      await vm.saveEdit(CONFIG_FIXTURES[0]);
      await flushPromises();

      expect(mockPut, 'updateInterval should call the PUT endpoint').toHaveBeenCalledWith('/system/timer-configs/timer-1', { interval: 15000 });
      expect(vm.configs[0].currentInterval, 'local config should be updated').toBe(15000);
      expect(vm.editingId, 'edit mode should be closed').toBeNull();
      expect(mockShowSuccess, 'success message should be shown').toHaveBeenCalled();
      wrapper.unmount();
    });

    it('rejects an interval below 100ms', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      vm.editValue = 50;
      await vm.saveEdit(CONFIG_FIXTURES[0]);
      expect(mockPut, 'no API call for an invalid interval').not.toHaveBeenCalled();
      expect(mockShowError, 'error message should be shown').toHaveBeenCalledWith('system.timerConfig.invalidInterval');
      wrapper.unmount();
    });

    it('cancels editing without an API call when the value is unchanged', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      vm.editingId = 'timer-1';
      vm.editValue = 5000;
      await vm.saveEdit(CONFIG_FIXTURES[0]);
      expect(mockPut, 'no API call when unchanged').not.toHaveBeenCalled();
      expect(vm.editingId, 'edit mode should be closed').toBeNull();
      wrapper.unmount();
    });

    it('reports an update failure through showError', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      mockPut.mockRejectedValueOnce(new Error('update failed'));
      vm.editValue = 15000;
      await vm.saveEdit(CONFIG_FIXTURES[0]);
      await flushPromises();
      expect(mockShowError, 'showError should be called').toHaveBeenCalledWith('update failed');
      expect(vm.savingId, 'saving flag should be reset').toBeNull();
      wrapper.unmount();
    });
  });

  describe('resetConfig', () => {
    it('resets an interval and replaces the local configuration', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      const reset = { ...CONFIG_FIXTURES[1], currentInterval: 30000 };
      mockPost.mockResolvedValueOnce({ data: reset });

      await vm.resetConfig(CONFIG_FIXTURES[1]);
      await flushPromises();

      expect(mockPost, 'resetInterval should call the reset endpoint').toHaveBeenCalledWith('/system/timer-configs/timer-2/reset');
      expect(vm.configs[1].currentInterval, 'local config should use the default interval').toBe(30000);
      expect(mockShowSuccess, 'success message should be shown').toHaveBeenCalled();
      wrapper.unmount();
    });

    it('reports a reset failure through showError', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      mockPost.mockRejectedValueOnce(new Error('reset failed'));
      await vm.resetConfig(CONFIG_FIXTURES[1]);
      await flushPromises();
      expect(mockShowError, 'showError should be called').toHaveBeenCalledWith('reset failed');
      wrapper.unmount();
    });
  });

  describe('formatInterval', () => {
    it('formats sub-second values in milliseconds', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      expect(vm.formatInterval(250), '250ms should stay in milliseconds').toBe('250ms');
      wrapper.unmount();
    });

    it('formats seconds and mixed minute-second values', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      expect(vm.formatInterval(5000), '5000ms should be 5s').toBe('5s');
      expect(vm.formatInterval(1500), '1500ms should be 1.5s').toBe('1.5s');
      expect(vm.formatInterval(90000), '90000ms should be 1.5m 30s').toBe('1.5m 30s');
      wrapper.unmount();
    });

    it('formats whole minutes without a seconds suffix', async () => {
      const wrapper = await mountView();
      await flushPromises();
      expect((wrapper.vm as any).formatInterval(120000), '120000ms should be 2m').toBe('2m');
      wrapper.unmount();
    });
  });
});
