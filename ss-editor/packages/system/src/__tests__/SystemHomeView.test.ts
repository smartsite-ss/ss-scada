// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

// ======================== Mock i18n ========================
const t = vi.fn((key: string) => key);
vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
}));

// ======================== Mock vue-router ========================
const mockRouterPush = vi.fn();
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

// ======================== Mock stores barrel ========================
const mockProjectStore = {
  projects: [] as Array<{ projectId: string; projectName: string }>,
  fetchProjects: vi.fn(),
};
vi.mock('../stores', () => ({
  useProjectStore: () => mockProjectStore,
}));

// ======================== Mock APIs ========================
const mockProjectApi = {
  getOverview: vi.fn(),
};
const mockAlarmApi = {
  getRecords: vi.fn(),
};
vi.mock('../api/modules/project.api', () => ({
  projectApi: mockProjectApi,
}));
vi.mock('../api/modules/alarm.api', () => ({
  alarmApi: mockAlarmApi,
}));

// ======================== Fixtures ========================
const OVERVIEW_FIXTURE = {
  projectCount: 3,
  totalDbSize: 2 * 1024 * 1024,
  totalPageCount: 17,
  deviceStats: {
    total: 10,
    online: 7,
    offline: 2,
    connecting: 1,
    degraded: 0,
    error: 0,
    totalTags: 42,
  },
  alarmStats: {
    total: 5,
    active: 2,
    acknowledged: 1,
    cleared: 2,
    shelved: 0,
  },
};

const PROJECTS_FIXTURE = [
  { projectId: 'proj-1', projectName: 'Plant A' },
  { projectId: 'proj-2', projectName: 'Plant B' },
];

// 12 alarms in total; after descending sort only the newest 8 should render.
function alarmFixture(index: number, projectId: string) {
  const day = String(index).padStart(2, '0');
  return {
    id: `alarm-${projectId}-${index}`,
    message: `alarm-message-${projectId}-${index}`,
    level: index % 2 === 0 ? 'warning' : 'error',
    status: 'active',
    deviceName: `device-${index}`,
    createdAt: `2026-01-${day}T10:00:00Z`,
  };
}

const ALARMS_P1 = Array.from({ length: 6 }, (_, i) => alarmFixture(i + 1, 'p1'));
const ALARMS_P2 = Array.from({ length: 6 }, (_, i) => alarmFixture(i + 7, 'p2'));

async function mountHomeView() {
  const mod = await import('../views/home/SystemHomeView.vue');
  return mount(mod.default, {
    global: { mocks: { $t: t } },
  });
}

// ======================== Tests ========================
describe('SystemHomeView', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    mockProjectStore.projects = [...PROJECTS_FIXTURE];
    mockProjectStore.fetchProjects.mockResolvedValue(undefined);
    mockProjectApi.getOverview.mockResolvedValue(OVERVIEW_FIXTURE);
    mockAlarmApi.getRecords.mockImplementation(async (projectId: string) => ({
      data: projectId === 'proj-1' ? ALARMS_P1 : ALARMS_P2,
    }));
  });

  describe('aggregated KPI', () => {
    it('TC-HOME-KPI-001: renders the six aggregated KPI cards with overview values', async () => {
      const wrapper = await mountHomeView();
      await flushPromises();

      const cards = wrapper.findAll('.stat-card');
      expect(cards.length, 'six KPI cards are expected').toBe(6);
      const values = cards.map((card) => card.find('.stat-value').text());
      expect(values, 'device/alarm/project KPI values mismatch').toEqual([
        '10', '7', '2', '42', '3', '2.0 MB',
      ]);
    });

    it('TC-HOME-KPI-002: refreshes all stats through a single getOverview call', async () => {
      const wrapper = await mountHomeView();
      await flushPromises();

      expect(mockProjectApi.getOverview, 'aggregated stats are fetched once').toHaveBeenCalledTimes(1);
      expect((wrapper.vm as any).deviceStats.online, 'online device count mismatch').toBe(7);
      expect((wrapper.vm as any).alarmStats.active, 'active alarm count mismatch').toBe(2);
    });
  });

  describe('status distribution and recent activity', () => {
    it('TC-HOME-STATUS-001: onlinePercent drives the status bar width', async () => {
      const wrapper = await mountHomeView();
      await flushPromises();

      expect((wrapper.vm as any).onlinePercent, 'online percent should be 7/10').toBe(70);
      const onlineFill = wrapper.find('.status-bar-fill--online');
      expect(onlineFill.attributes('style'), 'online bar width mismatch').toContain('width: 70%');
    });

    it('TC-HOME-STATUS-002: recent alarms are capped at 8 in descending time order', async () => {
      const wrapper = await mountHomeView();
      await flushPromises();

      const rows = wrapper.findAll('.alarm-row');
      expect(rows.length, 'recent alarms should be sliced to 8').toBe(8);
      const messages = rows.map((row) => row.find('.alarm-message').text());
      const expected = [...ALARMS_P1, ...ALARMS_P2]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 8)
        .map((alarm) => alarm.message);
      expect(messages, 'recent alarms should be newest first').toEqual(expected);
    });
  });

  describe('quick entries', () => {
    it('TC-HOME-QUICK-001: renders at least five quick-entry cards', async () => {
      const wrapper = await mountHomeView();
      await flushPromises();

      const cards = wrapper.findAll('.quick-card');
      expect(cards.length, 'at least five quick entries are expected').toBeGreaterThanOrEqual(5);
    });

    it('TC-HOME-QUICK-002: clicking a quick card navigates to its target route', async () => {
      const wrapper = await mountHomeView();
      await flushPromises();

      const cards = wrapper.findAll('.quick-card');
      await cards[0].trigger('click');
      expect(mockRouterPush, 'first quick card should open device management').toHaveBeenCalledWith('/system/devices');

      await cards[1].trigger('click');
      expect(mockRouterPush, 'second quick card should open the alarm center').toHaveBeenCalledWith('/system/alarms');
    });
  });

  describe('30-second cache', () => {
    it('TC-HOME-CACHE-001: repeated load within 30s reuses cached data', async () => {
      const wrapper = await mountHomeView();
      await flushPromises();
      expect(mockProjectApi.getOverview, 'initial mount fetches once').toHaveBeenCalledTimes(1);

      await (wrapper.vm as any).loadOverviewData();
      await flushPromises();
      expect(mockProjectApi.getOverview, 'cache hit should not refetch').toHaveBeenCalledTimes(1);
    });

    it('TC-HOME-CACHE-002: force reload bypasses the cache', async () => {
      const wrapper = await mountHomeView();
      await flushPromises();

      await (wrapper.vm as any).loadOverviewData(true);
      await flushPromises();
      expect(mockProjectApi.getOverview, 'force reload should refetch').toHaveBeenCalledTimes(2);
    });
  });
});
