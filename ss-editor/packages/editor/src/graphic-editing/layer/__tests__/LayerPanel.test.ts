// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { ref } from 'vue';
import { shallowMount } from '@vue/test-utils';
import LayerPanel from '../LayerPanel.vue';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

const { mockGraphic, mockSelection, mockPageStore, mockEventBus, mockEvents, mockShowPrompt } = vi.hoisted(() => {
  const graphicActions: Record<string, any> = {};
  return {
    mockGraphic: graphicActions,
    mockSelection: { selectedGraphicId: { value: null as string | null } },
    mockPageStore: {
      currentPage: {
        graphics: [] as any[],
        selectedGraphicIds: [] as string[],
        getGroupManager: () => null,
        reorderGraphic: vi.fn(),
      } as any,
    },
    mockEventBus: { on: vi.fn(), off: vi.fn() },
    mockEvents: {
      GRAPHIC_ADDED: 'graphic-added',
      GRAPHIC_REMOVED: 'graphic-removed',
      GRAPHIC_UPDATED: 'graphic-updated',
      GROUP_CREATED: 'group-created',
      GROUP_DELETED: 'group-deleted',
      GROUP_UPDATED: 'group-updated',
      PAGE_SWITCHED: 'page-switched',
    },
    mockShowPrompt: vi.fn(async () => 'Renamed layer'),
  };
});

vi.mock('@scada-editor/core', () => ({
  usePageStore: () => mockPageStore,
  useTheme: () => ({ themeStyles: {} }),
  i18n: { global: { t: (key: string) => key } },
  eventBus: mockEventBus,
  Events: mockEvents,
}));

vi.mock('../../../composables/useGraphic', () => ({
  useGraphic: () => mockGraphic,
}));

vi.mock('../../../composables/useSelection', () => ({
  useSelection: () => mockSelection,
}));

vi.mock('../../../utils/messageBox', () => ({
  showPrompt: (...args: any[]) => mockShowPrompt(...args),
}));

let realDoc: Document;
let realWin: any;

function makeGraphic(id: string, overrides: Record<string, any> = {}) {
  return {
    id,
    type: 'button',
    config: { name: id, zIndex: 1, locked: false, visible: true, customProps: {}, ...overrides },
  };
}

function setGraphics(graphics: any[], selectedGraphicIds: string[] = []) {
  mockPageStore.currentPage.graphics = graphics;
  mockPageStore.currentPage.selectedGraphicIds = selectedGraphicIds;
  mockPageStore.currentPage.getGroupManager = () => null;
}

function mountPanel() {
  return shallowMount(LayerPanel, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: { teleport: true },
    },
  });
}

describe('LayerPanel', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    mockSelection.selectedGraphicId = ref<string | null>(null);
    setGraphics([]);
    [
      'updateGraphic', 'selectGraphic', 'toggleGraphicLock', 'toggleGraphicVisibility',
      'removeGraphic', 'duplicateGraphic', 'selectMultipleGraphics', 'selectAllGraphics',
      'addToSelection', 'removeFromSelection', 'clearSelection', 'deleteSelectedGraphics',
      'lockSelectedGraphics', 'unlockSelectedGraphics', 'hideSelectedGraphics',
      'showSelectedGraphics', 'bringToFront', 'sendToBack', 'bringForward', 'sendBackward',
      'groupSelectedGraphics', 'ungroupGraphics', 'getGraphicInfo', 'lockGraphic',
      'unlockGraphic', 'showGraphic', 'hideGraphic',
    ].forEach((name) => { mockGraphic[name] = vi.fn(); });
    mockGraphic.getGraphicInfo.mockReturnValue({ name: 'Button' });
    mockShowPrompt.mockClear();
    mockPageStore.currentPage.reorderGraphic.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the panel header with the current layer count', () => {
    setGraphics([makeGraphic('g1'), makeGraphic('g2')]);
    const wrapper = mountPanel();
    expect(wrapper.find('.layer-panel').exists()).toBe(true);
    expect(wrapper.find('.layer-header-bar h3').text()).toContain('(2)');
    expect(wrapper.findAll('.layer-toolbar .toolbar-button')).toHaveLength(4);
  });

  it('renders one LayerItem per graphic', () => {
    setGraphics([makeGraphic('g1'), makeGraphic('g2')]);
    const wrapper = mountPanel();
    expect(wrapper.findAllComponents({ name: 'LayerItem' })).toHaveLength(2);
  });

  it('shows the empty state when there are no layers', () => {
    const wrapper = mountPanel();
    expect(wrapper.find('.layer-empty').text()).toContain('layerPanel.noLayers');
  });

  it('filters layers by name or type using the search box', async () => {
    setGraphics([makeGraphic('g1', { name: 'Temperature' }), makeGraphic('g2', { name: 'Pressure' })]);
    const wrapper = mountPanel();
    await wrapper.find('.layer-search').setValue('temp');

    const items = wrapper.findAllComponents({ name: 'LayerItem' });
    expect(items).toHaveLength(1);
    expect(items[0].props('item').data.id).toBe('g1');
  });

  it('selects all filtered graphics from the select-all checkbox', async () => {
    setGraphics([makeGraphic('g1'), makeGraphic('g2')]);
    const wrapper = mountPanel();
    await wrapper.find('.layer-select-all input').trigger('change');

    expect(mockGraphic.selectMultipleGraphics).toHaveBeenCalledWith(['g1', 'g2']);
    expect(mockGraphic.selectGraphic).toHaveBeenCalledWith('g1');
  });

  it('shows batch actions when multiple graphics are selected', () => {
    setGraphics([makeGraphic('g1'), makeGraphic('g2')], ['g1', 'g2']);
    const wrapper = mountPanel();
    expect(wrapper.find('.layer-multi-select-bar').exists()).toBe(true);
    expect(wrapper.findAll('.multi-select-btn')).toHaveLength(6);
  });

  it('routes batch buttons to the corresponding graphic actions', async () => {
    setGraphics([makeGraphic('g1'), makeGraphic('g2')], ['g1', 'g2']);
    const wrapper = mountPanel();
    const buttons = wrapper.findAll('.multi-select-btn');

    await buttons[0].trigger('click');
    await buttons[1].trigger('click');
    await buttons[2].trigger('click');
    await buttons[3].trigger('click');
    await buttons[4].trigger('click');
    await buttons[5].trigger('click');

    expect(mockGraphic.deleteSelectedGraphics).toHaveBeenCalled();
    expect(mockGraphic.lockSelectedGraphics).toHaveBeenCalled();
    expect(mockGraphic.unlockSelectedGraphics).toHaveBeenCalled();
    expect(mockGraphic.hideSelectedGraphics).toHaveBeenCalled();
    expect(mockGraphic.showSelectedGraphics).toHaveBeenCalled();
    expect(mockGraphic.groupSelectedGraphics).toHaveBeenCalled();
  });

  it('locks or unlocks every layer from the toolbar toggle', async () => {
    setGraphics([makeGraphic('g1')]);
    const wrapper = mountPanel();
    const lockButton = wrapper.findAll('.toolbar-button')[1];

    await lockButton.trigger('click');
    expect(mockGraphic.lockGraphic).toHaveBeenCalledWith('g1');

    setGraphics([makeGraphic('g1', { locked: true })]);
    const lockedWrapper = mountPanel();
    await lockedWrapper.findAll('.toolbar-button')[1].trigger('click');
    expect(mockGraphic.unlockGraphic).toHaveBeenCalledWith('g1');
  });

  it('shows or hides every layer from the toolbar toggle', async () => {
    setGraphics([makeGraphic('g1')]);
    const wrapper = mountPanel();
    await wrapper.findAll('.toolbar-button')[2].trigger('click');
    expect(mockGraphic.hideGraphic).toHaveBeenCalledWith('g1');

    setGraphics([makeGraphic('g1', { visible: false })]);
    const hiddenWrapper = mountPanel();
    await hiddenWrapper.findAll('.toolbar-button')[2].trigger('click');
    expect(mockGraphic.showGraphic).toHaveBeenCalledWith('g1');
  });

  it('reorders a dragged layer onto the drop target', async () => {
    setGraphics([makeGraphic('g1'), makeGraphic('g2', { zIndex: 5 })]);
    const wrapper = mountPanel();
    const items = wrapper.findAllComponents({ name: 'LayerItem' });

    items[0].vm.$emit('dragstart', 'g1');
    items[1].vm.$emit('drop', { preventDefault: vi.fn() }, 'g2');

    expect(mockPageStore.currentPage.reorderGraphic).toHaveBeenCalledWith('g1', 5);
  });

  it('opens the context menu and duplicates the graphic from it', async () => {
    setGraphics([makeGraphic('g1')]);
    const wrapper = mountPanel();
    const graphic = mockPageStore.currentPage.graphics[0];

    wrapper.findComponent({ name: 'LayerItem' }).vm.$emit(
      'contextmenu',
      { preventDefault: vi.fn(), clientX: 12, clientY: 34 },
      graphic,
    );
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.layer-context-menu').exists()).toBe(true);

    await wrapper.findAll('.context-menu-item')[0].trigger('click');
    expect(mockGraphic.duplicateGraphic).toHaveBeenCalledWith('g1');
    expect(wrapper.find('.layer-context-menu').exists()).toBe(false);
  });

  it('deletes the selected graphic on the Delete key', async () => {
    setGraphics([makeGraphic('g1'), makeGraphic('g2')]);
    mockSelection.selectedGraphicId = ref<string | null>('g1');
    mountPanel();

    realDoc.body.dispatchEvent(new realWin.KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(mockGraphic.removeGraphic).toHaveBeenCalledWith('g1');
  });
});
