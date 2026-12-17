// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ref } from 'vue';
import { useDragDrop } from './useDragDrop';

const {
  mockWidgetTemplateMime,
  mockEmitWidgetTemplateDrop,
  mockSmartAlignManager,
  mockGridSnapManager,
  mockDisplayToLogical,
  mockGraphicStore,
  mockPageStore,
} = vi.hoisted(() => {
  const smartAlignManager = {
    detectAlignTargets: vi.fn(),
    applyAlignment: vi.fn(),
  };
  const gridSnapManager = {
    snapPosition: vi.fn(),
  };
  return {
    mockWidgetTemplateMime: 'application/x-scada-widget-template',
    mockEmitWidgetTemplateDrop: vi.fn(),
    mockSmartAlignManager: smartAlignManager,
    mockGridSnapManager: gridSnapManager,
    mockDisplayToLogical: vi.fn((pos: any) => pos),
    mockGraphicStore: {
      sortedGraphics: [] as any[],
      selectedGraphics: [] as any[],
    },
    mockPageStore: {
      currentPageScaleFactor: 1,
      currentPage: {
        getSmartAlignManager: () => smartAlignManager as any,
        getGridSnapManager: () => gridSnapManager as any,
      } as any,
    },
  };
});

vi.mock('@scada-editor/core', () => ({
  usePageStore: () => mockPageStore,
  useGraphicStore: () => mockGraphicStore,
  displayToLogical: (pos: any, viewState: any) => mockDisplayToLogical(pos, viewState),
}));

vi.mock('../../canvas-page/templates/widget-template-drop-bus', () => ({
  emitWidgetTemplateDrop: (payload: any) => mockEmitWidgetTemplateDrop(payload),
  WIDGET_TEMPLATE_MIME: mockWidgetTemplateMime,
}));

function createOptions() {
  return { panX: ref(0), panY: ref(0) } as any;
}

function makeGraphic(id = 'g1') {
  return {
    id,
    config: { locked: false, visible: true, zIndex: 1 },
    getPosition: vi.fn(() => ({ x: 100, y: 50 })),
    setPosition: vi.fn(),
  };
}

function stubCanvas(left = 10, top = 20) {
  const canvas = {
    getBoundingClientRect: () => ({ left, top, width: 800, height: 600 }),
  };
  vi.spyOn(document, 'querySelector').mockReturnValue(canvas as any);
  return canvas;
}

function makeDragEvent(clientX: number, clientY: number, data: Record<string, string> = {}) {
  return {
    clientX,
    clientY,
    dataTransfer: {
      getData: vi.fn((type: string) => data[type] ?? ''),
      setData: vi.fn(),
      dropEffect: 'none',
      effectAllowed: 'all',
    },
    currentTarget: {
      getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 600 }),
    },
    preventDefault: vi.fn(),
  } as any;
}

describe('useDragDrop', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPageStore.currentPageScaleFactor = 1;
    mockPageStore.currentPage.getSmartAlignManager = () => mockSmartAlignManager as any;
    mockPageStore.currentPage.getGridSnapManager = () => mockGridSnapManager as any;
    mockGraphicStore.sortedGraphics = [];
    mockGraphicStore.selectedGraphics = [];
    mockDisplayToLogical.mockImplementation((pos: any) => pos);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('state and grid snapping', () => {
    it('starts with grid snapping enabled and a grid size of 20', () => {
      const dd = useDragDrop(createOptions());
      expect(dd.snapToGrid.value).toBe(true);
      expect(dd.gridSize.value).toBe(20);
    });

    it('toggles snapToGrid on demand', () => {
      const dd = useDragDrop(createOptions());
      dd.toggleSnapToGrid();
      expect(dd.snapToGrid.value).toBe(false);
      dd.toggleSnapToGrid();
      expect(dd.snapToGrid.value).toBe(true);
    });

    it('snaps positions to the nearest grid point when enabled', () => {
      const dd = useDragDrop(createOptions());
      expect(dd.snapToGridPosition(33, 47)).toEqual({ x: 40, y: 40 });
    });

    it('keeps raw positions when snapping is disabled', () => {
      const dd = useDragDrop(createOptions());
      dd.toggleSnapToGrid();
      expect(dd.snapToGridPosition(33, 47)).toEqual({ x: 33, y: 47 });
    });

    it('reads the current page scale factor', () => {
      mockPageStore.currentPageScaleFactor = 0.5;
      const dd = useDragDrop(createOptions());
      expect(dd.getScale()).toBe(0.5);
    });
  });

  describe('isGraphicLocked', () => {
    it('returns the locked flag of a known graphic', () => {
      const graphic = makeGraphic();
      graphic.config.locked = true;
      mockGraphicStore.sortedGraphics = [graphic];
      expect(useDragDrop(createOptions()).isGraphicLocked('g1')).toBe(true);
    });

    it('returns false for an unknown graphic', () => {
      expect(useDragDrop(createOptions()).isGraphicLocked('missing')).toBe(false);
    });
  });

  describe('handleGraphicDrag priority', () => {
    it('does nothing when the design canvas is not present', () => {
      vi.spyOn(document, 'querySelector').mockReturnValue(null);
      const dd = useDragDrop(createOptions());
      const draw = vi.fn();
      dd.handleGraphicDrag({ clientX: 110, clientY: 100 } as any, draw);
      expect(draw).not.toHaveBeenCalled();
    });

    it('does nothing when no graphic is selected', () => {
      stubCanvas();
      const dd = useDragDrop(createOptions());
      const draw = vi.fn();
      dd.handleGraphicDrag({ clientX: 110, clientY: 100 } as any, draw);
      expect(draw).not.toHaveBeenCalled();
    });

    it('applies smart alignment first and skips manual positioning', () => {
      stubCanvas();
      const graphic = makeGraphic();
      mockGraphicStore.selectedGraphics = [graphic];
      mockGraphicStore.sortedGraphics = [graphic];
      const target = { type: 'left' };
      mockSmartAlignManager.detectAlignTargets.mockReturnValue([target]);

      const dd = useDragDrop(createOptions());
      const draw = vi.fn();
      dd.handleGraphicDrag({ clientX: 110, clientY: 100 } as any, draw);
      dd.handleGraphicDrag({ clientX: 130, clientY: 120 } as any, draw);

      expect(mockSmartAlignManager.detectAlignTargets).toHaveBeenCalled();
      expect(mockSmartAlignManager.applyAlignment).toHaveBeenCalledWith(graphic, target);
      expect(graphic.setPosition).not.toHaveBeenCalled();
      expect(dd.alignTargets.value).toEqual([target]);
      expect(draw).toHaveBeenCalledTimes(2);
    });

    it('falls back to grid snap manager when no alignment target exists', () => {
      stubCanvas();
      const graphic = makeGraphic();
      mockGraphicStore.selectedGraphics = [graphic];
      mockGraphicStore.sortedGraphics = [graphic];
      mockSmartAlignManager.detectAlignTargets.mockReturnValue([]);
      const snapTarget = { type: 'grid' };
      mockGridSnapManager.snapPosition.mockReturnValue({ x: 140, y: 60, targets: [snapTarget] });

      const dd = useDragDrop(createOptions());
      dd.handleGraphicDrag({ clientX: 110, clientY: 100 } as any, vi.fn());
      dd.handleGraphicDrag({ clientX: 130, clientY: 120 } as any, vi.fn());

      expect(mockGridSnapManager.snapPosition).toHaveBeenCalled();
      expect(graphic.setPosition).toHaveBeenCalledWith(140, 60);
      expect(mockSmartAlignManager.applyAlignment).not.toHaveBeenCalled();
      expect(dd.snapTargets.value).toEqual([snapTarget]);
    });

    it('uses logical delta and grid snapping when no manager produces a target', () => {
      stubCanvas();
      const graphic = makeGraphic();
      mockGraphicStore.selectedGraphics = [graphic];
      mockGraphicStore.sortedGraphics = [graphic];
      mockPageStore.currentPage.getSmartAlignManager = () => null;
      mockPageStore.currentPage.getGridSnapManager = () => null;

      const dd = useDragDrop(createOptions());
      const draw = vi.fn();
      dd.handleGraphicDrag({ clientX: 110, clientY: 100 } as any, draw);
      dd.handleGraphicDrag({ clientX: 130, clientY: 120 } as any, draw);

      expect(graphic.getPosition).toHaveBeenCalledTimes(1);
      expect(graphic.setPosition).toHaveBeenLastCalledWith(120, 80);
      expect(draw).toHaveBeenCalledTimes(2);
    });

    it('clears alignment and snap indicators together with drag state', () => {
      stubCanvas();
      const graphic = makeGraphic();
      mockGraphicStore.selectedGraphics = [graphic];
      mockGraphicStore.sortedGraphics = [graphic];
      mockSmartAlignManager.detectAlignTargets.mockReturnValue([{ type: 'left' }]);

      const dd = useDragDrop(createOptions());
      dd.handleGraphicDrag({ clientX: 110, clientY: 100 } as any, vi.fn());
      expect(dd.alignTargets.value.length).toBeGreaterThan(0);

      dd.clearAlignAndSnapIndicators();
      expect(dd.alignTargets.value).toEqual([]);
      expect(dd.snapTargets.value).toEqual([]);

      dd.resetDragState();
      expect(dd.alignTargets.value).toEqual([]);
    });
  });

  describe('handleDragOver', () => {
    it('prevents default and sets the copy drop effect', () => {
      const event = makeDragEvent(0, 0);
      useDragDrop(createOptions()).handleDragOver(event);
      expect(event.preventDefault).toHaveBeenCalled();
      expect(event.dataTransfer.dropEffect).toBe('copy');
    });
  });

  describe('handleDrop', () => {
    it('delegates a widget-template drop and does not add a graphic', () => {
      const event = makeDragEvent(110, 100, { [mockWidgetTemplateMime]: 'tpl-1' });
      const dd = useDragDrop(createOptions());
      const addGraphic = vi.fn();
      const draw = vi.fn();

      dd.handleDrop(event, addGraphic, draw);

      expect(event.preventDefault).toHaveBeenCalled();
      expect(mockEmitWidgetTemplateDrop).toHaveBeenCalledWith({
        templateId: 'tpl-1',
        logicalPos: { x: 100, y: 80 },
      });
      expect(addGraphic).not.toHaveBeenCalled();
      expect(draw).not.toHaveBeenCalled();
    });

    it('adds a graphic at the snapped logical drop position', () => {
      const event = makeDragEvent(110, 100, { 'text/plain': 'button' });
      const dd = useDragDrop(createOptions());
      const addGraphic = vi.fn();
      const draw = vi.fn();

      dd.handleDrop(event, addGraphic, draw);

      expect(addGraphic).toHaveBeenCalledWith('button', 60, 60);
      expect(draw).toHaveBeenCalledTimes(1);
      expect(mockEmitWidgetTemplateDrop).not.toHaveBeenCalled();
    });

    it('passes scale and pan offset to displayToLogical', () => {
      const dd = useDragDrop({ panX: ref(50), panY: ref(-20) } as any);
      const addGraphic = vi.fn();
      dd.handleDrop(makeDragEvent(110, 100, { 'text/plain': 'gauge' }), addGraphic, vi.fn());

      expect(mockDisplayToLogical).toHaveBeenCalledWith(
        { x: 100, y: 80 },
        { scale: 1, offset: { x: 50, y: -20 } },
      );
    });

    it('ignores a drop without widget-template or graphic-type data', () => {
      const dd = useDragDrop(createOptions());
      const addGraphic = vi.fn();
      const draw = vi.fn();
      dd.handleDrop(makeDragEvent(110, 100), addGraphic, draw);
      expect(addGraphic).not.toHaveBeenCalled();
      expect(draw).not.toHaveBeenCalled();
      expect(mockEmitWidgetTemplateDrop).not.toHaveBeenCalled();
    });
  });
});
