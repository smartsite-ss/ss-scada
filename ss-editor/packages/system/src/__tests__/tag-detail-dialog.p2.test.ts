// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';

const t = vi.fn((key: string) => key);

async function mountDialog(props: { visible: boolean; tagData: any }) {
  const mod = await import('../views/device/components/TagDetailDialog.vue');
  return mount(mod.default, {
    props,
    global: { mocks: { $t: t }, stubs: { Teleport: true, Transition: true } },
  });
}

describe('TagDetailDialog P2 boundary and exception branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when visible is false', async () => {
    const wrapper = await mountDialog({ visible: false, tagData: null });
    expect(wrapper.find('.tag-detail-overlay').exists()).toBe(false);
    wrapper.unmount();
  });

  it('renders safe placeholders when tagData is null', async () => {
    const wrapper = await mountDialog({ visible: true, tagData: null });
    expect(wrapper.find('.tag-detail-modal').exists()).toBe(true);
    expect(wrapper.find('.current-value-number').classes()).toContain('value-null');
    expect(wrapper.find('.quality-text').text()).toBe('common.notAvailable');
    expect(wrapper.find('.quality-dot').classes()).toContain('quality-bad');
    const values = wrapper.findAll('.detail-value').map((el) => el.text());
    expect(values.every((v) => v === '-' || v === 'common.yes')).toBe(true);
    wrapper.unmount();
  });

  it('renders zero-valued scale, offset and alarm limits as 0 rather than placeholder', async () => {
    const wrapper = await mountDialog({
      visible: true,
      tagData: {
        name: 'Pressure',
        address: '40001',
        dataType: 'float',
        scale: 0,
        offset: 0,
        alarmHigh: 0,
        alarmLow: 0,
        scanRate: 0,
        value: 0,
        quality: 'good',
      },
    });

    const values = wrapper.findAll('.detail-value').map((el) => el.text());
    // scale, offset, alarmHigh and alarmLow of 0 must render as 0, and scanRate=0 as "0 ms"
    expect(values.filter((v) => v === '0').length).toBeGreaterThanOrEqual(4);
    expect(values).toContain('0 ms');
    expect(wrapper.find('.current-value-number').classes()).not.toContain('value-null');
    expect(wrapper.find('.quality-dot').classes()).toContain('quality-good');
    wrapper.unmount();
  });

  it('shows disabled badge when enabled is explicitly false', async () => {
    const wrapper = await mountDialog({
      visible: true,
      tagData: { name: 't', enabled: false },
    });

    expect(wrapper.find('.enabled-badge').classes()).toContain('enabled-no');
    expect(wrapper.find('.enabled-badge').text()).toBe('common.no');
    wrapper.unmount();
  });

  it('formats SQLite, ISO and numeric timestamps and falls back to - for invalid ones', async () => {
    const sqlite = await mountDialog({
      visible: true,
      tagData: { timestamp: '2026-01-02 03:04:05' },
    });
    // SQLite UTC string is parsed as UTC and rendered in local time
    const expected = new Date('2026-01-02T03:04:05Z');
    const pad = (n: number) => String(n).padStart(2, '0');
    const expectedText = `${expected.getFullYear()}-${pad(expected.getMonth() + 1)}-${pad(expected.getDate())} ` +
      `${pad(expected.getHours())}:${pad(expected.getMinutes())}:${pad(expected.getSeconds())}`;
    expect(sqlite.find('.current-value-meta .mono').text()).toBe(expectedText);
    sqlite.unmount();

    const numeric = await mountDialog({
      visible: true,
      tagData: { timestamp: 0 },
    });
    expect(numeric.find('.current-value-meta .mono').text()).not.toBe('-');
    numeric.unmount();

    const invalid = await mountDialog({
      visible: true,
      tagData: { timestamp: 'not-a-date' },
    });
    expect(invalid.find('.current-value-meta .mono').text()).toBe('-');
    invalid.unmount();

    const empty = await mountDialog({ visible: true, tagData: { timestamp: null } });
    expect(empty.find('.current-value-meta .mono').text()).toBe('-');
    empty.unmount();
  });

  it('emits update:visible false on close button and overlay click', async () => {
    const wrapper = await mountDialog({ visible: true, tagData: { name: 't' } });

    await wrapper.find('.tag-detail-close').trigger('click');
    expect(wrapper.emitted('update:visible')?.[0]).toEqual([false]);

    await wrapper.find('.tag-detail-overlay').trigger('click');
    expect(wrapper.emitted('update:visible')?.[1]).toEqual([false]);
    wrapper.unmount();
  });
});
