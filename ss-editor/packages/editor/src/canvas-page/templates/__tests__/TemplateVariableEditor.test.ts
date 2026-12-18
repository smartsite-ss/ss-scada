// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

vi.mock('@scada-editor/core', async () => {
  // Keep every real export when available; the prebuilt core bundle has
  // unresolved optional dependencies in this test environment, so fall back
  // to the exports this component needs if the actual module cannot load.
  let actual: any = {};
  try {
    actual = await vi.importActual('@scada-editor/core');
  } catch {
    actual = {};
  }
  return {
    ...actual,
    i18n: { global: { t: (key: string) => key } },
  };
});

import TemplateVariableEditor from '../TemplateVariableEditor.vue';

let realDoc: Document;
let realWin: any;

function makeVariable(overrides: Record<string, any> = {}) {
  return {
    key: 'title',
    label: 'Title',
    type: 'text' as const,
    defaultValue: 'Dashboard',
    ...overrides,
  };
}

function mountEditor(variables: any[] = []) {
  return mount(TemplateVariableEditor, {
    props: { modelValue: variables },
    global: { mocks: { $t: (key: string) => key } },
  });
}

function lastEmitted(wrapper: any) {
  const events = wrapper.emitted('update:modelValue');
  expect(events, 'expected an update:modelValue emission').toBeTruthy();
  return events![events!.length - 1][0];
}

describe('TemplateVariableEditor', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the localized title and an empty hint when no variables exist', () => {
    const wrapper = mountEditor();
    expect(wrapper.find('.tve-title').text()).toBe('templateVariable.title');
    expect(wrapper.find('.tve-empty').exists()).toBe(true);
    expect(wrapper.find('.tve-empty').text()).toBe('templateVariable.resolveHint');
    expect(wrapper.findAll('.tve-row')).toHaveLength(0);
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });

  it('renders every provided variable with the expected type options', () => {
    const wrapper = mountEditor([
      makeVariable(),
      makeVariable({ key: 'color', label: 'Color', type: 'color', defaultValue: '#fff' }),
    ]);

    const rows = wrapper.findAll('.tve-row');
    expect(rows, 'two variable rows should be rendered').toHaveLength(2);
    expect((rows[0].find('.tve-key').element as HTMLInputElement).value).toBe('title');
    expect((rows[0].findAll('input')[1].element as HTMLInputElement).value).toBe('Title');
    expect((rows[0].find('select').element as HTMLSelectElement).value).toBe('text');

    const options = rows[0].find('select').findAll('option').map((option) => option.attributes('value'));
    expect(options, 'all supported variable types should be offered').toEqual([
      'text',
      'number',
      'color',
      'bind-tag',
    ]);
    expect(wrapper.find('.tve-empty').exists()).toBe(false);
  });

  it('adds a blank text variable and emits a detached copy of the list', async () => {
    const initial = [makeVariable()];
    const wrapper = mountEditor(initial);

    await wrapper.find('.tve-add').trigger('click');

    const emitted = lastEmitted(wrapper);
    expect(emitted, 'the new row should be included in the emission').toHaveLength(2);
    expect(emitted[1], 'the new variable should use documented defaults').toEqual({
      key: '',
      label: '',
      type: 'text',
      defaultValue: '',
    });
    expect(emitted, 'emission must be a clone, not the reactive array').not.toBe(initial);
    expect(wrapper.findAll('.tve-row')).toHaveLength(2);
  });

  it('emits edited key, label, type and default value for a variable row', async () => {
    const wrapper = mountEditor([makeVariable()]);
    const row = wrapper.find('.tve-row');

    await row.find('.tve-key').setValue('level');
    await row.findAll('input')[1].setValue('Alarm level');
    await row.find('select').setValue('bind-tag');
    await row.findAll('input')[2].setValue('tag-1');

    expect(lastEmitted(wrapper), 'every field edit should update the emitted model').toEqual([
      makeVariable({
        key: 'level',
        label: 'Alarm level',
        type: 'bind-tag',
        defaultValue: 'tag-1',
      }),
    ]);
  });

  it('removes the selected row and emits the remaining variables', async () => {
    const wrapper = mountEditor([
      makeVariable({ key: 'first' }),
      makeVariable({ key: 'second' }),
      makeVariable({ key: 'third' }),
    ]);

    await wrapper.findAll('.tve-del')[1].trigger('click');

    expect(wrapper.findAll('.tve-row'), 'only the clicked row should be removed').toHaveLength(2);
    expect(lastEmitted(wrapper).map((v: any) => v.key)).toEqual(['first', 'third']);
  });

  it('shows the empty hint again after the last variable is removed', async () => {
    const wrapper = mountEditor([makeVariable()]);

    await wrapper.find('.tve-del').trigger('click');

    expect(wrapper.findAll('.tve-row')).toHaveLength(0);
    expect(wrapper.find('.tve-empty').exists()).toBe(true);
    expect(lastEmitted(wrapper)).toEqual([]);
  });
});
