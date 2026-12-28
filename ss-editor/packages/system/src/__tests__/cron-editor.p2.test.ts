// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';

const t = vi.fn((key: string, params?: any) => (params ? `${key}:${JSON.stringify(params)}` : key));

vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t }),
}));

async function mountCron(modelValue = '0 9 * * *') {
  const mod = await import('../components/script/panels/CronEditor.vue');
  return mount(mod.default, {
    props: { modelValue },
    global: { mocks: { $t: t } },
  });
}

describe('CronEditor P2 validation, preset and description branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders all 10 presets and 5 quick-select buttons', async () => {
    const wrapper = await mountCron();
    expect(wrapper.findAll('.preset-item')).toHaveLength(10);
    expect(wrapper.findAll('.quick-btn')).toHaveLength(5);
    wrapper.unmount();
  });

  it('emits the chosen preset cron expression', async () => {
    const wrapper = await mountCron('0 9 * * *');
    await wrapper.findAll('.preset-item')[7].trigger('click');

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['0 9 * * 1-5']);
    expect(wrapper.find('.cron-error').exists()).toBe(false);
    wrapper.unmount();
  });

  it('builds cron from custom field selectors', async () => {
    const wrapper = await mountCron('* * * * *');
    await wrapper.findAll('.cron-tab')[1].trigger('click');

    const selects = wrapper.findAll('.cron-select');
    await selects[0].setValue('*/15');
    await selects[1].setValue('9');
    await selects[4].setValue('1-5');

    const lastEmit = wrapper.emitted('update:modelValue')?.at(-1)?.[0];
    expect(lastEmit).toBe('*/15 9 * * 1-5');
    wrapper.unmount();
  });

  it('rejects expressions with fewer or more than 5 segments', async () => {
    const wrapper = await mountCron('0 9 * * *');
    await wrapper.findAll('.cron-tab')[1].trigger('click');

    const input = wrapper.find('.cron-input');
    await input.setValue('0 9 * *');
    expect(wrapper.find('.cron-error').text()).toBe('cron.validation.invalidFieldCount');
    expect(input.classes()).toContain('invalid');
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toBe('0 9 * *');

    await input.setValue('0 9 * * * *');
    expect(wrapper.find('.cron-error').text()).toBe('cron.validation.invalidFieldCount');
    wrapper.unmount();
  });

  it('rejects illegal characters in cron segments', async () => {
    const wrapper = await mountCron('0 9 * * *');
    await wrapper.findAll('.cron-tab')[1].trigger('click');

    await wrapper.find('.cron-input').setValue('0 9 * * MON');
    expect(wrapper.find('.cron-error').text()).toBe('cron.validation.invalidChars');
    wrapper.unmount();
  });

  it('accepts valid comma, range and step expressions and clears validation error', async () => {
    const wrapper = await mountCron('0 9 * * *');
    await wrapper.findAll('.cron-tab')[1].trigger('click');

    const input = wrapper.find('.cron-input');
    await input.setValue('0,30 9-17 */2 * 1-5');
    expect(wrapper.find('.cron-error').exists()).toBe(false);
    expect(input.classes()).not.toContain('invalid');
    expect(wrapper.find('.preview-time').text()).not.toBe('—');
    wrapper.unmount();
  });

  it('trims surrounding whitespace on cron input', async () => {
    const wrapper = await mountCron('0 9 * * *');
    await wrapper.findAll('.cron-tab')[1].trigger('click');

    await wrapper.find('.cron-input').setValue('  0 0 * * *  ');
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toBe('0 0 * * *');
    wrapper.unmount();
  });

  it('describes invalid, step, daily, weekly range and weekly list expressions', async () => {
    const invalid = await mountCron('0 9 *');
    expect(invalid.find('.preview-desc').text()).toBe('cron.description.invalid');
    await invalid.setProps({ modelValue: '* * * * *' });
    expect(invalid.find('.preview-desc').text()).toBe('cron.description.everyMinute');
    await invalid.setProps({ modelValue: '*/10 * * * *' });
    expect(invalid.find('.preview-desc').text()).toBe('cron.description.everyStepMin:{"step":"10"}');
    await invalid.setProps({ modelValue: '30 8 * * *' });
    expect(invalid.find('.preview-desc').text()).toBe('cron.description.daily:{"time":"8:30"}');
    await invalid.setProps({ modelValue: '0 9 * * 1-5' });
    expect(invalid.find('.preview-desc').text()).toContain('cron.description.weeklyRange');
    await invalid.setProps({ modelValue: '0 9 * * 0,6' });
    expect(invalid.find('.preview-desc').text()).toContain('cron.description.weeklyDays');
    await invalid.setProps({ modelValue: '0 9 1 * *' });
    expect(invalid.find('.preview-desc').text()).toContain('cron.description.monthly');
    invalid.unmount();
  });

  it('shows next run placeholder for an impossible schedule', async () => {
    const wrapper = await mountCron('0 0 31 2 *');
    expect(wrapper.find('.preview-time').text()).not.toBe('');
    wrapper.unmount();
  });
});
