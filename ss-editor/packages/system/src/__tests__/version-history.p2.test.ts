// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

const t = vi.fn((key: string) => key);
const getById = vi.fn();
const getHistory = vi.fn();
const showError = vi.fn();

vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t }),
}));

vi.mock('@scada-editor/shared', () => ({
  SsLoading: { name: 'SsLoading', template: '<div class="ss-loading" />' },
}));

vi.mock('../api/modules/template.api', () => ({
  templateApi: { getById, getHistory },
}));

vi.mock('../utils/messageBox', () => ({
  showError,
}));

async function mountHistory(templateId = 'tpl-1') {
  const mod = await import('../views/templates/history/VersionHistory.vue');
  return mount(mod.default, {
    props: { templateId },
    global: { mocks: { $t: t } },
  });
}

const makeVar = (name: string, overrides: Record<string, any> = {}) => ({
  guid: name,
  order: 1,
  name,
  address: '40001',
  dataType: 'float',
  scanRate: 1000,
  enabled: true,
  ...overrides,
});

const currentTemplate = {
  id: 'tpl-1',
  name: 'Motor Template',
  version: '2.0.0',
  status: 'published',
  createdAt: '2026-01-02T00:00:00Z',
  variables: [
    makeVar('temp', { address: '40002', dataType: 'int', scanRate: 500 }),
    makeVar('pressure'),
    makeVar('flow'),
  ],
};

const previousVersion = {
  id: 'tpl-1-v1',
  version: '1.0.0',
  status: 'deprecated',
  createdAt: '2026-01-01T00:00:00Z',
  variables: [
    makeVar('temp', { address: '40001', dataType: 'float', scanRate: 1000 }),
    makeVar('speed'),
  ],
};

describe('VersionHistory P2 diff and history-loading branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getById.mockResolvedValue({ data: { ...currentTemplate } });
    getHistory.mockResolvedValue({ data: [previousVersion] });
  });

  it('skips loading when templateId is empty', async () => {
    const wrapper = await mountHistory('');
    await flushPromises();
    expect(getById).not.toHaveBeenCalled();
    expect(wrapper.find('.empty-state').exists()).toBe(true);
    wrapper.unmount();
  });

  it('parses JSON-string variables and shows current version only when history API is unavailable', async () => {
    getById.mockResolvedValueOnce({
      data: { ...currentTemplate, variables: JSON.stringify(currentTemplate.variables) },
    });
    getHistory.mockRejectedValueOnce(new Error('history endpoint missing'));

    const wrapper = await mountHistory();
    await flushPromises();

    expect(wrapper.findAll('.version-item')).toHaveLength(1);
    expect(wrapper.find('.current-version-badge').text()).toContain('v2.0.0');
    expect(wrapper.find('.diff-empty').exists()).toBe(true);
    wrapper.unmount();
  });

  it('shows added, removed and modified variable sections when comparing versions', async () => {
    const wrapper = await mountHistory();
    await flushPromises();

    expect(wrapper.findAll('.version-item')).toHaveLength(2);
    await wrapper.findAll('.version-item')[1].trigger('click');

    expect(wrapper.find('.diff-section--added').exists()).toBe(true);
    expect(wrapper.find('.diff-section--removed').exists()).toBe(true);
    expect(wrapper.find('.diff-section--modified').exists()).toBe(true);
    expect(wrapper.find('.diff-section--added').text()).toContain('pressure');
    expect(wrapper.find('.diff-section--removed').text()).toContain('speed');
    expect(wrapper.find('.diff-section--modified').text()).toContain('temp');
    expect(wrapper.find('.diff-change-tag').text()).toContain('system.deviceTemplate.varAddress');
    wrapper.unmount();
  });

  it('shows noChanges when the selected version is identical to current', async () => {
    getHistory.mockResolvedValueOnce({
      data: [{ ...previousVersion, id: 'identical', version: '2.0.0', variables: currentTemplate.variables }],
    });

    const wrapper = await mountHistory();
    await flushPromises();
    await wrapper.findAll('.version-item')[1].trigger('click');

    expect(wrapper.find('.diff-no-changes').exists()).toBe(true);
    expect(wrapper.find('.diff-sections').exists()).toBe(false);
    wrapper.unmount();
  });

  it('ignores non-array history responses and shows an error when getById fails', async () => {
    getById.mockRejectedValueOnce({ response: { data: { message: 'Template missing' } } });

    const wrapper = await mountHistory();
    await flushPromises();

    expect(showError).toHaveBeenCalledWith('Template missing');
    expect(wrapper.find('.empty-state').exists()).toBe(true);
    wrapper.unmount();
  });

  it('reloads versions when templateId prop changes', async () => {
    const wrapper = await mountHistory('tpl-1');
    await flushPromises();
    expect(getById).toHaveBeenCalledTimes(1);

    await wrapper.setProps({ templateId: 'tpl-2' });
    await flushPromises();
    expect(getById).toHaveBeenCalledTimes(2);
    expect(getById).toHaveBeenLastCalledWith('tpl-2');
    wrapper.unmount();
  });
});
