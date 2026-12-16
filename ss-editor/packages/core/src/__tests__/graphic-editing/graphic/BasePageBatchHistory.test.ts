// Copyright (c) 2025 Smart Site Team
// Regression tests for P0-1: batch operations must be undoable as one step.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { BasePage } from '../../../graphic-editing/graphic/base/BasePage';
import { BaseGraphic } from '@scada-editor/plugin-sdk';
import { GraphicFactory } from '../../../graphic-editing/graphic/factory/GraphicFactory';

class TestShape extends BaseGraphic {
  constructor(x = 0, y = 0, width = 100, height = 80) {
    super('batch-test-shape', x, y, width, height);
  }
  draw(_ctx: CanvasRenderingContext2D): void {}
}

describe('BasePage batch history (P0-1)', () => {
  let page: BasePage;

  beforeAll(() => {
    if (!GraphicFactory.hasGraphic('batch-test-shape')) {
      GraphicFactory.registerGraphic('batch-test-shape', TestShape, 'Batch Test Shape', 'test');
    }
  });

  afterAll(() => {
    GraphicFactory.unregisterGraphic('batch-test-shape');
  });

  beforeEach(() => {
    page = new BasePage();
    page.init({ id: 'batch-history-page', name: 'Batch History', width: 1920, height: 1080 });
    const g1 = new TestShape(0, 0, 100, 80);
    const g2 = new TestShape(200, 50, 100, 80);
    g1.id = 'g-0';
    g2.id = 'g-1';
    page.addGraphic(g1 as any, true, false);
    page.addGraphic(g2 as any, true, false);
    page.getSelectionManager().select(g1.id);
    page.getSelectionManager().select(g2.id);
  });

  const transformOf = (id: string) => {
    const g = page.findGraphicById(id)!;
    const geometry = g.config.geometry;
    return { x: geometry.x, y: geometry.y, width: geometry.width, height: geometry.height, rotation: geometry.rotation };
  };

  it('batchScale is undoable and redoable as a single step', () => {
    const before = [transformOf('g-0'), transformOf('g-1')];
    page.batchScale(2, 2, { x: 0, y: 0 });
    expect(page.canUndo()).toBe(true);
    expect(transformOf('g-0').width).toBeCloseTo(200, 2);
    page.undo();
    expect(transformOf('g-0')).toEqual(before[0]);
    expect(transformOf('g-1')).toEqual(before[1]);
    page.redo();
    expect(transformOf('g-0').width).toBeCloseTo(200, 2);
  });

  it('batchRotate is undoable and redoable', () => {
    const before = transformOf('g-0').rotation;
    page.batchRotate(45);
    expect(transformOf('g-0').rotation).toBeCloseTo((before + 45) % 360, 2);
    page.undo();
    expect(transformOf('g-0').rotation).toBeCloseTo(before, 2);
  });

  it('batchApplyStyle records history and restores the original style', () => {
    const g = page.findGraphicById('g-0')!;
    const before = JSON.parse(JSON.stringify(g.getStyle()));
    page.batchApplyStyle({ fillColor: '#ff0000' } as any);
    expect((g.getStyle() as any).fillColor).toBe('#ff0000');
    page.undo();
    expect(g.getStyle()).toEqual(before);
  });

  it('smartPaste adds duplicates selects them and is undoable by one step', () => {
    const selected = page.selectedGraphicIds.length;
    const result = page.smartPaste({ direction: 'horizontal', spacing: 20, count: 1 });
    expect(result).toHaveLength(selected);
    expect(page.graphics.length).toBe(2 + selected);
    expect(page.selectedGraphicIds.sort()).toEqual(result.map((g) => g.id).sort());
    expect(page.canUndo()).toBe(true);
    page.undo();
    expect(page.graphics.length).toBe(2);
  });

  it('empty selection is a no-op without history', () => {
    page.getSelectionManager().clear();
    const historyLength = (page as any).historyManager.history.length;
    page.batchScale(2, 2);
    page.batchRotate(45);
    expect((page as any).historyManager.history.length).toBe(historyLength);
    expect(page.canUndo()).toBe(false);
  });
});
