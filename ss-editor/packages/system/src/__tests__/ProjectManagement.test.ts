// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { nextTick } from 'vue';
import { setActivePinia, createPinia } from 'pinia';

// ======================== Shared mocks ========================
const t = vi.fn((key: string) => key);
vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
  i18n: { global: { t } },
}));

const mockProjectApi = vi.hoisted(() => ({
  list: vi.fn(),
  getById: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  diagnose: vi.fn(),
  initResources: vi.fn(),
  getManageInfo: vi.fn(),
  getImageUrl: vi.fn(() => ''),
  exportProjectZip: vi.fn(),
  exportPagesZip: vi.fn(),
  importProjectZip: vi.fn(),
  importPagesZip: vi.fn(),
}));
vi.mock('../api/modules/project.api', () => ({
  projectApi: mockProjectApi,
}));

vi.mock('../utils/messageBox', () => ({
  showConfirm: vi.fn().mockResolvedValue(true),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

vi.mock('@scada-editor/shared', () => ({
  SsLoading: {
    name: 'SsLoading',
    template: '<div class="ss-loading-mock" />',
  },
}));

// ======================== Leaflet mock ========================
const leafletMock = vi.hoisted(() => {
  const mapInstance = {
    setView: vi.fn(),
    on: vi.fn(),
    remove: vi.fn(),
    getZoom: vi.fn(() => 10),
    invalidateSize: vi.fn(),
  };
  mapInstance.setView.mockReturnValue(mapInstance);
  const markerInstance = {
    on: vi.fn(),
    setLatLng: vi.fn(),
    getLatLng: vi.fn(() => ({ lat: 30, lng: 120 })),
    addTo: vi.fn(),
  };
  markerInstance.addTo.mockReturnValue(markerInstance);
  return {
    map: vi.fn(() => mapInstance),
    mapInstance,
    marker: vi.fn(() => markerInstance),
    Icon: { Default: { mergeOptions: vi.fn() } },
    latLng: vi.fn((lat: number, lng: number) => ({ lat, lng })),
    tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
  };
});
vi.mock('leaflet', () => ({ default: leafletMock }));

// ======================== vue-router mock ========================
const mockRouterPush = vi.fn();
const routeState = vi.hoisted(() => ({ params: { projectId: 'proj-1' }, query: {} as Record<string, string> }));
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockRouterPush }),
  useRoute: () => routeState,
}));

// ======================== Fixtures ========================
const PROJECT_FIXTURE = {
  projectId: 'proj-1',
  projectName: 'Plant A',
  enabled: true,
  description: 'Main plant',
};

const MANAGE_INFO_FIXTURE = {
  id: 'proj-1',
  name: 'Plant A',
  version: '1.2.3',
  databasePath: '/data/plant-a.db',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
};

// ======================== 1. Store: toggleProjectEnabled ========================
describe('project.store - toggleProjectEnabled', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('TC-PROJ-STORE-001: calls the update API and writes the enabled flag back', async () => {
    mockProjectApi.update.mockResolvedValueOnce({ data: { enabled: false } });
    const { useProjectStore } = await import('../stores/project.store');
    const store = useProjectStore();
    store.projects = [{ ...PROJECT_FIXTURE }];
    store.currentProject = { ...PROJECT_FIXTURE };

    await store.toggleProjectEnabled('proj-1', false);

    expect(mockProjectApi.update, 'toggle should call the update API').toHaveBeenCalledWith('proj-1', { enabled: false });
    expect(store.projects[0].enabled, 'project list entry should be updated').toBe(false);
    expect(store.currentProject?.enabled, 'current project should be updated').toBe(false);
    expect(store.loading, 'loading flag should be reset').toBe(false);
  });

  it('TC-PROJ-STORE-002: enabling writes back the API payload and clears errors', async () => {
    mockProjectApi.update.mockResolvedValueOnce({ data: { enabled: true, version: '2.0.0' } });
    const { useProjectStore } = await import('../stores/project.store');
    const store = useProjectStore();
    store.projects = [{ ...PROJECT_FIXTURE, enabled: false }];

    await store.toggleProjectEnabled('proj-1', true);

    expect(store.projects[0].enabled, 'enabled flag should be written back').toBe(true);
    expect(store.error, 'successful toggle should clear the error').toBeNull();
  });

  it('TC-PROJ-STORE-003: API failure sets error and rethrows', async () => {
    const failure: any = new Error('update failed');
    failure.response = { data: { message: 'update failed' } };
    mockProjectApi.update.mockRejectedValueOnce(failure);
    const { useProjectStore } = await import('../stores/project.store');
    const store = useProjectStore();
    store.projects = [{ ...PROJECT_FIXTURE }];

    await expect(store.toggleProjectEnabled('proj-1', false)).rejects.toBe(failure);
    expect(store.error, 'failure message should be stored').toBe('update failed');
    expect(store.loading, 'loading flag should be reset on failure').toBe(false);
  });
});

// ======================== 2. MapPickerDialog ========================
describe('MapPickerDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    leafletMock.mapInstance.remove.mockClear();
    leafletMock.mapInstance.setView.mockReturnValue(leafletMock.mapInstance);
    leafletMock.marker.mockClear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function mountPicker(visible = true) {
    const mod = await import('../views/projects/MapPickerDialog.vue');
    return mount(mod.default, {
      props: { visible, initialLng: '120.15', initialLat: '30.28' },
      global: { mocks: { $t: t } },
    });
  }

  it('TC-MAP-001: confirm emits the selected coordinates and closes the dialog', async () => {
    const wrapper = await mountPicker();
    const vm = wrapper.vm as any;
    vm.selectedLng = 120.5;
    vm.selectedLat = 30.5;

    await vm.handleConfirm();

    expect(wrapper.emitted('select'), 'confirm should emit coordinates').toEqual([[120.5, 30.5]]);
    expect(wrapper.emitted('update:visible'), 'confirm should close the dialog').toEqual([[false]]);
  });

  it('TC-MAP-002: confirm without a selection only closes the dialog', async () => {
    const wrapper = await mountPicker();

    await (wrapper.vm as any).handleConfirm();

    expect(wrapper.emitted('select'), 'no coordinates means no select event').toBeUndefined();
    expect(wrapper.emitted('update:visible'), 'dialog still closes').toEqual([[false]]);
  });

  it('TC-MAP-003: search queries Nominatim and stores decoded results', async () => {
    const results = [{ display_name: 'Hangzhou', lat: '30.27', lon: '120.16' }];
    (globalThis.fetch as any).mockResolvedValue({ ok: true, json: async () => results });
    const wrapper = await mountPicker();
    const vm = wrapper.vm as any;
    vm.searchKeyword = '  Hangzhou  ';

    await vm.handleSearch();

    expect(globalThis.fetch, 'search should call the geocoding endpoint').toHaveBeenCalledWith(
      expect.stringContaining('q=Hangzhou'),
      { headers: { Accept: 'application/json' } },
    );
    expect(vm.searchResults, 'search results should be stored').toEqual(results);
    expect(vm.searching, 'searching flag should be reset').toBe(false);
  });

  it('TC-MAP-004: showing the dialog initialises the map and resets search state', async () => {
    const wrapper = await mountPicker(false);
    const vm = wrapper.vm as any;
    vm.searchKeyword = 'stale';
    vm.searchResults = [{ display_name: 'stale', lat: '1', lon: '2' }];

    await wrapper.setProps({ visible: true });
    await nextTick();
    await flushPromises();

    expect(leafletMock.map, 'visible watch should initialise the map').toHaveBeenCalled();
    expect(vm.searchKeyword, 'opening resets the search keyword').toBe('');
    expect(vm.searchResults, 'opening resets previous results').toEqual([]);
  });

  it('TC-MAP-005: hiding the dialog destroys the map', async () => {
    const wrapper = await mountPicker(false);
    await wrapper.setProps({ visible: true });
    await nextTick();
    await flushPromises();

    await wrapper.setProps({ visible: false });
    await nextTick();

    expect(leafletMock.mapInstance.remove, 'hiding should remove the map').toHaveBeenCalled();
  });
});

// ======================== 3. ProjectManageView: 4 tabs ========================
describe('ProjectManageView - tabs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    routeState.params = { projectId: 'proj-1' };
    mockProjectApi.getManageInfo.mockResolvedValue(MANAGE_INFO_FIXTURE);
  });

  async function mountManageView() {
    const mod = await import('../views/projects/ProjectManageView.vue');
    return mount(mod.default, {
      global: { mocks: { $t: t } },
    });
  }

  it('TC-PROJ-TAB-001: renders exactly four management tabs', async () => {
    const wrapper = await mountManageView();
    await flushPromises();

    const tabs = wrapper.findAll('.tab-btn');
    expect(tabs.length, 'current view has info/storage/importExport/diagnose tabs').toBe(4);
    expect((wrapper.vm as any).activeTab, 'info tab is active by default').toBe('info');
  });

  it('TC-PROJ-TAB-002: switching tabs updates the active panel', async () => {
    const wrapper = await mountManageView();
    await flushPromises();

    const tabs = wrapper.findAll('.tab-btn');
    for (let i = 0; i < tabs.length; i++) {
      await tabs[i].trigger('click');
      await nextTick();
      expect(tabs[i].classes(), `tab ${i} should become active`).toContain('active');
      expect(wrapper.findAll('.tab-content').length, 'exactly one tab panel should render').toBe(1);
    }
  });

  it('TC-PROJ-TAB-003: loads manage info for the routed project', async () => {
    const wrapper = await mountManageView();
    await flushPromises();

    expect(mockProjectApi.getManageInfo, 'manage info should be fetched').toHaveBeenCalledWith('proj-1');
    expect((wrapper.vm as any).manageInfo.version, 'manage info should be written to state').toBe('1.2.3');
  });
});
