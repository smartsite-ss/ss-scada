// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { shallowMount } from '@vue/test-utils';
import CanvasHistoryPanel from '../CanvasHistoryPanel.vue';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

const { mockHistoryManager, mockPage, mockPageStore } = vi.hoisted(() => {
  const historyManager = {
    getHistoryChanges: vi.fn(() => [] as any[]),
    getCurrentIndex: vi.fn(() => -1),
    canUndo: vi.fn(() => false),
    clearHistory: vi.fn(),
  };
  const page = {
    getHistoryManager: () => historyManager as any,
    undo: vi.fn(),
    jumpToHistory: vi.fn(),
  };
  return {
    mockHistoryManager: historyManager,
    mockPage: page,
    mockPageStore: { currentPage: page as any },
  };
});

vi.mock('@scada-editor/core', () => ({
  usePageStore: () => mockPageStore,
  i18n: { global: { t: (key: string) => key } },
}));

let realDoc: Document;
let realWin: any;

function mountPanel() {
  return shallowMount(CanvasHistoryPanel, {
    global: { mocks: { $t: (key: string) => key } },
  });
}

function setHistory(descriptions: string[], currentIndex = -1, canUndo = false) {
  mockHistoryManager.getHistoryChanges.mockReturnValue(
    descriptions.map((description) => ({ getDescription: () => description })),
  );
  mockHistoryManager.getCurrentIndex.mockReturnValue(currentIndex);
  mockHistoryManager.canUndo.mockReturnValue(canUndo);
}

describe('CanvasHistoryPanel', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    mockHistoryManager.getHistoryChanges.mockReturnValue([]);
    mockHistoryManager.getCurrentIndex.mockReturnValue(-1);
    mockHistoryManager.canUndo.mockReturnValue(false);
    mockHistoryManager.clearHistory.mockClear();
    mockPage.undo.mockClear();
    mockPage.jumpToHistory.mockClear();
    mockPage.getHistoryManager = () => mockHistoryManager as any;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders only the toggle button until the panel is opened', async () => {
    const wrapper = mountPanel();
    expect(wrapper.find('.footer-button').exists()).toBe(true);
    expect(wrapper.find('.history-panel').exists()).toBe(false);

    await wrapper.find('.footer-button').trigger('click');
    expect(wrapper.find('.history-panel').exists()).toBe(true);
  });

  it('shows the empty-state message when no history exists', async () => {
    const wrapper = mountPanel();
    await wrapper.find('.footer-button').trigger('click');
    expect(wrapper.find('.history-entry').exists()).toBe(false);
    expect(wrapper.find('.history-empty').exists()).toBe(true);
  });

  it('renders the initial state plus one entry per history change', async () => {
    setHistory(['Add rectangle', 'Move rectangle'], 1, true);
    const wrapper = mountPanel();
    await wrapper.find('.footer-button').trigger('click');

    const entries = wrapper.findAll('.history-entry');
    expect(entries).toHaveLength(3);
    expect(entries[0].text()).toContain('canvasFooter.historyCurrentState');
    expect(entries[1].text()).toContain('Add rectangle');
    expect(entries[2].text()).toContain('Move rectangle');
    expect(entries[2].classes()).toContain('history-entry-current');
  });

  it('uses a generated label when a history change has no description', async () => {
    mockHistoryManager.getHistoryChanges.mockReturnValue([{}]);
    const wrapper = mountPanel();
    await wrapper.find('.footer-button').trigger('click');
    expect(wrapper.findAll('.history-entry')[1].text()).toContain('#1');
  });

  it('enables undo controls only when undo is possible', async () => {
    const disabledWrapper = mountPanel();
    await disabledWrapper.find('.footer-button').trigger('click');
    const disabledActions = disabledWrapper.findAll('.history-action-btn');
    expect(disabledActions[0].attributes('disabled')).toBeDefined();
    expect(disabledActions[1].attributes('disabled')).toBeDefined();

    setHistory(['Add rectangle'], 0, true);
    const enabledWrapper = mountPanel();
    await enabledWrapper.find('.footer-button').trigger('click');
    const enabledActions = enabledWrapper.findAll('.history-action-btn');
    expect(enabledActions[0].attributes('disabled')).toBeUndefined();
    expect(enabledActions[1].attributes('disabled')).toBeUndefined();
  });

  it('calls page undo and undo-all from the action buttons', async () => {
    setHistory(['Add rectangle', 'Move rectangle'], 1, true);
    const wrapper = mountPanel();
    await wrapper.find('.footer-button').trigger('click');
    const actions = wrapper.findAll('.history-action-btn');

    await actions[0].trigger('click');
    expect(mockPage.undo).toHaveBeenCalledTimes(1);

    await actions[1].trigger('click');
    expect(mockPage.jumpToHistory).toHaveBeenCalledWith(-1);
  });

  it('clears history and disables the clear button when there is nothing to clear', async () => {
    setHistory(['Add rectangle'], 0, true);
    const wrapper = mountPanel();
    await wrapper.find('.footer-button').trigger('click');
    const clearButton = wrapper.findAll('.history-action-btn')[2];

    await clearButton.trigger('click');
    expect(mockHistoryManager.clearHistory).toHaveBeenCalledTimes(1);

    setHistory([], -1, false);
    const emptyWrapper = mountPanel();
    await emptyWrapper.find('.footer-button').trigger('click');
    expect(emptyWrapper.findAll('.history-action-btn')[2].attributes('disabled')).toBeDefined();
  });

  it('jumps to the clicked history entry', async () => {
    setHistory(['Add rectangle', 'Move rectangle'], 0, true);
    const wrapper = mountPanel();
    await wrapper.find('.footer-button').trigger('click');
    const entries = wrapper.findAll('.history-entry');

    await entries[0].trigger('click');
    expect(mockPage.jumpToHistory).toHaveBeenCalledWith(-1);

    await entries[2].trigger('click');
    expect(mockPage.jumpToHistory).toHaveBeenCalledWith(1);
  });

  it('closes the panel from the close button', async () => {
    const wrapper = mountPanel();
    await wrapper.find('.footer-button').trigger('click');
    await wrapper.find('.history-close').trigger('click');
    expect(wrapper.find('.history-panel').exists()).toBe(false);
  });

  it('handles a page without a history manager', async () => {
    mockPage.getHistoryManager = () => null;
    const wrapper = mountPanel();
    await wrapper.find('.footer-button').trigger('click');
    expect(wrapper.find('.history-empty').exists()).toBe(true);
    expect(wrapper.findAll('.history-action-btn').every((btn) => btn.attributes('disabled') !== undefined)).toBe(true);
  });
});
