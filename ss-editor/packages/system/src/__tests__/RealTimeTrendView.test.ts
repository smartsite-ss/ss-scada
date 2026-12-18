// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

// ======================== Mock i18n (component imports useI18n from vue-i18n) ========================
const t = vi.fn((key: string, params?: any) => {
  if (params && typeof params === 'object') return key + JSON.stringify(params);
  return key;
});
vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>();
  return {
    ...actual,
    useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
  };
});

// ======================== Mock shared UI components ========================
vi.mock('@scada-editor/shared', () => ({
  SsLoading: {
    name: 'SsLoading',
    props: ['text', 'size'],
    template: '<div class="ss-loading-mock">{{ text }}</div>',
  },
  TimeRangePicker: {
    name: 'TimeRangePicker',
    props: ['startTime', 'endTime', 'presetRange'],
    emits: ['update:startTime', 'update:endTime', 'update:presetRange', 'change'],
    template: '<div class="time-range-picker-mock"></div>',
  },
}));

// ======================== Mock messageBox ========================
const mockShowError = vi.fn();
const mockShowConfirm = vi.fn();
const mockShowSuccess = vi.fn();
vi.mock('../utils/messageBox', () => ({
  showError: mockShowError,
  showConfirm: mockShowConfirm,
  showSuccess: mockShowSuccess,
}));

// ======================== Mock project store barrel ========================
const { mockProjectStore } = vi.hoisted(() => ({
  mockProjectStore: {
    projects: [] as any[],
    fetchProjects: vi.fn(),
  },
}));
vi.mock('../stores', () => ({
  useProjectStore: () => mockProjectStore,
}));

// ======================== Mock APIs ========================
const mockProjectApi = { list: vi.fn() };
const mockDeviceApi = {
  list: vi.fn(),
  listTagsByDevice: vi.fn(),
};
const mockDataQueryApi = { queryTrend: vi.fn() };
const mockTrendQuerySchemeApi = {
  list: vi.fn(),
  create: vi.fn(),
  delete: vi.fn(),
};

vi.mock('../api/modules/device.api', () => ({ deviceApi: mockDeviceApi }));
vi.mock('../api/modules/project.api', () => ({ projectApi: mockProjectApi }));
vi.mock('../api/modules/data-query.api', () => ({ dataQueryApi: mockDataQueryApi }));
vi.mock('../api/modules/trend-query-scheme.api', () => ({ trendQuerySchemeApi: mockTrendQuerySchemeApi }));
vi.mock('../api/modules', () => ({
  projectApi: mockProjectApi,
  deviceApi: mockDeviceApi,
  dataQueryApi: mockDataQueryApi,
  trendQuerySchemeApi: mockTrendQuerySchemeApi,
}));

// ======================== Browser mocks ========================
const mockResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));
global.ResizeObserver = mockResizeObserver as any;

// ======================== Fixtures ========================
const PROJECT_FIXTURES = [
  { projectId: 'project-1', projectName: 'Alpha' },
  { projectId: 'project-2', projectName: 'Beta' },
];

const DEVICE_FIXTURES = [
  { id: 'device-1', deviceName: 'Controller' },
  { id: 'device-2', deviceName: 'Gateway' },
];

const TAG_FIXTURES = [
  { id: 'tag-1', name: 'Temperature', address: '40001' },
  { id: 'tag-2', name: 'Pressure', address: '40002' },
];

const TREND_PAGES = [
  {
    tagId: 'tag-1',
    data: [
      { timestamp: '2026-07-22T10:00:00.000Z', value: 25.5 },
      { timestamp: '2026-07-22T10:05:00.000Z', value: 26.0 },
    ],
  },
  {
    tagId: 'tag-2',
    data: [
      { timestamp: '2026-07-22T10:00:00.000Z', value: 60.0 },
    ],
  },
];

const SCHEME_FIXTURES = [
  {
    id: 'scheme-1',
    name: 'SavedScheme',
    projectId: 'project-1',
    deviceId: 'device-1',
    tagIds: '["tag-1"]',
    interpolationMode: 'raw',
    interpolationInterval: 3600000,
    presetRange: 'rt-60min',
  },
];

async function mountView() {
  const mod = await import('../views/historical-trend/RealTimeTrendView.vue');
  return mount(mod.default, {
    global: { mocks: { $t: t } },
  });
}

async function mountConfiguredView() {
  const wrapper = await mountView();
  await flushPromises();
  const vm = wrapper.vm as any;
  vm.selectedProjectId = 'project-1';
  await vm.onProjectChange();
  vm.selectedDeviceId = 'device-1';
  await vm.onDeviceChange();
  vm.selectedTagIds = ['tag-1', 'tag-2'];
  await flushPromises();
  return wrapper;
}

describe('RealTimeTrendView', () => {
  let getContextSpy: any;

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    mockProjectStore.projects = [...PROJECT_FIXTURES];
    mockProjectStore.fetchProjects.mockResolvedValue(undefined);
    mockProjectApi.list.mockResolvedValue({ data: PROJECT_FIXTURES });
    mockDeviceApi.list.mockResolvedValue({ data: DEVICE_FIXTURES });
    mockDeviceApi.listTagsByDevice.mockResolvedValue({ data: { data: TAG_FIXTURES } });
    mockDataQueryApi.queryTrend.mockResolvedValue({ data: { data: TREND_PAGES } });
    mockTrendQuerySchemeApi.list.mockResolvedValue(SCHEME_FIXTURES);
    mockTrendQuerySchemeApi.create.mockResolvedValue(SCHEME_FIXTURES[0]);
    mockTrendQuerySchemeApi.delete.mockResolvedValue(undefined);
    mockShowConfirm.mockResolvedValue(true);
    mockResizeObserver.mockImplementation(() => ({
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    }));
    mockResizeObserver.mockClear();
    getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });

  afterEach(() => {
    getContextSpy?.mockRestore();
  });

  describe('canQuery', () => {
    it('is disabled until a project, device and tag are selected', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      expect(vm.canQuery, 'empty selection should not be queryable').toBeFalsy();
      vm.selectedProjectId = 'project-1';
      expect(vm.canQuery, 'project only should not be queryable').toBeFalsy();
      vm.selectedDeviceId = 'device-1';
      expect(vm.canQuery, 'project and device should not be queryable').toBeFalsy();
      vm.selectedTagIds = ['tag-1'];
      expect(vm.canQuery, 'full selection should be queryable').toBeTruthy();
      wrapper.unmount();
    });

    it('skips the query when canQuery is false', async () => {
      const wrapper = await mountView();
      await flushPromises();
      await (wrapper.vm as any).queryTrendData();
      expect(mockDataQueryApi.queryTrend, 'no API call without a full selection').not.toHaveBeenCalled();
      wrapper.unmount();
    });
  });

  describe('queryTrendData', () => {
    it('queries manual data with maxPoints 2000 and builds chart series', async () => {
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      await vm.queryTrendData();
      await flushPromises();

      expect(mockDataQueryApi.queryTrend, 'queryTrend should be called once').toHaveBeenCalledTimes(1);
      expect(mockDataQueryApi.queryTrend, 'query payload should use 2000 points').toHaveBeenCalledWith(expect.objectContaining({
        tagIds: ['tag-1', 'tag-2'],
        maxPoints: 2000,
        projectId: 'project-1',
      }));
      expect(vm.chartSeries.length, 'two series should be built').toBe(2);
      expect(vm.chartSeries[0].tagName, 'tag name should be resolved').toBe('Temperature');
      expect(vm.visibleSeries.size, 'both series should start visible').toBe(2);
      expect(vm.queryLoading, 'loading should be reset').toBe(false);
      wrapper.unmount();
    });

    it('uses 500 points for an incremental auto-refresh query', async () => {
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      await vm.queryTrendData();
      await flushPromises();
      mockDataQueryApi.queryTrend.mockClear();

      await vm.queryTrendData(true);
      await flushPromises();

      expect(mockDataQueryApi.queryTrend.mock.calls[0][0].maxPoints, 'incremental query should use 500 points').toBe(500);
      wrapper.unmount();
    });

    it('reports failures through showError', async () => {
      mockDataQueryApi.queryTrend.mockRejectedValueOnce({ message: 'backend failure' });
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      await vm.queryTrendData();
      await flushPromises();
      expect(mockShowError, 'showError should be called').toHaveBeenCalledWith('backend failure');
      expect(vm.queryLoading, 'loading should be reset after failure').toBe(false);
      wrapper.unmount();
    });
  });

  describe('auto refresh', () => {
    it('starts an interval with the configured refresh period', async () => {
      const setIntervalSpy = vi.spyOn(global, 'setInterval').mockImplementation(() => 123 as any);
      const clearIntervalSpy = vi.spyOn(global, 'clearInterval').mockImplementation(() => undefined);
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      vm.refreshIntervalSec = 5;
      vm.startAutoRefresh();
      expect(setIntervalSpy, 'setInterval should be called').toHaveBeenCalledWith(expect.any(Function), 5000);
      vm.stopAutoRefresh();
      expect(clearIntervalSpy, 'clearInterval should be called').toHaveBeenCalledWith(123);
      setIntervalSpy.mockRestore();
      clearIntervalSpy.mockRestore();
      wrapper.unmount();
    });

    it('clears the interval when autoRefresh is switched off', async () => {
      const setIntervalSpy = vi.spyOn(global, 'setInterval').mockImplementation(() => 456 as any);
      const clearIntervalSpy = vi.spyOn(global, 'clearInterval').mockImplementation(() => undefined);
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      vm.autoRefresh = true;
      await flushPromises();
      clearIntervalSpy.mockClear();
      vm.autoRefresh = false;
      await flushPromises();
      expect(clearIntervalSpy, 'watch should stop auto refresh').toHaveBeenCalledWith(456);
      wrapper.unmount();
      setIntervalSpy.mockRestore();
      clearIntervalSpy.mockRestore();
    });

    it('stops the interval on unmount', async () => {
      const setIntervalSpy = vi.spyOn(global, 'setInterval').mockImplementation(() => 789 as any);
      const clearIntervalSpy = vi.spyOn(global, 'clearInterval').mockImplementation(() => undefined);
      const wrapper = await mountConfiguredView();
      (wrapper.vm as any).startAutoRefresh();
      clearIntervalSpy.mockClear();
      wrapper.unmount();
      expect(clearIntervalSpy, 'unmount should clear the interval').toHaveBeenCalledWith(789);
      setIntervalSpy.mockRestore();
      clearIntervalSpy.mockRestore();
    });
  });

  describe('query schemes', () => {
    it('loads schemes for the selected project', async () => {
      const wrapper = await mountConfiguredView();
      expect(mockTrendQuerySchemeApi.list, 'schemes should be loaded').toHaveBeenCalledWith('project-1');
      expect((wrapper.vm as any).schemes.length, 'scheme list should be populated').toBe(1);
      wrapper.unmount();
    });

    it('saves a scheme with the current query state', async () => {
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      vm.schemeName = '  MyScheme  ';
      vm.timeRangeMinutes = 60;

      await vm.saveScheme();

      expect(mockTrendQuerySchemeApi.create, 'create should be called').toHaveBeenCalledWith({
        name: 'MyScheme',
        projectId: 'project-1',
        deviceId: 'device-1',
        tagIds: ['tag-1', 'tag-2'],
        interpolationMode: 'raw',
        interpolationInterval: 3600000,
        presetRange: 'rt-60min',
      });
      expect(vm.selectedSchemeId, 'new scheme should be selected').toBe('scheme-1');
      expect(mockShowSuccess, 'success message should be shown').toHaveBeenCalled();
      wrapper.unmount();
    });

    it('does not save a scheme without a name', async () => {
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      vm.schemeName = '   ';
      await vm.saveScheme();
      expect(mockTrendQuerySchemeApi.create, 'blank name should skip create').not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it('deletes a scheme after confirmation', async () => {
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      vm.selectedSchemeId = 'scheme-1';
      await vm.deleteScheme();
      expect(mockShowConfirm, 'confirmation should be requested').toHaveBeenCalled();
      expect(mockTrendQuerySchemeApi.delete, 'delete should be called').toHaveBeenCalledWith('scheme-1');
      expect(vm.selectedSchemeId, 'selection should be cleared').toBe('');
      wrapper.unmount();
    });

    it('does not delete a scheme when confirmation is declined', async () => {
      mockShowConfirm.mockResolvedValueOnce(false);
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      vm.selectedSchemeId = 'scheme-1';
      await vm.deleteScheme();
      expect(mockTrendQuerySchemeApi.delete, 'delete should be skipped').not.toHaveBeenCalled();
      expect(vm.selectedSchemeId, 'selection should be kept').toBe('scheme-1');
      wrapper.unmount();
    });
  });

  describe('legend interaction', () => {
    it('toggleSeries flips the visibility of a single series', async () => {
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      vm.visibleSeries = new Set(['tag-1', 'tag-2']);
      expect(vm.visibleSeries.has('tag-1'), 'tag-1 should start visible').toBe(true);
      vm.toggleSeries('tag-1');
      expect(vm.visibleSeries.has('tag-1'), 'tag-1 should become hidden').toBe(false);
      expect(vm.visibleSeries.has('tag-2'), 'tag-2 should stay visible').toBe(true);
      vm.toggleSeries('tag-1');
      expect(vm.visibleSeries.has('tag-1'), 'tag-1 should become visible again').toBe(true);
      wrapper.unmount();
    });
  });

  describe('cascading loads', () => {
    it('loads devices with pageSize 100 and tags through listTagsByDevice', async () => {
      const wrapper = await mountView();
      await flushPromises();
      const vm = wrapper.vm as any;
      vm.selectedProjectId = 'project-1';
      await vm.onProjectChange();
      await flushPromises();
      expect(mockDeviceApi.list, 'device list should use pageSize 100').toHaveBeenCalledWith('project-1', { page: 1, pageSize: 100 });

      vm.selectedDeviceId = 'device-1';
      await vm.onDeviceChange();
      await flushPromises();
      expect(mockDeviceApi.listTagsByDevice, 'tags should use the dedicated endpoint').toHaveBeenCalledWith(
        'project-1', 'device-1', { page: 1, pageSize: 100 },
      );
      expect(vm.allTags.length, 'two tags should be loaded').toBe(2);
      wrapper.unmount();
    });

    it('clears device, tag and scheme state when the project changes', async () => {
      const wrapper = await mountConfiguredView();
      const vm = wrapper.vm as any;
      vm.selectedProjectId = 'project-2';
      await vm.onProjectChange();
      await flushPromises();
      expect(vm.selectedDeviceId, 'device should be reset').toBe('');
      expect(vm.selectedTagIds, 'tags should be reset').toEqual([]);
      expect(vm.allTags, 'tag list should be reset').toEqual([]);
      expect(vm.chartSeries, 'chart series should be reset').toEqual([]);
      wrapper.unmount();
    });
  });
});
