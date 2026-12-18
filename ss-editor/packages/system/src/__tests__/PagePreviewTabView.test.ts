// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { reactive, nextTick } from 'vue';
import { setActivePinia, createPinia } from 'pinia';

// ======================== Mock i18n ========================
const t = vi.fn((key: string) => key);
vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
}));

// ======================== Mock vue-router ========================
const routeHolder = vi.hoisted(() => ({ current: {} as any }));
vi.mock('vue-router', () => ({
  useRoute: () => routeHolder.current,
}));

function setRoute(pageName: string | undefined, projectId?: string, group?: string) {
  const query: Record<string, string> = {};
  if (projectId) query.projectId = projectId;
  if (group) query.group = group;
  const fullPath = `/system/page-preview/${encodeURIComponent(pageName || '')}?${new URLSearchParams(query).toString()}`;
  if (!routeHolder.current || Object.keys(routeHolder.current).length === 0) {
    routeHolder.current = reactive({ fullPath, params: { pageName }, query });
    return;
  }
  // Mutate in place: the component captures the route object at setup time.
  routeHolder.current.fullPath = fullPath;
  routeHolder.current.params = { pageName };
  routeHolder.current.query = query;
}

async function mountPreview() {
  const mod = await import('../views/projects/PagePreviewTabView.vue');
  return mount(mod.default, {
    global: { mocks: { $t: t } },
  });
}

describe('PagePreviewTabView', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    setRoute('overview', 'proj-1');
  });

  describe('buildPreviewUrl', () => {
    it('TC-PREVIEW-URL-001: builds a URL from project and page params', async () => {
      const wrapper = await mountPreview();

      expect((wrapper.vm as any).buildPreviewUrl('proj-1', 'overview'), 'basic preview URL mismatch')
        .toBe('/preview?projectId=proj-1&pageName=overview');
    });

    it('TC-PREVIEW-URL-002: appends the optional group parameter', async () => {
      const wrapper = await mountPreview();

      expect((wrapper.vm as any).buildPreviewUrl('proj-1', 'main screen', 'group-a'),
        'group should be encoded into the preview URL')
        .toBe('/preview?projectId=proj-1&pageName=main+screen&group=group-a');
    });
  });

  describe('route watch', () => {
    it('TC-PREVIEW-ROUTE-001: renders the iframe for a fully parameterised route', async () => {
      const wrapper = await mountPreview();
      await flushPromises();

      const iframe = wrapper.find('.preview-iframe');
      expect(iframe.exists(), 'preview iframe should exist').toBe(true);
      expect(iframe.attributes('src'), 'iframe src should reflect the route params')
        .toBe('/preview?projectId=proj-1&pageName=overview');
    });

    it('TC-PREVIEW-ROUTE-002: updates iframe src when the route changes', async () => {
      const wrapper = await mountPreview();
      await flushPromises();

      setRoute('details', 'proj-2', 'pumps');
      await nextTick();
      await flushPromises();

      expect(wrapper.find('.preview-iframe').attributes('src'), 'iframe should follow the new route')
        .toBe('/preview?projectId=proj-2&pageName=details&group=pumps');
    });

    it('TC-PREVIEW-ROUTE-003: keeps the last iframe src when query params disappear', async () => {
      const wrapper = await mountPreview();
      await flushPromises();
      const previousSrc = wrapper.find('.preview-iframe').attributes('src');

      setRoute('details');
      await nextTick();
      await flushPromises();

      expect(wrapper.find('.preview-iframe').attributes('src'),
        'tab switch keeps the existing iframe alive').toBe(previousSrc);
    });

    it('TC-PREVIEW-ROUTE-004: decodes the page name from route params', async () => {
      setRoute('main screen', 'proj-1');
      const wrapper = await mountPreview();
      await flushPromises();

      expect(wrapper.find('.preview-iframe').attributes('src'), 'page name should be URL encoded')
        .toBe('/preview?projectId=proj-1&pageName=main+screen');
    });
  });

  describe('error state', () => {
    it('TC-PREVIEW-ERR-001: shows the error placeholder when no params are present', async () => {
      setRoute(undefined);
      const wrapper = await mountPreview();
      await flushPromises();

      expect(wrapper.find('.preview-iframe').exists(), 'no iframe without params').toBe(false);
      const error = wrapper.find('.preview-error');
      expect(error.exists(), 'error placeholder should be rendered').toBe(true);
      expect(error.text(), 'error text should be the i18n key').toBe('system.pageManagement.noPreviewParams');
    });
  });
});
