// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

const t = vi.fn((key: string) => key);
const resolve = vi.fn((path: string) => ({ href: path }));
const windowOpen = vi.fn();

const mockTemplateStore = {
  systemTemplates: [] as any[],
  loadSystemTemplates: vi.fn().mockResolvedValue(undefined),
  deleteTemplate: vi.fn().mockResolvedValue(true),
};

vi.mock('vue-router', () => ({
  useRouter: () => ({ resolve }),
}));

vi.mock('@scada-editor/core', () => ({
  useTemplateStore: () => mockTemplateStore,
  useI18n: () => ({ t }),
}));

async function mountAdmin() {
  const mod = await import('../views/templates/CanvasTemplateAdmin.vue');
  return mount(mod.default, { global: { mocks: { $t: t } } });
}

const builtinTpl = {
  id: 'tpl-builtin',
  name: 'Built-in',
  category: 'industrial',
  source: 'builtin',
  pageConfig: { width: 1920, height: 1080 },
  graphics: [{ id: 'g1' }],
};

const customTpl = {
  id: 'tpl-custom',
  name: 'Custom',
  category: 'energy',
  source: 'custom',
  pageConfig: { width: 1280, height: 720 },
  graphics: [],
};

describe('CanvasTemplateAdmin P2 built-in protection, deletion and edit branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTemplateStore.systemTemplates = [builtinTpl, customTpl];
    mockTemplateStore.loadSystemTemplates.mockResolvedValue(undefined);
    mockTemplateStore.deleteTemplate.mockResolvedValue(true);
    window.open = windowOpen;
    window.confirm = vi.fn(() => true);
  });

  it('loads system templates on mount and renders rows with size and graphic count', async () => {
    const wrapper = await mountAdmin();
    await flushPromises();

    expect(mockTemplateStore.loadSystemTemplates).toHaveBeenCalledTimes(1);
    expect(wrapper.findAll('tbody tr')).toHaveLength(2);
    expect(wrapper.findAll('tbody .col-size')[0].text()).toBe('1920 x 1080');
    expect(wrapper.findAll('tbody .col-graphics')[0].text()).toBe('1');
    expect(wrapper.findAll('tbody .col-graphics')[1].text()).toBe('0');
    expect(wrapper.find('.admin-loading').exists()).toBe(false);
    wrapper.unmount();
  });

  it('renders empty state when no templates are available', async () => {
    mockTemplateStore.systemTemplates = [];
    const wrapper = await mountAdmin();
    await flushPromises();

    expect(wrapper.find('.admin-empty').exists()).toBe(true);
    expect(wrapper.find('.admin-table').exists()).toBe(false);
    wrapper.unmount();
  });

  it('disables delete for built-in templates and does not call deleteTemplate', async () => {
    const wrapper = await mountAdmin();
    await flushPromises();

    const builtinDelete = wrapper.findAll('.action-btn-danger')[0];
    expect(builtinDelete.attributes('disabled')).toBeDefined();
    await builtinDelete.trigger('click');
    expect(mockTemplateStore.deleteTemplate).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('deletes a custom template after confirmation and refreshes the list', async () => {
    mockTemplateStore.systemTemplates = [customTpl];
    const wrapper = await mountAdmin();
    await flushPromises();

    await wrapper.find('.action-btn-danger').trigger('click');
    await flushPromises();

    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(mockTemplateStore.deleteTemplate).toHaveBeenCalledWith('tpl-custom');
    wrapper.unmount();
  });

  it('skips deletion when the confirm dialog is cancelled', async () => {
    window.confirm = vi.fn(() => false);
    const wrapper = await mountAdmin();
    await flushPromises();

    await wrapper.find('.action-btn-danger').trigger('click');
    expect(mockTemplateStore.deleteTemplate).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('opens the editor template route in a new tab', async () => {
    const wrapper = await mountAdmin();
    await flushPromises();

    await wrapper.find('.action-btn-edit').trigger('click');

    expect(resolve).toHaveBeenCalledWith('/editor/template/tpl-builtin');
    expect(windowOpen).toHaveBeenCalledWith('/editor/template/tpl-builtin', '_blank');
    wrapper.unmount();
  });
});
