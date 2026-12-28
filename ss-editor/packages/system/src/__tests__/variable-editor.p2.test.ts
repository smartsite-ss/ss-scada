// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { ref } from 'vue';

const t = vi.fn((key: string) => key);
const loadDict = vi.fn();
const getOptions = vi.fn((key: string) =>
  key === 'tagDataType'
    ? [{ value: 'float', label: 'Float' }, { value: 'int', label: 'Integer' }]
    : [{ value: 'process', label: 'Process' }],
);

vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t, locale: ref('en-US') }),
}));

vi.mock('../composables/useDict', () => ({
  useDict: () => ({ loadDict, getOptions }),
}));

async function mountEditor(variables: any[] = []) {
  const mod = await import('../views/templates/components/VariableEditor.vue');
  return mount(mod.default, {
    props: { variables, templateId: 'tpl-1' },
    global: { mocks: { $t: t } },
  });
}

describe('VariableEditor P2 boundary and field-edit branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads dictionaries on mount and shows empty hint with no variables', async () => {
    const wrapper = await mountEditor([]);
    expect(loadDict).toHaveBeenCalledWith('tagDataType', 'en-US');
    expect(loadDict).toHaveBeenCalledWith('variableCategory', 'en-US');
    expect(wrapper.find('.empty-hint').exists()).toBe(true);
    expect(wrapper.find('.btn-success').attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });

  it('adds a variable with a generated guid and default order, then enables save', async () => {
    const wrapper = await mountEditor([]);
    await wrapper.find('.btn-primary').trigger('click');

    expect(wrapper.find('.edit-row').exists()).toBe(true);
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);

    const nameInput = wrapper.find('.inline-input');
    await nameInput.setValue('Temperature');
    await wrapper.find('.btn-icon-save').trigger('click');

    expect(wrapper.find('.btn-success').attributes('disabled')).toBeUndefined();
    await wrapper.find('.btn-success').trigger('click');

    const saved = wrapper.emitted('save')?.[0]?.[0] as any[];
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe('Temperature');
    expect(saved[0].order).toBe(1);
    expect(saved[0].enabled).toBe(true);
    expect(saved[0].guid).toBeTruthy();
    expect(saved[0]._key).toBeUndefined();
    wrapper.unmount();
  });

  it('cancels an edit without changing the row or hasChanges', async () => {
    const wrapper = await mountEditor([
      { guid: 'g1', order: 1, name: 'Pressure', address: '40001', dataType: 'float', enabled: true },
    ]);

    await wrapper.find('.btn-icon').trigger('click');
    await wrapper.find('.inline-input').setValue('Changed');
    await wrapper.find('.btn-icon-cancel').trigger('click');

    expect(wrapper.find('.edit-row').exists()).toBe(false);
    expect(wrapper.find('.name-cell').text()).toBe('Pressure');
    expect(wrapper.find('.btn-success').attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });

  it('edits dataType, scanRate, enabled and category fields', async () => {
    const wrapper = await mountEditor([
      { guid: 'g1', order: 1, name: 'Pressure', address: '40001', dataType: 'int', enabled: true },
    ]);

    await wrapper.find('.btn-icon').trigger('click');
    const selects = wrapper.findAll('.inline-select');
    await selects[0].setValue('float');
    await selects[1].setValue('process');
    await wrapper.find('input[type="number"]').setValue('500');
    await wrapper.find('input[type="checkbox"]').setValue(false);
    await wrapper.find('.btn-icon-save').trigger('click');

    await wrapper.find('.btn-success').trigger('click');
    const saved = wrapper.emitted('save')?.[0]?.[0] as any[];
    expect(saved[0]).toMatchObject({
      dataType: 'float',
      category: 'process',
      scanRate: 500,
      enabled: false,
    });
    wrapper.unmount();
  });

  it('renumbers order sequentially when removing a variable from the middle', async () => {
    const wrapper = await mountEditor([
      { guid: 'g1', order: 1, name: 'V1' },
      { guid: 'g2', order: 2, name: 'V2' },
      { guid: 'g3', order: 3, name: 'V3' },
    ]);

    const deleteButtons = wrapper.findAll('.btn-icon-danger');
    await deleteButtons[1].trigger('click');

    expect(wrapper.findAll('tbody tr')).toHaveLength(2);
    await wrapper.find('.btn-success').trigger('click');
    const saved = wrapper.emitted('save')?.[0]?.[0] as any[];
    expect(saved.map((v) => [v.name, v.order])).toEqual([['V1', 1], ['V3', 2]]);
    wrapper.unmount();
  });

  it('reacts to variables prop updates by resetting editing state and changes', async () => {
    const wrapper = await mountEditor([{ guid: 'g1', name: 'V1' }]);
    await wrapper.find('.btn-icon').trigger('click');
    await wrapper.find('.btn-icon-save').trigger('click');
    expect(wrapper.find('.btn-success').attributes('disabled')).toBeUndefined();

    await wrapper.setProps({ variables: [{ guid: 'g2', name: 'V2' }] });
    expect(wrapper.find('.edit-row').exists()).toBe(false);
    expect(wrapper.find('.btn-success').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.name-cell').text()).toBe('V2');
    wrapper.unmount();
  });

  it('handles null variables prop without throwing', async () => {
    const wrapper = await mountEditor([]);
    await wrapper.setProps({ variables: null });
    expect(wrapper.find('.empty-hint').exists()).toBe(true);
    wrapper.unmount();
  });
});
