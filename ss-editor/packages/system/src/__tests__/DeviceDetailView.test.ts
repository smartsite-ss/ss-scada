// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { reactive, ref } from 'vue';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setActivePinia, createPinia } from 'pinia';

// ======================== Mock i18n ========================
const t = vi.fn((key: string) => key);
vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t, locale: ref('zh-CN') }),
}));

// ======================== Mock vue-router ========================
vi.mock('vue-router', () => ({
  useRoute: () => ({
    query: { projectId: 'proj-1' },
    params: { deviceId: 'dev-1' },
  }),
}));

// ======================== Mock stores ========================
const storeHolder = vi.hoisted(() => ({ device: {} as any, ws: {} as any }));
vi.mock('../stores/device.store', () => ({
  useDeviceStore: () => storeHolder.device,
}));
vi.mock('../stores/ws.store', () => ({
  useWsStore: () => storeHolder.ws,
}));

// ======================== Mock shared / API ========================
vi.mock('@scada-editor/shared', () => ({
  SsLoading: {
    name: 'SsLoading',
    template: '<div class="ss-loading-mock" />',
  },
}));

const mockTemplateApi = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../api/modules/template.api', () => ({
  templateApi: mockTemplateApi,
}));

// ======================== Fixtures ========================
function deviceFixture(overrides: Record<string, any> = {}) {
  return {
    id: 'dev-1',
    deviceCode: 'DEV-001',
    deviceName: 'Pump 1',
    type: 'modbus_tcp',
    status: 'online',
    description: 'Main pump',
    templateId: 'tpl-1',
    connection: { host: '192.168.1.10', port: 502, password: 'secret123' },
    lastOnlineAt: '2026-01-02T10:00:00Z',
    updatedAt: '2026-01-03T10:00:00Z',
    ...overrides,
  };
}

function tagFixture(index: number) {
  return {
    id: `tag-${index}`,
    name: `Tag ${index}`,
    address: `4000${index}`,
    dataType: 'float32',
  };
}

const TAGS_FIXTURE = [tagFixture(1), tagFixture(2), tagFixture(3)];

async function mountDetail() {
  const mod = await import('../views/device/DeviceDetailView.vue');
  return mount(mod.default, {
    global: { mocks: { $t: t, $router: { back: vi.fn() } } },
  });
}

describe('DeviceDetailView', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    storeHolder.device = reactive({
      currentDevice: deviceFixture(),
      currentDeviceTags: [...TAGS_FIXTURE],
      latestValues: { 'tag-1': { value: 11, quality: 'good' } },
      loading: false,
      fetchDevice: vi.fn().mockResolvedValue(undefined),
      fetchLatestValues: vi.fn().mockResolvedValue(undefined),
    });
    storeHolder.ws = reactive({
      tagValues: new Map<string, any>(),
      connect: vi.fn().mockResolvedValue(undefined),
      subscribeTags: vi.fn(),
      unsubscribeTags: vi.fn(),
    });
    mockTemplateApi.list.mockResolvedValue({ data: { data: [{ id: 'tpl-1', name: 'Pump Template' }] } });
  });

  describe('tab panels', () => {
    it('TC-DEV-TAB-001: basic panel is active by default and switches to tags', async () => {
      const wrapper = await mountDetail();
      await flushPromises();

      expect(wrapper.find('.info-panel').exists(), 'basic panel should render first').toBe(true);
      const tabs = wrapper.findAll('.header-tabs .tab-btn');
      expect(tabs.length, 'three tabs are shown when channel config exists').toBe(3);

      await tabs[2].trigger('click');
      expect(wrapper.find('.tags-panel').exists(), 'tags panel should render after click').toBe(true);
      expect((wrapper.vm as any).activeTab, 'active tab should be tags').toBe('tags');
    });

    it('TC-DEV-TAB-002: channel panel renders masked config values', async () => {
      const wrapper = await mountDetail();
      await flushPromises();

      await wrapper.findAll('.header-tabs .tab-btn')[1].trigger('click');
      expect(wrapper.find('.channel-panel').exists(), 'channel panel should render').toBe(true);
      const values = wrapper.findAll('.channel-value').map((node) => node.text());
      expect(values, 'password should be masked while host stays visible').toContain('***');
      expect(values, 'plain config value should stay visible').toContain('192.168.1.10');
    });

    it('TC-DEV-TAB-003: hidden channel config removes the tab and resets active panel', async () => {
      const wrapper = await mountDetail();
      await flushPromises();
      (wrapper.vm as any).activeTab = 'channel';

      // Removing the channel config flips hasChannelConfig and resets the active tab.
      storeHolder.device.currentDevice = deviceFixture({ connection: undefined, config: undefined });
      await flushPromises();

      const tabs = wrapper.findAll('.header-tabs .tab-btn');
      expect(tabs.length, 'channel tab should be hidden without config').toBe(2);
      expect((wrapper.vm as any).activeTab, 'channel panel should fall back to basic').toBe('basic');
      expect(wrapper.find('.channel-panel').exists(), 'no channel panel without config').toBe(false);
    });
  });

  describe('data values', () => {
    it('TC-DEV-DATA-001: websocket values override HTTP snapshot in tags table', async () => {
      storeHolder.ws.tagValues = new Map([
        ['tag-1', { value: 99, quality: 'good', timestamp: '2026-01-05T10:00:00Z' }],
      ]);
      const wrapper = await mountDetail();
      await flushPromises();
      (wrapper.vm as any).activeTab = 'tags';
      await flushPromises();

      const firstRow = wrapper.find('.tags-table tbody tr');
      const cells = firstRow.findAll('td');
      expect(cells[3].text(), 'WS value should win over the HTTP snapshot').toBe('99');
      expect((wrapper.vm as any).latestValues['tag-1'].value, 'merged value mismatch').toBe(99);
    });

    it('TC-DEV-DATA-002: maskSensitive hides credentials and keeps normal values', async () => {
      const wrapper = await mountDetail();
      await flushPromises();
      const vm = wrapper.vm as any;

      expect(vm.maskSensitive('password', 'secret123'), 'password must be masked').toBe('***');
      expect(vm.maskSensitive('apiKey', 'abc'), 'API keys must be masked').toBe('***');
      expect(vm.maskSensitive('host', '192.168.1.10'), 'normal values stay visible').toBe('192.168.1.10');
      expect(vm.maskSensitive('enabled', null), 'null values use placeholder').toBe('-');
    });

    it('TC-DEV-DATA-003: tags table renders one row per device tag', async () => {
      const wrapper = await mountDetail();
      await flushPromises();
      (wrapper.vm as any).activeTab = 'tags';
      await flushPromises();

      expect(wrapper.findAll('.tags-table tbody tr').length, 'row count should match tags').toBe(3);
    });
  });

  describe('data-tag entry regression', () => {
    it('TC-DEV-ROUTE-001: no standalone datatag route exists in the web router', () => {
      const routerPath = resolve(process.cwd(), '../../apps/web/src/router/index.ts');
      const source = readFileSync(routerPath, 'utf8');
      const standaloneRoute = /path:\s*['"`][^'"`]*(?:datatag|data-tag)[^'"`]*['"`]/i;
      expect(standaloneRoute.test(source),
        'data tags are managed inside device detail, not through a standalone route').toBe(false);
    });
  });
});
