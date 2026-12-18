// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { shallowMount } from '@vue/test-utils';
import { nextTick } from 'vue';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

vi.mock('@scada-editor/core', async () => {
  // Spread the real core exports where possible; the prebuilt bundle cannot be
  // fully resolved in this environment, so only the used exports are restored.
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

vi.mock('@monaco-editor/loader', () => ({
  default: { config: vi.fn(), init: vi.fn().mockResolvedValue({}) },
}));

import ScriptDrawer from '../ScriptDrawer.vue';
import { useScriptDrawer, type ScriptDrawerTab } from '../useScriptDrawer';

let realDoc: Document;
let realWin: any;

function makeTab(overrides: Partial<Omit<ScriptDrawerTab, 'dirty'>> = {}): Omit<ScriptDrawerTab, 'dirty'> {
  return {
    id: 'tab-timer',
    title: 'Timer Script',
    script: 'api.log("info", "hello")',
    mode: 'timer',
    source: { type: 'timer', sourceId: 'timer-1' },
    ...overrides,
  };
}

function mountDrawer() {
  return shallowMount(ScriptDrawer, {
    global: { mocks: { $t: (key: string) => key } },
  });
}

function editorStub(wrapper: any) {
  const stub = wrapper.findComponent({ name: 'ScriptEditor' });
  expect(stub.exists(), 'an editor pane should be rendered for the active tab').toBe(true);
  return stub;
}

describe('ScriptDrawer', () => {
  const drawer = useScriptDrawer();

  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    drawer.closeAll();
    drawer.setHeight(280);
  });

  afterEach(() => {
    drawer.closeAll();
    vi.unstubAllGlobals();
  });

  it('renders nothing while the drawer is hidden', () => {
    const wrapper = mountDrawer();
    expect(wrapper.find('.script-drawer').exists()).toBe(false);
    expect(wrapper.find('.tab-item').exists()).toBe(false);
  });

  it('opens a tab with the height, mode and placeholder derived from its state', () => {
    drawer.openScript(makeTab());
    const wrapper = mountDrawer();

    const root = wrapper.find('.script-drawer');
    expect(root.exists(), 'opening a script makes the drawer visible').toBe(true);
    expect(root.attributes('style'), 'drawer height is rendered in pixels').toContain('280px');

    const tab = wrapper.find('.tab-item');
    expect(tab.classes(), 'the opened tab is active').toContain('active');
    expect(tab.find('.tab-title').text()).toBe('Timer Script');
    expect(tab.find('.tab-icon').text(), 'timer tabs use the timer icon').toBe('⏱');

    const stub = editorStub(wrapper);
    expect(stub.props('mode')).toBe('timer');
    expect(stub.props('modelValue')).toBe('api.log("info", "hello")');
    expect(stub.props('height')).toBe('232px');
    expect(stub.props('showToolbar')).toBe(true);
    expect(stub.props('showDebugPanel')).toBe(true);
    expect(stub.props('showApiPanel')).toBe(false);
    expect(stub.props('placeholder')).toContain('system.scriptEditor.drawer.scriptPlaceholder');
  });

  it('falls back to timer mode and a document icon for an unsupported mode', () => {
    drawer.openScript(makeTab({ id: 'tab-invalid', mode: 'unknown' as any }));
    const wrapper = mountDrawer();

    expect(wrapper.find('.tab-icon').text(), 'unknown modes fall back to the document icon').toBe('📄');
    expect(editorStub(wrapper).props('mode'), 'unknown modes fall back to timer').toBe('timer');
  });

  it('switches the visible editor when another tab is clicked', async () => {
    drawer.openScript(makeTab());
    drawer.openScript(makeTab({ id: 'tab-driver', title: 'Driver Script', mode: 'driver', script: 'readTag()' }));
    const wrapper = mountDrawer();

    expect(wrapper.findAll('.tab-item')).toHaveLength(2);
    expect(editorStub(wrapper).props('modelValue')).toBe('readTag()');

    await wrapper.findAll('.tab-item')[0].trigger('click');

    expect(editorStub(wrapper).props('modelValue'), 'clicking a tab activates its editor').toBe(
      'api.log("info", "hello")',
    );
    expect(wrapper.findAll('.tab-item')[0].classes()).toContain('active');
  });

  it('marks a tab dirty on script updates and clean on save, notifying the source', async () => {
    const onUpdate = vi.fn();
    drawer.openScript(makeTab(), onUpdate);
    const wrapper = mountDrawer();

    await editorStub(wrapper).vm.$emit('update:modelValue', 'changed script');
    expect(wrapper.find('.tab-dirty').exists(), 'editing marks the tab dirty').toBe(true);
    expect(drawer.drawerState.tabs[0].script).toBe('changed script');
    expect(onUpdate).toHaveBeenCalledWith('changed script');

    await editorStub(wrapper).vm.$emit('save', 'saved script');
    expect(wrapper.find('.tab-dirty').exists(), 'saving clears the dirty marker').toBe(false);
    expect(drawer.drawerState.tabs[0].script).toBe('saved script');
    expect(onUpdate).toHaveBeenLastCalledWith('saved script');
  });

  it('closes tabs, activates a neighbour and hides the drawer when the last tab closes', async () => {
    drawer.openScript(makeTab());
    drawer.openScript(makeTab({ id: 'tab-driver', title: 'Driver Script', mode: 'driver' }));
    const wrapper = mountDrawer();

    await wrapper.findAll('.tab-close')[0].trigger('click');

    expect(drawer.drawerState.tabs.map((tab) => tab.id)).toEqual(['tab-driver']);
    expect(drawer.drawerState.activeTabId, 'the remaining tab becomes active').toBe('tab-driver');
    expect(wrapper.find('.script-drawer').exists()).toBe(true);

    await wrapper.find('.tab-close').trigger('click');
    expect(drawer.drawerState.visible, 'closing the last tab hides the drawer').toBe(false);
    expect(drawer.drawerState.activeTabId).toBeNull();
    expect(wrapper.find('.script-drawer').exists()).toBe(false);
  });

  it('collapses the drawer from the header action', async () => {
    drawer.openScript(makeTab());
    const wrapper = mountDrawer();

    await wrapper.find('.drawer-btn').trigger('click');

    expect(drawer.drawerState.visible, 'collapse action only hides the drawer').toBe(false);
    expect(drawer.drawerState.tabs, 'collapse keeps the open tabs').toHaveLength(1);
    expect(wrapper.find('.script-drawer').exists()).toBe(false);
  });

  it('resizes the drawer with clamped height and restores the cursor on mouseup', async () => {
    drawer.openScript(makeTab());
    const wrapper = mountDrawer();

    await wrapper.find('.drawer-resize-handle').trigger('mousedown', { clientY: 100 });
    expect(realDoc.body.style.cursor).toBe('row-resize');
    expect(realDoc.body.style.userSelect).toBe('none');

    realDoc.dispatchEvent(new realWin.MouseEvent('mousemove', { clientY: 50 }));
    expect(drawer.drawerState.height, 'dragging up grows the drawer').toBe(330);
    await nextTick();
    expect(editorStub(wrapper).props('height')).toBe('282px');

    realDoc.dispatchEvent(new realWin.MouseEvent('mousemove', { clientY: -1000 }));
    expect(drawer.drawerState.height, 'height is clamped to the configured maximum').toBe(600);

    realDoc.dispatchEvent(new realWin.MouseEvent('mousemove', { clientY: 2000 }));
    expect(drawer.drawerState.height, 'height is clamped to the configured minimum').toBe(100);

    realDoc.dispatchEvent(new realWin.MouseEvent('mouseup'));
    expect(realDoc.body.style.cursor, 'cursor is restored after mouseup').toBe('');
    expect(realDoc.body.style.userSelect).toBe('');

    const heightBefore = drawer.drawerState.height;
    realDoc.dispatchEvent(new realWin.MouseEvent('mousemove', { clientY: 0 }));
    expect(drawer.drawerState.height, 'listeners are removed after mouseup').toBe(heightBefore);
  });

  it('reuses an existing tab, replaces its content and keeps one callback per id', () => {
    const first = vi.fn();
    const second = vi.fn();
    drawer.openScript(makeTab(), first);
    drawer.openScript(makeTab({ script: 'updated by source' }), second);

    expect(drawer.drawerState.tabs, 'opening the same id does not duplicate tabs').toHaveLength(1);
    expect(drawer.drawerState.tabs[0].script).toBe('updated by source');
    expect(drawer.drawerState.visible).toBe(true);

    drawer.updateScript('tab-timer', 'edited again');
    expect(first, 'the original callback is replaced by the latest one').not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('edited again');
  });

  it('toggles visibility and clamps programmatic height changes', () => {
    drawer.openScript(makeTab());

    drawer.toggle();
    expect(drawer.drawerState.visible).toBe(false);
    drawer.toggle();
    expect(drawer.drawerState.visible).toBe(true);

    drawer.setHeight(-50);
    expect(drawer.drawerState.height, 'minimum height is enforced').toBe(100);
    drawer.setHeight(9999);
    expect(drawer.drawerState.height, 'maximum height is enforced').toBe(600);

    drawer.closeAll();
    expect(drawer.drawerState.tabs).toEqual([]);
    expect(drawer.drawerState.visible).toBe(false);
  });
});
