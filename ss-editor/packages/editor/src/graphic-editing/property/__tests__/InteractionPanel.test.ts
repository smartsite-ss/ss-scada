// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { reactive } from 'vue';
import { shallowMount } from '@vue/test-utils';
import InteractionPanel from '../InteractionPanel.vue';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

const { mockOpenScript } = vi.hoisted(() => ({
  mockOpenScript: vi.fn(),
}));

vi.mock('../../../components/script/useScriptDrawer', () => ({
  useScriptDrawer: () => ({ openScript: (...args: any[]) => mockOpenScript(...args) }),
}));

let realDoc: Document;
let realWin: any;
let uuidCounter = 0;

function makeEvent(overrides: Record<string, any> = {}) {
  return {
    id: 'event-1',
    eventType: 'click',
    actions: [],
    ...overrides,
  };
}

function makeAction(overrides: Record<string, any> = {}) {
  return {
    id: 'action-1',
    actionType: 'show',
    target: 'g2',
    value: '',
    conditions: [],
    ...overrides,
  };
}

function makeProperties(events: any[] = []) {
  return reactive({ config: { id: 'g1' }, events });
}

function mountPanel(properties: any) {
  return shallowMount(InteractionPanel, {
    props: { graphicProperties: properties },
    global: { mocks: { $t: (key: string) => key } },
  });
}

describe('InteractionPanel', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    uuidCounter = 0;
    vi.stubGlobal('crypto', { randomUUID: () => `uuid-${++uuidCounter}` });
    mockOpenScript.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the events header and an add-event button with no events', () => {
    const wrapper = mountPanel(makeProperties());
    expect(wrapper.find('.interaction-header').text()).toContain('propertyPanel.events');
    expect(wrapper.find('.btn-add-event').exists()).toBe(true);
    expect(wrapper.findAll('.event-card')).toHaveLength(0);
  });

  it('adds a click event and emits an update', async () => {
    const properties = makeProperties();
    const wrapper = mountPanel(properties);
    await wrapper.find('.btn-add-event').trigger('click');

    expect(properties.events).toHaveLength(1);
    expect(properties.events[0].eventType).toBe('click');
    expect(properties.events[0].actions).toEqual([]);
    expect(wrapper.emitted('updateGraphicProperties')).toHaveLength(1);
  });

  it('renders event, action and condition cards from properties', () => {
    const properties = makeProperties([makeEvent({
      actions: [makeAction({ conditions: [{ id: 'c1', field: 'dataSource.value', operator: 'greaterThan', value: '80' }] })],
    })]);
    const wrapper = mountPanel(properties);

    expect(wrapper.findAll('.event-card')).toHaveLength(1);
    expect(wrapper.findAll('.action-card')).toHaveLength(1);
    expect(wrapper.findAll('.condition-card')).toHaveLength(1);
    expect(wrapper.find('.event-type-select').element.value).toBe('click');
  });

  it('removes an event and emits an update', async () => {
    const properties = makeProperties([makeEvent(), makeEvent({ id: 'event-2' })]);
    const wrapper = mountPanel(properties);
    await wrapper.find('.btn-delete').trigger('click');
    expect(properties.events).toHaveLength(1);
    expect(properties.events[0].id).toBe('event-2');
    expect(wrapper.emitted('updateGraphicProperties')).toHaveLength(1);
  });

  it('adds a default show action to an event', async () => {
    const properties = makeProperties([makeEvent()]);
    const wrapper = mountPanel(properties);
    await wrapper.find('.btn-add').trigger('click');

    expect(properties.events[0].actions).toHaveLength(1);
    expect(properties.events[0].actions[0]).toMatchObject({
      id: 'uuid-1', actionType: 'show', target: '', value: '', conditions: [],
    });
    expect(wrapper.emitted('updateGraphicProperties')).toHaveLength(1);
  });

  it('removes an action from an event', async () => {
    const properties = makeProperties([makeEvent({ actions: [makeAction(), makeAction({ id: 'action-2' })] })]);
    const wrapper = mountPanel(properties);
    await wrapper.find('.btn-delete-sm').trigger('click');
    expect(properties.events[0].actions).toHaveLength(1);
    expect(properties.events[0].actions[0].id).toBe('action-2');
  });

  it('adds and removes conditions on an action', async () => {
    const properties = makeProperties([makeEvent({ actions: [makeAction()] })]);
    const wrapper = mountPanel(properties);

    await wrapper.find('.conditions-section .btn-add').trigger('click');
    expect(properties.events[0].actions[0].conditions).toHaveLength(1);
    expect(properties.events[0].actions[0].conditions[0]).toMatchObject({
      id: 'uuid-1', field: '', operator: 'equal', value: '',
    });

    await wrapper.find('.condition-card .btn-delete-sm').trigger('click');
    expect(properties.events[0].actions[0].conditions).toHaveLength(0);
  });

  it('clears unrelated fields when the action type changes', async () => {
    const properties = makeProperties([makeEvent({ actions: [makeAction({ target: 'old', value: 'old-value' })] })]);
    const wrapper = mountPanel(properties);
    const select = wrapper.find('.action-type-select');

    await select.setValue('api');
    expect(properties.events[0].actions[0]).toMatchObject({ target: '', value: {} });

    await select.setValue('script');
    expect(properties.events[0].actions[0]).toMatchObject({ target: 'setProperty', value: {} });

    await select.setValue('customScript');
    expect(properties.events[0].actions[0]).toMatchObject({ target: '', value: '', script: '' });
    expect(wrapper.emitted('updateGraphicProperties')?.length).toBeGreaterThanOrEqual(3);
  });

  it('renders target and value inputs only for action types that need them', () => {
    const showProperties = makeProperties([makeEvent({ actions: [makeAction({ actionType: 'show' })] })]);
    const alertProperties = makeProperties([makeEvent({ actions: [makeAction({ actionType: 'alert' })] })]);

    const showWrapper = mountPanel(showProperties);
    expect(showWrapper.find('input[placeholder="图元ID"]').exists()).toBe(true);
    expect(showWrapper.find('input[placeholder="#FF0000"]').exists()).toBe(false);

    const alertWrapper = mountPanel(alertProperties);
    expect(alertWrapper.find('input[placeholder="提示信息"]').exists()).toBe(true);
    expect(alertWrapper.find('input[placeholder="图元ID"]').exists()).toBe(false);
  });

  it('shows script parameters formatted as JSON', () => {
    const properties = makeProperties([makeEvent({ actions: [makeAction({
      actionType: 'api', target: '/api/control', value: { command: 'start' },
    })] })]);
    const wrapper = mountPanel(properties);
    expect(wrapper.find('textarea').element.value).toBe('{\n  "command": "start"\n}');
  });

  it('opens the script drawer and writes back the edited script', async () => {
    const properties = makeProperties([makeEvent({ actions: [makeAction({
      actionType: 'customScript', script: 'return true;',
    })] })]);
    const wrapper = mountPanel(properties);

    await wrapper.find('.btn-open-drawer').trigger('click');
    expect(mockOpenScript).toHaveBeenCalledTimes(1);
    const [tab, onSave] = mockOpenScript.mock.calls[0];
    expect(tab).toMatchObject({
      id: 'interaction-g1-event-1-action-1',
      title: 'click → customScript',
      mode: 'interaction',
      script: 'return true;',
    });

    onSave('return false;');
    expect(properties.events[0].actions[0].script).toBe('return false;');
  });

  it('truncates long script previews', () => {
    const properties = makeProperties([makeEvent({ actions: [makeAction({
      actionType: 'customScript', script: 'line1\nline2\nline3\nline4',
    })] })]);
    const wrapper = mountPanel(properties);
    expect(wrapper.find('.script-preview-code').text()).toBe('line1\nline2\nline3\n...');
  });
});
