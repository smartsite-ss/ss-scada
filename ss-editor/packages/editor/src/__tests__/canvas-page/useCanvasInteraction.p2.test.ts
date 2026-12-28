// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ref } from 'vue';
import { useCanvasInteraction } from '../../composables/useCanvasInteraction';

const h = vi.hoisted(() => {
  class TransformGraphicChange {
    constructor(
      public page: any,
      public graphicId: string,
      public oldTransform: any,
      public newTransform: any,
    ) {}
  }

  const selection = {
    ids: new Set<string>(),
    mode: 'single',
  };

  const pageStore: any = {
    currentPageScaleFactor: 1,
    selectedGraphicIds: [] as string[],
    currentPage: null as any,
  };

  const graphicStore: any = {
    sortedGraphics: [] as any[],
    selectedGraphics: [] as any[],
    selectedGraphic: null as any,
    getGraphicById(id: string) {
      return graphicStore.sortedGraphics.find((g: any) => g.id === id) ?? null;
    },
  };

  const syncSelection = () => {
    pageStore.selectedGraphicIds = [...selection.ids];
    graphicStore.selectedGraphics = graphicStore.sortedGraphics.filter((g: any) =>
      selection.ids.has(g.id),
    );
    graphicStore.selectedGraphic = graphicStore.selectedGraphics[0] ?? null;
  };

  const selectionManager: any = {
    setMode: vi.fn((mode: string) => {
      selection.mode = mode;
    }),
    getMode: () => selection.mode,
    select: vi.fn((id: string) => {
      selection.ids.clear();
      selection.ids.add(id);
      syncSelection();
      return { selectedGraphicIds: [...selection.ids] };
    }),
    selectMultiple: vi.fn((ids: string[]) => {
      selection.ids.clear();
      ids.forEach((id) => selection.ids.add(id));
      syncSelection();
      return { selectedGraphicIds: [...selection.ids] };
    }),
    clear: vi.fn(() => {
      selection.ids.clear();
      syncSelection();
    }),
    isSelected: (id: string) => selection.ids.has(id),
    getSelectedGraphicIds: () => [...selection.ids],
  };

  const keyState = { ctrl: false, shift: false };

  const reset = () => {
    selection.ids.clear();
    selection.mode = 'single';
    pageStore.currentPageScaleFactor = 1;
    pageStore.selectedGraphicIds = [];
    pageStore.currentPage = null;
    graphicStore.sortedGraphics = [];
    graphicStore.selectedGraphics = [];
    graphicStore.selectedGraphic = null;
    keyState.ctrl = false;
    keyState.shift = false;
    selectionManager.setMode.mockClear();
    selectionManager.select.mockClear();
    selectionManager.selectMultiple.mockClear();
    selectionManager.clear.mockClear();
  };

  return {
    TransformGraphicChange,
    selection,
    pageStore,
    graphicStore,
    selectionManager,
    keyState,
    syncSelection,
    reset,
  };
});

vi.mock('@scada-editor/core', () => ({
  usePageStore: () => h.pageStore,
  useGraphicStore: () => h.graphicStore,
  useCurrentPage: () => h.pageStore.currentPage,
  displayToLogical: (pos: any, viewState: any) => ({
    x: pos.x / viewState.scale + viewState.offset.x,
    y: pos.y / viewState.scale + viewState.offset.y,
  }),
  displayRectToLogical: (rect: any, viewState: any) => ({
    x: rect.x / viewState.scale + viewState.offset.x,
    y: rect.y / viewState.scale + viewState.offset.y,
    width: rect.width / viewState.scale,
    height: rect.height / viewState.scale,
  }),
  SelectionMode: {
    SINGLE: 'single',
    BOX: 'box',
    ADDITIVE: 'additive',
    SUBTRACTIVE: 'subtractive',
  },
  TransformGraphicChange: h.TransformGraphicChange,
  keyboardService: {
    getCurrentKeyState: () => h.keyState,
  },
}));

type MouseEventOverrides = Partial<{
  button: number;
  target: EventTarget | null;
  clientX: number;
  clientY: number;
  shiftKey: boolean;
  ctrlKey: boolean;
}>;

let canvas: HTMLCanvasElement;

function mouseEvent(overrides: MouseEventOverrides = {}): any {
  return {
    button: 0,
    target: canvas,
    clientX: 0,
    clientY: 0,
    shiftKey: false,
    ctrlKey: false,
    ...overrides,
  };
}

function createGraphic(
  id: string,
  x: number,
  y: number,
  width = 100,
  height = 80,
  extra: Record<string, any> = {},
) {
  const graphic: any = {
    id,
    _x: x,
    _y: y,
    _w: width,
    _h: height,
    config: {
      locked: extra.locked ?? false,
      visible: true,
      zIndex: 0,
      geometry: { x, y, width, height, rotation: extra.rotation ?? 0 },
    },
    pluginProps: extra.points ? { points: extra.points } : undefined,
    getPosition: vi.fn(() => ({ x: graphic._x, y: graphic._y })),
    setPosition: vi.fn((nx: number, ny: number) => {
      graphic._x = nx;
      graphic._y = ny;
    }),
    getSize: vi.fn(() => ({ width: graphic._w, height: graphic._h })),
    setSize: vi.fn((w: number, hgt: number) => {
      graphic._w = w;
      graphic._h = hgt;
    }),
    getLocked: () => graphic.config.locked,
    containsPoint: vi.fn(
      (px: number, py: number) =>
        px >= graphic._x &&
        px <= graphic._x + graphic._w &&
        py >= graphic._y &&
        py <= graphic._y + graphic._h,
    ),
    intersectsRegion: vi.fn(
      (rx: number, ry: number, rw: number, rh: number) =>
        graphic._x < rx + rw &&
        graphic._x + graphic._w > rx &&
        graphic._y < ry + rh &&
        graphic._y + graphic._h > ry,
    ),
    getHitControlPoint: extra.getHitControlPoint,
    moveControlPoint: extra.moveControlPoint,
    endControlPointDrag: extra.endControlPointDrag,
    insertControlPoint: extra.insertControlPoint,
  };
  return graphic;
}

function createPage(options: { groupManager?: any; smartAlignManager?: any } = {}) {
  const historyManager = { saveChange: vi.fn() };
  const groupManager = options.groupManager ?? {
    getGroupForGraphic: vi.fn(() => null),
    isGroup: () => false,
    isGraphicInGroup: () => false,
  };
  const page: any = {
    startBatch: vi.fn(),
    endBatch: vi.fn(),
    markDirty: vi.fn(),
    getSelectionManager: () => h.selectionManager,
    getGroupManager: () => groupManager,
    getHistoryManager: () => historyManager,
    getSmartAlignManager: () => options.smartAlignManager,
    getGridSnapManager: () => ({
      snapPosition: (x: number, y: number) => ({ x, y }),
    }),
    enterGroupEditMode: vi.fn(),
    exitGroupEditMode: vi.fn(),
  };
  h.pageStore.currentPage = page;
  return { page, historyManager, groupManager };
}

function setGraphics(graphics: any[]): void {
  h.graphicStore.sortedGraphics = graphics;
  h.syncSelection();
}

function selectGraphics(ids: string[]): void {
  h.selectionManager.selectMultiple(ids);
  h.graphicStore.selectedGraphic = h.graphicStore.selectedGraphics[0] ?? null;
}

function createInteraction(options: Record<string, any> = {}) {
  return useCanvasInteraction({
    panX: ref(0),
    panY: ref(0),
    canvasWidth: ref(1920),
    canvasHeight: ref(1080),
    cursorStyle: ref(''),
    hoveredGraphicId: ref(''),
    graphicDecorators: ref({}),
    ...options,
  } as any);
}

describe('useCanvasInteraction P2 orchestration', () => {
  beforeEach(() => {
    h.reset();
    document.body.innerHTML = '<canvas class="design-canvas"></canvas>';
    canvas = document.querySelector('canvas.design-canvas') as HTMLCanvasElement;
    canvas.getBoundingClientRect = () =>
      ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  describe('mousedown guards', () => {
    it('should ignore non-left buttons', () => {
      createPage();
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ button: 2, clientX: 10, clientY: 10 }));

      expect(interaction.isSelecting.value).toBe(false);
    });

    it('should ignore mousedown events whose target is not the canvas', () => {
      createPage();
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ target: document.body, clientX: 10, clientY: 10 }));

      expect(interaction.isSelecting.value).toBe(false);
    });

    it('should ignore mousedown when the design canvas is missing', () => {
      document.body.innerHTML = '';
      createPage();
      const interaction = createInteraction();

      expect(() =>
        interaction.handleCanvasMouseDown(mouseEvent({ target: document.body, clientX: 10, clientY: 10 })),
      ).not.toThrow();
      expect(interaction.isSelecting.value).toBe(false);
    });

    it('should ignore mousedown when the page has no selection manager', () => {
      const { page } = createPage();
      page.getSelectionManager = () => null;
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 10, clientY: 10 }));

      expect(interaction.isSelecting.value).toBe(false);
    });
  });

  describe('rubber-band selection', () => {
    it('should start selecting on empty canvas and set box mode', () => {
      createPage();
      setGraphics([createGraphic('g1', 300, 300, 50, 50)]);
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 50, clientY: 60 }));

      expect(interaction.isSelecting.value).toBe(true);
      expect(interaction.selectionRect.value).toEqual({ left: 50, top: 60, width: 0, height: 0 });
      expect(h.selectionManager.setMode).toHaveBeenCalledWith('box');
    });

    it('should choose additive mode with shift or ctrl and subtractive with both', () => {
      createPage();
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 10, clientY: 10, shiftKey: true }));
      expect(h.selectionManager.setMode).toHaveBeenLastCalledWith('additive');

      interaction.handleCanvasMouseUp(mouseEvent(), vi.fn());
      h.selectionManager.setMode.mockClear();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 10, clientY: 10, ctrlKey: true }));
      expect(h.selectionManager.setMode).toHaveBeenLastCalledWith('additive');

      interaction.handleCanvasMouseUp(mouseEvent(), vi.fn());
      h.selectionManager.setMode.mockClear();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 10, clientY: 10, ctrlKey: true, shiftKey: true }));
      expect(h.selectionManager.setMode).toHaveBeenLastCalledWith('subtractive');
    });

    it('should update selectionRect for any drag direction', () => {
      createPage();
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 300, clientY: 250 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 100, clientY: 50 }), vi.fn());

      expect(interaction.selectionRect.value).toEqual({ left: 100, top: 50, width: 200, height: 200 });

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 450, clientY: 400 }), vi.fn());
      expect(interaction.selectionRect.value).toEqual({ left: 300, top: 250, width: 150, height: 150 });
    });

    it('should ignore mousemove during selection when the event target is not the canvas', () => {
      createPage();
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 100, clientY: 100 }));
      interaction.handleCanvasMouseMove(
        mouseEvent({ target: document.body, clientX: 300, clientY: 300 }),
        vi.fn(),
      );

      expect(interaction.selectionRect.value).toEqual({ left: 100, top: 100, width: 0, height: 0 });
    });

    it('should select intersecting graphics and sync decorator selection on mouseup', () => {
      createPage();
      const inside = createGraphic('g1', 100, 100, 50, 50);
      const outside = createGraphic('g2', 400, 400, 50, 50);
      setGraphics([inside, outside]);
      selectGraphics(['g2']);
      const decorators = {
        g1: { setSelected: vi.fn() },
        g2: { setSelected: vi.fn() },
      };
      const interaction = createInteraction({ graphicDecorators: ref(decorators) });
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 50, clientY: 50 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 300, clientY: 300 }), drawCanvas);
      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

      expect(h.selectionManager.selectMultiple).toHaveBeenCalledWith(['g1']);
      expect(h.pageStore.selectedGraphicIds).toEqual(['g1']);
      expect(decorators.g1.setSelected).toHaveBeenCalledWith(true);
      expect(decorators.g2.setSelected).toHaveBeenCalledWith(false);
      expect(interaction.isSelecting.value).toBe(false);
      expect(interaction.selectionRect.value).toEqual({ left: 0, top: 0, width: 0, height: 0 });
      expect(h.selectionManager.setMode).toHaveBeenLastCalledWith('single');
      expect(drawCanvas).toHaveBeenCalled();
    });

    it('should clear the selection when the rubber band intersects nothing', () => {
      createPage();
      const graphic = createGraphic('g1', 0, 0, 50, 50);
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const decorators = { g1: { setSelected: vi.fn() } };
      const interaction = createInteraction({ graphicDecorators: ref(decorators) });
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 500, clientY: 500 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 600, clientY: 600 }), drawCanvas);
      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

      expect(h.selectionManager.clear).toHaveBeenCalled();
      expect(h.pageStore.selectedGraphicIds).toEqual([]);
      expect(decorators.g1.setSelected).toHaveBeenCalledWith(false);
      expect(interaction.isSelecting.value).toBe(false);
    });

    it('should convert the selection rectangle with the current scale and pan offset', () => {
      createPage();
      h.pageStore.currentPageScaleFactor = 2;
      const graphic = createGraphic('g1', 100, 100, 20, 20);
      setGraphics([graphic]);
      const interaction = createInteraction({ panX: ref(10), panY: ref(20) });
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 100, clientY: 100 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 300, clientY: 300 }), drawCanvas);
      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

      expect(h.selectionManager.selectMultiple).toHaveBeenCalledWith(['g1']);
    });

    it('should reset selection state even when graphics do not implement intersectsRegion', () => {
      createPage();
      const graphic = { id: 'plain' } as any;
      setGraphics([graphic]);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 10, clientY: 10 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 100, clientY: 100 }), drawCanvas);
      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

      expect(h.selectionManager.clear).toHaveBeenCalled();
      expect(interaction.isSelecting.value).toBe(false);
    });

    it('should finish gracefully when the canvas is removed before mouseup', () => {
      createPage();
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 10, clientY: 10 }));
      document.body.innerHTML = '';
      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

      expect(interaction.isSelecting.value).toBe(false);
      expect(drawCanvas).toHaveBeenCalled();
    });

    it('should update selection mode from keyboard state', () => {
      createPage();
      const interaction = createInteraction();

      h.keyState.ctrl = true;
      h.keyState.shift = true;
      interaction.updateSelectionModeFromKeyState();
      expect(h.selectionManager.setMode).toHaveBeenLastCalledWith('subtractive');

      h.keyState.ctrl = false;
      h.keyState.shift = true;
      interaction.updateSelectionModeFromKeyState();
      expect(h.selectionManager.setMode).toHaveBeenLastCalledWith('additive');

      h.keyState.ctrl = true;
      h.keyState.shift = false;
      interaction.updateSelectionModeFromKeyState();
      expect(h.selectionManager.setMode).toHaveBeenLastCalledWith('additive');

      h.keyState.ctrl = false;
      h.keyState.shift = false;
      interaction.updateSelectionModeFromKeyState();
      expect(h.selectionManager.setMode).toHaveBeenLastCalledWith('single');
    });

    it('should not throw when updating selection mode without a selection manager', () => {
      const { page } = createPage();
      page.getSelectionManager = () => null;
      const interaction = createInteraction();
      h.keyState.ctrl = true;

      expect(() => interaction.updateSelectionModeFromKeyState()).not.toThrow();
    });
  });

  describe('canvas click handling', () => {
    it('should ignore clicks while rubber-band selection is active', () => {
      createPage();
      setGraphics([createGraphic('g1', 0, 0, 100, 100)]);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 500, clientY: 500 }));
      interaction.handleCanvasClick(mouseEvent({ clientX: 50, clientY: 50 }), drawCanvas);

      expect(drawCanvas).not.toHaveBeenCalled();
      expect(h.selectionManager.select).not.toHaveBeenCalled();
    });

    it('should ignore clicks when the canvas is missing', () => {
      createPage();
      document.body.innerHTML = '';
      const interaction = createInteraction();

      expect(() => interaction.handleCanvasClick(mouseEvent({ clientX: 10, clientY: 10 }), vi.fn())).not.toThrow();
    });

    it('should select the top-most graphic under the pointer', () => {
      createPage();
      const bottom = createGraphic('bottom', 50, 50, 100, 100);
      const top = createGraphic('top', 50, 50, 100, 100);
      setGraphics([bottom, top]);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasClick(mouseEvent({ clientX: 80, clientY: 80 }), drawCanvas);

      expect(h.selectionManager.setMode).toHaveBeenCalledWith('single');
      expect(h.selectionManager.select).toHaveBeenCalledWith('top');
      expect(drawCanvas).toHaveBeenCalled();
    });

    it('should select all members when clicking a graphic inside a group', () => {
      const group = { children: ['g1', 'g2'] };
      const groupManager = {
        getGroupForGraphic: vi.fn((id: string) => (id === 'g1' ? group : null)),
        isGroup: () => false,
        isGraphicInGroup: () => false,
      };
      createPage({ groupManager });
      setGraphics([
        createGraphic('g1', 50, 50, 60, 60),
        createGraphic('g2', 120, 50, 60, 60),
      ]);
      const decorators = {
        g1: { setSelected: vi.fn() },
        g2: { setSelected: vi.fn() },
      };
      const interaction = createInteraction({ graphicDecorators: ref(decorators) });
      const drawCanvas = vi.fn();

      interaction.handleCanvasClick(mouseEvent({ clientX: 70, clientY: 70 }), drawCanvas);

      expect(h.selectionManager.setMode).toHaveBeenCalledWith('box');
      expect(h.selectionManager.selectMultiple).toHaveBeenCalledWith(['g1', 'g2']);
      expect(h.selectionManager.setMode).toHaveBeenLastCalledWith('single');
      expect(decorators.g1.setSelected).toHaveBeenCalledWith(true);
      expect(decorators.g2.setSelected).toHaveBeenCalledWith(true);
      expect(drawCanvas).toHaveBeenCalled();
    });

    it('should apply additive mode when clicking with ctrl or shift', () => {
      createPage();
      setGraphics([createGraphic('g1', 0, 0, 50, 50)]);
      const interaction = createInteraction();

      interaction.handleCanvasClick(mouseEvent({ clientX: 10, clientY: 10, ctrlKey: true }), vi.fn());
      expect(h.selectionManager.setMode).toHaveBeenCalledWith('additive');
      expect(h.selectionManager.select).toHaveBeenCalledWith('g1');

      h.selectionManager.setMode.mockClear();
      interaction.handleCanvasClick(mouseEvent({ clientX: 10, clientY: 10, shiftKey: true }), vi.fn());
      expect(h.selectionManager.setMode).toHaveBeenCalledWith('additive');
    });

    it('should apply subtractive mode when clicking with ctrl and shift', () => {
      createPage();
      setGraphics([createGraphic('g1', 0, 0, 50, 50)]);
      const interaction = createInteraction();

      interaction.handleCanvasClick(mouseEvent({ clientX: 10, clientY: 10, ctrlKey: true, shiftKey: true }), vi.fn());

      expect(h.selectionManager.setMode).toHaveBeenCalledWith('subtractive');
    });

    it('should clear the selection when clicking empty space in single selection mode', () => {
      createPage();
      setGraphics([createGraphic('g1', 0, 0, 50, 50)]);
      selectGraphics(['g1']);
      const decorators = { g1: { setSelected: vi.fn() } };
      const interaction = createInteraction({ graphicDecorators: ref(decorators) });
      const drawCanvas = vi.fn();

      interaction.handleCanvasClick(mouseEvent({ clientX: 300, clientY: 300 }), drawCanvas);

      expect(h.selectionManager.clear).toHaveBeenCalled();
      expect(decorators.g1.setSelected).toHaveBeenCalledWith(false);
      expect(drawCanvas).toHaveBeenCalled();
    });

    it('should not clear selection on empty click when selection mode is not single', () => {
      createPage();
      setGraphics([createGraphic('g1', 0, 0, 50, 50)]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 400, clientY: 400 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 500, clientY: 500 }), drawCanvas);
      h.selectionManager.clear.mockClear();
      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);
      h.selectionManager.clear.mockClear();

      interaction.handleCanvasClick(mouseEvent({ clientX: 400, clientY: 400 }), drawCanvas);

      expect(h.selectionManager.clear).not.toHaveBeenCalled();
    });

    it('should delegate to the format painter when active', () => {
      createPage();
      setGraphics([createGraphic('g1', 0, 0, 50, 50)]);
      const formatPainterManager = {
        isActive: () => true,
        applyFormat: vi.fn(),
        deactivate: vi.fn(),
      };
      const interaction = createInteraction({ formatPainterManager });
      const drawCanvas = vi.fn();

      interaction.handleCanvasClick(mouseEvent({ clientX: 10, clientY: 10 }), drawCanvas);

      expect(formatPainterManager.applyFormat).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'g1' }),
      );
      expect(drawCanvas).toHaveBeenCalled();
      expect(h.selectionManager.select).not.toHaveBeenCalled();
    });

    it('should deactivate the format painter when clicking empty space', () => {
      createPage();
      setGraphics([createGraphic('g1', 0, 0, 50, 50)]);
      const formatPainterManager = {
        isActive: () => true,
        applyFormat: vi.fn(),
        deactivate: vi.fn(),
      };
      const interaction = createInteraction({ formatPainterManager });

      interaction.handleCanvasClick(mouseEvent({ clientX: 300, clientY: 300 }), vi.fn());

      expect(formatPainterManager.deactivate).toHaveBeenCalled();
      expect(formatPainterManager.applyFormat).not.toHaveBeenCalled();
    });

    it('should suppress the click selection immediately after a rubber-band selection', () => {
      createPage();
      setGraphics([createGraphic('g1', 100, 100, 50, 50)]);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 50, clientY: 50 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 200, clientY: 200 }), drawCanvas);
      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);
      h.selectionManager.setMode.mockClear();
      h.selectionManager.select.mockClear();

      interaction.handleCanvasClick(mouseEvent({ clientX: 120, clientY: 120 }), drawCanvas);
      expect(h.selectionManager.setMode).not.toHaveBeenCalled();
      expect(h.selectionManager.select).not.toHaveBeenCalled();

      interaction.handleCanvasClick(mouseEvent({ clientX: 120, clientY: 120 }), drawCanvas);
      expect(h.selectionManager.select).toHaveBeenCalledWith('g1');
    });

    it('should skip selection when no selection manager is available', () => {
      const { page } = createPage();
      page.getSelectionManager = () => null;
      setGraphics([createGraphic('g1', 0, 0, 50, 50)]);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasClick(mouseEvent({ clientX: 10, clientY: 10 }), drawCanvas);

      expect(drawCanvas).not.toHaveBeenCalled();
      expect(h.selectionManager.select).not.toHaveBeenCalled();
    });
  });

  describe('drag move', () => {
    it('should start moving from a selected graphic and render once past the threshold', () => {
      const { page, historyManager } = createPage();
      const graphic = createGraphic('g1', 100, 100, 50, 50);
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const setManipulationState = vi.fn();
      const cursorStyle = ref('');
      const interaction = createInteraction({ setManipulationState, cursorStyle });
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 120, clientY: 120 }));
      expect(cursorStyle.value).toBe('move');
      expect(page.startBatch).toHaveBeenCalledWith('移动图元');
      expect(setManipulationState).toHaveBeenCalledWith({ moving: true });

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 162, clientY: 162 }), drawCanvas);
      expect(graphic._x).toBe(140);
      expect(graphic._y).toBe(140);
      expect(drawCanvas).toHaveBeenCalledTimes(1);

      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

      expect(historyManager.saveChange).toHaveBeenCalledTimes(1);
      const change = historyManager.saveChange.mock.calls[0][0];
      expect(change.graphicId).toBe('g1');
      expect(change.oldTransform).toMatchObject({ x: 100, y: 100, width: 50, height: 50 });
      expect(change.newTransform).toMatchObject({ x: 140, y: 140, width: 50, height: 50 });
      expect(page.endBatch).toHaveBeenCalled();
      expect(cursorStyle.value).toBe('');
      expect(setManipulationState).toHaveBeenLastCalledWith({ moving: false });
    });

    it('should defer drawing for sub-threshold movement and draw on mouseup', () => {
      const { historyManager } = createPage();
      const graphic = createGraphic('g1', 100, 100, 50, 50);
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 120, clientY: 120 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 121, clientY: 121 }), drawCanvas);
      expect(drawCanvas).not.toHaveBeenCalled();

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 122, clientY: 122 }), drawCanvas);
      expect(drawCanvas).not.toHaveBeenCalled();

      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

      expect(drawCanvas).toHaveBeenCalled();
      expect(historyManager.saveChange).not.toHaveBeenCalled();
    });

    it('should move multiple selected graphics together and record each change', () => {
      const { historyManager } = createPage();
      const a = createGraphic('g1', 100, 100, 50, 50);
      const b = createGraphic('g2', 200, 100, 50, 50);
      setGraphics([a, b]);
      selectGraphics(['g1', 'g2']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 120, clientY: 120 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 140, clientY: 140 }), drawCanvas);
      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

      expect(a._x).toBe(120);
      expect(a._y).toBe(120);
      expect(b._x).toBe(220);
      expect(b._y).toBe(120);
      expect(historyManager.saveChange).toHaveBeenCalledTimes(2);
    });

    it('should not move locked selected graphics', () => {
      const { historyManager } = createPage();
      const locked = createGraphic('locked', 100, 100, 50, 50, { locked: true });
      setGraphics([locked]);
      selectGraphics(['locked']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 120, clientY: 120 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 160, clientY: 160 }), drawCanvas);
      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

      expect(locked.setPosition).not.toHaveBeenCalled();
      expect(historyManager.saveChange).not.toHaveBeenCalled();
    });

    it('should respect the canvas scale factor when dragging', () => {
      createPage();
      h.pageStore.currentPageScaleFactor = 2;
      const graphic = createGraphic('g1', 100, 100, 50, 50);
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 240, clientY: 240 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 280, clientY: 280 }), drawCanvas);

      expect(graphic._x).toBe(120);
      expect(graphic._y).toBe(120);
    });

    it('should not snap to grid after toggling snap off', () => {
      createPage();
      const graphic = createGraphic('g1', 100, 100, 50, 50);
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.toggleSnapToGrid();
      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 120, clientY: 120 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 133, clientY: 133 }), drawCanvas);

      expect(graphic._x).toBe(113);
      expect(graphic._y).toBe(113);
    });

    it('should snap the next drag back to the grid after toggling snap on again', () => {
      createPage();
      const graphic = createGraphic('g1', 100, 100, 50, 50);
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.toggleSnapToGrid();
      interaction.toggleSnapToGrid();
      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 120, clientY: 120 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 133, clientY: 133 }), drawCanvas);

      expect(graphic._x).toBe(120);
      expect(graphic._y).toBe(120);
    });

    it('should apply smart alignment offsets to all selected graphics', () => {
      const target = { x: 300, y: 100 };
      const smartAlignManager = {
        detectAlignTargets: vi.fn(() => [target]),
        applyAlignment: vi.fn((graphic: any) => {
          graphic.setPosition(graphic.getPosition().x + 10, graphic.getPosition().y);
        }),
      };
      createPage({ smartAlignManager });
      const a = createGraphic('g1', 100, 100, 50, 50);
      const b = createGraphic('g2', 200, 200, 50, 50);
      const c = createGraphic('g3', 500, 500, 50, 50);
      setGraphics([a, b, c]);
      selectGraphics(['g1', 'g2']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 110, clientY: 110 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 130, clientY: 110 }), drawCanvas);

      expect(smartAlignManager.detectAlignTargets).toHaveBeenCalledWith(a, [c]);
      expect(smartAlignManager.applyAlignment).toHaveBeenCalledWith(a, target);
      expect(a._x).toBe(130);
      expect(a._y).toBe(100);
      expect(b._x).toBe(230);
      expect(b._y).toBe(200);
      expect(interaction.alignTargets.value).toEqual([target]);
      expect(drawCanvas).toHaveBeenCalled();
    });

    it('should restore the probe position when no alignment target is found', () => {
      const smartAlignManager = {
        detectAlignTargets: vi.fn(() => []),
        applyAlignment: vi.fn(),
      };
      createPage({ smartAlignManager });
      const a = createGraphic('g1', 100, 100, 50, 50);
      setGraphics([a]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 110, clientY: 110 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 143, clientY: 143 }), drawCanvas);

      expect(interaction.alignTargets.value).toEqual([]);
      expect(a._x).toBe(140);
      expect(a._y).toBe(140);
    });

    it('should clear alignment targets on mouseup', () => {
      const target = { x: 300, y: 100 };
      const smartAlignManager = {
        detectAlignTargets: vi.fn(() => [target]),
        applyAlignment: vi.fn(),
      };
      createPage({ smartAlignManager });
      const a = createGraphic('g1', 100, 100, 50, 50);
      setGraphics([a]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 110, clientY: 110 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 140, clientY: 140 }), drawCanvas);
      expect(interaction.alignTargets.value).toEqual([target]);

      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);
      expect(interaction.alignTargets.value).toEqual([]);
    });

    it('should not snap while smart alignment is applied', () => {
      const smartAlignManager = {
        detectAlignTargets: vi.fn(() => [{ x: 300, y: 100 }]),
        applyAlignment: vi.fn((graphic: any) => {
          graphic.setPosition(graphic.getPosition().x, graphic.getPosition().y);
        }),
      };
      createPage({ smartAlignManager });
      const a = createGraphic('g1', 100, 100, 50, 50);
      setGraphics([a]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 110, clientY: 110 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 123, clientY: 110 }), drawCanvas);

      expect(a._x).toBe(113);
      expect(a._y).toBe(100);
    });
  });

  describe('resize handles', () => {
    const handleCases: Array<{
      handle: string;
      clickX: number;
      clickY: number;
      expected: { x: number; y: number; width: number; height: number };
    }> = [
      { handle: 'TOP_LEFT', clickX: 100, clickY: 100, expected: { x: 120, y: 120, width: 80, height: 80 } },
      { handle: 'TOP_RIGHT', clickX: 200, clickY: 100, expected: { x: 100, y: 120, width: 120, height: 80 } },
      { handle: 'BOTTOM_LEFT', clickX: 100, clickY: 200, expected: { x: 120, y: 100, width: 80, height: 120 } },
      { handle: 'BOTTOM_RIGHT', clickX: 200, clickY: 200, expected: { x: 100, y: 100, width: 120, height: 120 } },
      { handle: 'LEFT', clickX: 100, clickY: 150, expected: { x: 120, y: 100, width: 80, height: 100 } },
      { handle: 'RIGHT', clickX: 200, clickY: 150, expected: { x: 100, y: 100, width: 120, height: 100 } },
      { handle: 'TOP', clickX: 150, clickY: 100, expected: { x: 100, y: 120, width: 100, height: 80 } },
      { handle: 'BOTTOM', clickX: 150, clickY: 200, expected: { x: 100, y: 100, width: 100, height: 120 } },
    ];

    handleCases.forEach(({ handle, clickX, clickY, expected }) => {
      it(`should resize using the ${handle} handle`, () => {
        const { page, historyManager } = createPage();
        const graphic = createGraphic('g1', 100, 100, 100, 100);
        setGraphics([graphic]);
        selectGraphics(['g1']);
        const setManipulationState = vi.fn();
        const interaction = createInteraction({ setManipulationState });
        const drawCanvas = vi.fn();

        interaction.handleCanvasMouseDown(mouseEvent({ clientX: clickX, clientY: clickY }));
        interaction.handleCanvasMouseMove(
          mouseEvent({ clientX: clickX + 20, clientY: clickY + 20 }),
          drawCanvas,
        );
        interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

        expect(graphic._x).toBe(expected.x);
        expect(graphic._y).toBe(expected.y);
        expect(graphic._w).toBe(expected.width);
        expect(graphic._h).toBe(expected.height);
        expect(page.startBatch).toHaveBeenCalledWith('缩放图元');
        expect(historyManager.saveChange).toHaveBeenCalledTimes(1);
        expect(page.endBatch).toHaveBeenCalled();
        expect(setManipulationState.mock.calls[0]).toEqual([{ resizing: true }]);
        expect(setManipulationState).toHaveBeenLastCalledWith({ resizing: false });
      });
    });

    it('should clamp resized dimensions to a minimum of 10', () => {
      createPage();
      const graphic = createGraphic('g1', 100, 100, 50, 50);
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 100, clientY: 100 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 400, clientY: 400 }), drawCanvas);

      expect(graphic._w).toBe(10);
      expect(graphic._h).toBe(10);
      expect(graphic._x).toBe(140);
      expect(graphic._y).toBe(140);
    });

    it('should skip locked graphics during resize', () => {
      const { historyManager } = createPage();
      const locked = createGraphic('locked', 100, 100, 100, 100, { locked: true });
      setGraphics([locked]);
      selectGraphics(['locked']);
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 200, clientY: 200 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 240, clientY: 240 }), vi.fn());
      interaction.handleCanvasMouseUp(mouseEvent(), vi.fn());

      expect(locked._w).toBe(100);
      expect(locked._h).toBe(100);
      expect(historyManager.saveChange).not.toHaveBeenCalled();
    });

    it('should defer rendering below the resize threshold and render on mouseup', () => {
      createPage();
      const graphic = createGraphic('g1', 100, 100, 100, 100);
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 200, clientY: 200 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 201, clientY: 201 }), drawCanvas);
      expect(drawCanvas).not.toHaveBeenCalled();

      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);
      expect(drawCanvas).toHaveBeenCalled();
    });

    it('should not save history when the resize ends with unchanged geometry', () => {
      const { historyManager } = createPage();
      const graphic = createGraphic('g1', 100, 100, 100, 100);
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 200, clientY: 200 }));
      interaction.handleCanvasMouseUp(mouseEvent(), vi.fn());

      expect(historyManager.saveChange).not.toHaveBeenCalled();
    });
  });

  describe('control points', () => {
    it('should drag a control point and record its geometry change', () => {
      const { page, historyManager } = createPage();
      const points = [
        { x: 110, y: 110 },
        { x: 150, y: 150 },
      ];
      let graphicRef: any;
      const moveControlPoint = vi.fn((_index: number, _x: number, _y: number) => {
        graphicRef._w = 120;
        graphicRef._h = 130;
      });
      const endControlPointDrag = vi.fn();
      const graphic = createGraphic('g1', 100, 100, 100, 100, {
        points,
        getHitControlPoint: vi.fn(() => 1),
        moveControlPoint,
        endControlPointDrag,
      });
      graphicRef = graphic;
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const setManipulationState = vi.fn();
      const interaction = createInteraction({ setManipulationState });
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 130, clientY: 130 }));
      expect(page.startBatch).toHaveBeenCalledWith('控制点拖动');
      expect(setManipulationState).toHaveBeenCalledWith({ moving: true });

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 140, clientY: 145 }), drawCanvas);
      expect(moveControlPoint).toHaveBeenCalledWith(1, 160, 165);
      expect(drawCanvas).toHaveBeenCalledTimes(1);

      interaction.handleCanvasMouseUp(mouseEvent(), drawCanvas);

      expect(endControlPointDrag).toHaveBeenCalled();
      expect(historyManager.saveChange).toHaveBeenCalledTimes(1);
      expect(historyManager.saveChange.mock.calls[0][0].oldTransform).toMatchObject({
        x: 100,
        y: 100,
        width: 100,
        height: 100,
      });
      expect(historyManager.saveChange.mock.calls[0][0].newTransform).toMatchObject({
        width: 120,
        height: 130,
      });
      expect(page.endBatch).toHaveBeenCalled();
      expect(setManipulationState).toHaveBeenLastCalledWith({ moving: false });
    });

    it('should use logical click coordinates when control point metadata is missing', () => {
      createPage();
      const moveControlPoint = vi.fn();
      const graphic = createGraphic('g1', 100, 100, 100, 100, {
        getHitControlPoint: vi.fn(() => 2),
        moveControlPoint,
        endControlPointDrag: vi.fn(),
      });
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 140, clientY: 130 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 150, clientY: 135 }), vi.fn());

      expect(moveControlPoint).toHaveBeenCalledWith(2, 150, 135);
    });

    it('should fall back to normal moving when no control point is hit', () => {
      createPage();
      const graphic = createGraphic('g1', 100, 100, 100, 100, {
        getHitControlPoint: vi.fn(() => -1),
        moveControlPoint: vi.fn(),
      });
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 160, clientY: 130 }));
      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 180, clientY: 130 }), drawCanvas);

      expect(graphic.moveControlPoint).not.toHaveBeenCalled();
      expect(graphic._x).toBe(120);
    });

    it('should not record history when the control point drag leaves geometry unchanged', () => {
      const { historyManager } = createPage();
      const graphic = createGraphic('g1', 100, 100, 100, 100, {
        getHitControlPoint: vi.fn(() => 0),
        moveControlPoint: vi.fn(),
        endControlPointDrag: vi.fn(),
      });
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 130, clientY: 130 }));
      interaction.handleCanvasMouseUp(mouseEvent(), vi.fn());

      expect(historyManager.saveChange).not.toHaveBeenCalled();
    });

    it('should ignore mousemove drags for an unknown control point graphic', () => {
      createPage();
      const graphic = createGraphic('g1', 100, 100, 100, 100, {
        getHitControlPoint: vi.fn(() => 0),
        moveControlPoint: vi.fn(),
        endControlPointDrag: vi.fn(),
      });
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasMouseDown(mouseEvent({ clientX: 130, clientY: 130 }));
      h.graphicStore.sortedGraphics = [];
      expect(() =>
        interaction.handleCanvasMouseMove(mouseEvent({ clientX: 140, clientY: 140 }), drawCanvas),
      ).not.toThrow();
      expect(graphic.moveControlPoint).not.toHaveBeenCalled();
    });

    it('should update the hover cursor for control-point handles of single selected graphics', () => {
      createPage();
      const graphic = createGraphic('g1', 100, 100, 100, 100);
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const cursorStyle = ref('');
      const hoveredGraphicId = ref('');
      const interaction = createInteraction({ cursorStyle, hoveredGraphicId });

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 100, clientY: 100 }), vi.fn());
      expect(cursorStyle.value).toBe('nwse-resize');

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 200, clientY: 150 }), vi.fn());
      expect(cursorStyle.value).toBe('ew-resize');

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 150, clientY: 130 }), vi.fn());
      expect(cursorStyle.value).toBe('move');
    });

    it('should show a pointer cursor over non-selected graphics', () => {
      createPage();
      const graphic = createGraphic('g1', 100, 100, 100, 100);
      setGraphics([graphic]);
      const cursorStyle = ref('');
      const hoveredGraphicId = ref('');
      const interaction = createInteraction({ cursorStyle, hoveredGraphicId });

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 150, clientY: 150 }), vi.fn());
      expect(cursorStyle.value).toBe('pointer');
      expect(hoveredGraphicId.value).toBe('g1');

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 500, clientY: 500 }), vi.fn());
      expect(cursorStyle.value).toBe('');
      expect(hoveredGraphicId.value).toBe('');
    });

    it('should show resize cursors at the bounding handles of multiple selected graphics', () => {
      createPage();
      const a = createGraphic('g1', 100, 100, 50, 50);
      const b = createGraphic('g2', 200, 200, 50, 50);
      setGraphics([a, b]);
      selectGraphics(['g1', 'g2']);
      const cursorStyle = ref('');
      const interaction = createInteraction({ cursorStyle });

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 250, clientY: 250 }), vi.fn());
      expect(cursorStyle.value).toBe('nwse-resize');

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 175, clientY: 100 }), vi.fn());
      expect(cursorStyle.value).toBe('ns-resize');

      interaction.handleCanvasMouseMove(mouseEvent({ clientX: 250, clientY: 175 }), vi.fn());
      expect(cursorStyle.value).toBe('ew-resize');
    });
  });

  describe('double click control point insertion', () => {
    it('should insert a control point on an interior segment', () => {
      createPage();
      const insertControlPoint = vi.fn();
      const graphic = createGraphic('g1', 100, 100, 100, 100, {
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }, { x: 30, y: 0 }],
        getHitControlPoint: vi.fn(() => 1),
        insertControlPoint,
      });
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleCanvasDoubleClick(mouseEvent({ clientX: 150, clientY: 150 }), drawCanvas);

      expect(insertControlPoint).toHaveBeenCalledWith(1);
      expect(drawCanvas).toHaveBeenCalled();
    });

    it('should allow inserting beyond the last stored point', () => {
      createPage();
      const insertControlPoint = vi.fn();
      const graphic = createGraphic('g1', 100, 100, 100, 100, {
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }, { x: 30, y: 0 }],
        getHitControlPoint: vi.fn(() => 4),
        insertControlPoint,
      });
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();

      interaction.handleCanvasDoubleClick(mouseEvent({ clientX: 150, clientY: 150 }), vi.fn());

      expect(insertControlPoint).toHaveBeenCalledWith(4);
    });

    it('should not insert points at the endpoints', () => {
      createPage();
      const insertControlPoint = vi.fn();
      const graphic = createGraphic('g1', 100, 100, 100, 100, {
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }, { x: 30, y: 0 }],
        getHitControlPoint: vi.fn(() => 0),
        insertControlPoint,
      });
      setGraphics([graphic]);
      selectGraphics(['g1']);
      const interaction = createInteraction();

      interaction.handleCanvasDoubleClick(mouseEvent({ clientX: 150, clientY: 150 }), vi.fn());
      expect(insertControlPoint).not.toHaveBeenCalled();

      graphic.getHitControlPoint.mockReturnValue(3);
      interaction.handleCanvasDoubleClick(mouseEvent({ clientX: 150, clientY: 150 }), vi.fn());
      expect(insertControlPoint).not.toHaveBeenCalled();
    });

    it('should ignore double clicks without a selection or outside graphics', () => {
      createPage();
      const insertControlPoint = vi.fn();
      const graphic = createGraphic('g1', 100, 100, 100, 100, {
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }, { x: 30, y: 0 }],
        getHitControlPoint: vi.fn(() => 1),
        insertControlPoint,
      });
      setGraphics([graphic]);
      const interaction = createInteraction();

      interaction.handleCanvasDoubleClick(mouseEvent({ clientX: 150, clientY: 150 }), vi.fn());
      expect(insertControlPoint).not.toHaveBeenCalled();

      selectGraphics(['g1']);
      interaction.handleCanvasDoubleClick(mouseEvent({ clientX: 500, clientY: 500 }), vi.fn());
      expect(insertControlPoint).not.toHaveBeenCalled();
    });

    it('should ignore double clicks when the canvas is missing', () => {
      createPage();
      document.body.innerHTML = '';
      const interaction = createInteraction();

      expect(() =>
        interaction.handleCanvasDoubleClick(mouseEvent({ clientX: 1, clientY: 1 }), vi.fn()),
      ).not.toThrow();
    });
  });

  describe('group edit delegation and global listeners', () => {
    it('should delegate enter/exit group edit mode to the page', () => {
      const { page } = createPage();
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      interaction.handleEnterGroupEdit('group-1', drawCanvas);
      expect(page.enterGroupEditMode).toHaveBeenCalledWith('group-1');
      expect(drawCanvas).toHaveBeenCalledTimes(1);

      interaction.handleExitGroupEdit(drawCanvas);
      expect(page.exitGroupEditMode).toHaveBeenCalled();
      expect(drawCanvas).toHaveBeenCalledTimes(2);
    });

    it('should ignore group edit delegation when the page does not support it', () => {
      h.pageStore.currentPage = {};
      const interaction = createInteraction();
      const drawCanvas = vi.fn();

      expect(() => interaction.handleEnterGroupEdit('group-1', drawCanvas)).not.toThrow();
      expect(() => interaction.handleExitGroupEdit(drawCanvas)).not.toThrow();
      expect(drawCanvas).not.toHaveBeenCalled();
    });

    it('should register, replace and clean up the global mouseup listener', () => {
      createPage();
      const interaction = createInteraction();
      const first = vi.fn();
      const second = vi.fn();

      interaction.setupGlobalMouseUpListener(first);
      document.dispatchEvent(new MouseEvent('mouseup'));
      expect(first).toHaveBeenCalledTimes(1);

      interaction.setupGlobalMouseUpListener(second);
      document.dispatchEvent(new MouseEvent('mouseup'));
      expect(first).toHaveBeenCalledTimes(1);
      expect(second).toHaveBeenCalledTimes(1);

      interaction.cleanupGlobalMouseUpListener();
      document.dispatchEvent(new MouseEvent('mouseup'));
      expect(second).toHaveBeenCalledTimes(1);

      expect(() => interaction.cleanupGlobalMouseUpListener()).not.toThrow();
    });
  });
});
