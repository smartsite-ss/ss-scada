// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach } from 'vitest';
import { AlignmentManager } from '../../../../src/graphic-editing/managers/AlignmentManager';

interface MockGraphic {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  locked: boolean;
  getPosition: () => { x: number; y: number };
  setPosition: (x: number, y: number) => void;
  getSize: () => { width: number; height: number };
  setSize: (width: number, height: number) => void;
  getLocked: () => boolean;
  setLocked: (locked: boolean) => void;
}

function createGraphic(
  id: string,
  x: number,
  y: number,
  width = 100,
  height = 80,
  locked = false,
): MockGraphic {
  const graphic: MockGraphic = {
    id,
    x,
    y,
    width,
    height,
    locked,
    getPosition: () => ({ x: graphic.x, y: graphic.y }),
    setPosition: (newX: number, newY: number) => {
      graphic.x = newX;
      graphic.y = newY;
    },
    getSize: () => ({ width: graphic.width, height: graphic.height }),
    setSize: (newWidth: number, newHeight: number) => {
      graphic.width = newWidth;
      graphic.height = newHeight;
    },
    getLocked: () => graphic.locked,
    setLocked: (value: boolean) => {
      graphic.locked = value;
    },
  };
  return graphic;
}

function asGraphics(graphics: MockGraphic[]): any[] {
  return graphics as any[];
}

describe('AlignmentManager P2 boundaries', () => {
  let manager: AlignmentManager;

  beforeEach(() => {
    manager = new AlignmentManager();
  });

  describe('minimum selection guards', () => {
    it('should ignore empty and single-graphic input for every alignment method', () => {
      const single = createGraphic('g1', 10, 20, 100, 80);
      const methods = [
        'alignLeft', 'alignRight', 'alignTop', 'alignBottom', 'alignCenter', 'alignMiddle',
        'makeSameWidth', 'makeSameHeight', 'makeSameSize',
      ] as const;

      for (const method of methods) {
        manager[method]([]);
        manager[method](asGraphics([single]));
        expect(single.x).toBe(10);
        expect(single.y).toBe(20);
        expect(single.width).toBe(100);
        expect(single.height).toBe(80);
      }
    });

    it('should require at least three graphics for distribution methods', () => {
      const a = createGraphic('a', 0, 0);
      const b = createGraphic('b', 300, 300);
      manager.distributeHorizontal(asGraphics([a, b]));
      manager.distributeVertical(asGraphics([a, b]));
      expect(a.x).toBe(0);
      expect(b.x).toBe(300);
      expect(a.y).toBe(0);
      expect(b.y).toBe(300);
    });

    it('should ignore adjustSpacing with fewer than two graphics', () => {
      const single = createGraphic('g1', 25, 35);
      manager.adjustSpacing([], 10, 'horizontal');
      manager.adjustSpacing(asGraphics([single]), 10, 'vertical');
      expect(single.x).toBe(25);
      expect(single.y).toBe(35);
    });
  });

  describe('invalid geometry filtering', () => {
    it('should skip graphics whose geometry access throws', () => {
      const valid = createGraphic('a', 100, 0);
      const broken: any = {
        getLocked: () => false,
        getPosition: () => {
          throw new Error('broken position');
        },
        getSize: () => ({ width: 10, height: 10 }),
      };
      manager.alignLeft(asGraphics([valid, broken]));
      expect(valid.x).toBe(100);
    });

    it('should skip graphics with non-numeric geometry fields', () => {
      const validA = createGraphic('a', 120, 0);
      const validB = createGraphic('b', 40, 0);
      const invalid: any = {
        getLocked: () => false,
        getPosition: () => ({ x: '0', y: 0 }),
        getSize: () => ({ width: 10, height: 10 }),
      };
      manager.alignLeft(asGraphics([validA, validB, invalid]));
      expect(validA.x).toBe(40);
      expect(validB.x).toBe(40);
      expect(invalid.getPosition().x).toBe('0');
    });

    it('should no-op when filtering leaves fewer than two valid graphics', () => {
      const valid = createGraphic('a', 10, 10);
      const broken: any = {
        getLocked: () => false,
        getPosition: () => ({ x: 'invalid', y: 0 }),
        getSize: () => ({ width: 10, height: 10 }),
      };
      manager.alignLeft(asGraphics([valid, broken]));
      expect(valid.x).toBe(10);
    });
  });

  describe('alignLeft / alignRight', () => {
    it('should align left edges to the minimum x while keeping y unchanged', () => {
      const a = createGraphic('a', 100, 20);
      const b = createGraphic('b', 300, 60);
      manager.alignLeft(asGraphics([a, b]));
      expect(a.x).toBe(100);
      expect(b.x).toBe(100);
      expect(a.y).toBe(20);
      expect(b.y).toBe(60);
    });

    it('should include locked graphics in the left reference but not move them', () => {
      const locked = createGraphic('locked', 20, 0, 100, 80, true);
      const movable = createGraphic('movable', 200, 0);
      manager.alignLeft(asGraphics([locked, movable]));
      expect(locked.x).toBe(20);
      expect(movable.x).toBe(20);
    });

    it('should align right edges to the maximum right boundary', () => {
      const a = createGraphic('a', 0, 10, 100, 80);
      const b = createGraphic('b', 50, 30, 200, 40);
      const c = createGraphic('c', 10, 50, 50, 20);
      manager.alignRight(asGraphics([a, b, c]));
      expect(a.x).toBe(150);
      expect(b.x).toBe(50);
      expect(c.x).toBe(200);
      expect(a.y).toBe(10);
    });

    it('should keep a locked graphic as right reference without moving it', () => {
      const locked = createGraphic('locked', 400, 0, 100, 50, true);
      const movable = createGraphic('movable', 10, 0, 100, 50);
      manager.alignRight(asGraphics([locked, movable]));
      expect(locked.x).toBe(400);
      expect(movable.x).toBe(400);
    });

    it('should keep a locked right-most graphic fixed while others move to its edge', () => {
      const movable = createGraphic('movable', 0, 0, 100, 50);
      const locked = createGraphic('locked', 500, 0, 50, 50, true);
      manager.alignRight(asGraphics([movable, locked]));
      expect(locked.x).toBe(500);
      expect(movable.x).toBe(450);
    });
  });

  describe('alignTop / alignBottom', () => {
    it('should align top edges to the minimum y', () => {
      const a = createGraphic('a', 10, 50);
      const b = createGraphic('b', 90, 15);
      manager.alignTop(asGraphics([a, b]));
      expect(a.y).toBe(15);
      expect(b.y).toBe(15);
      expect(a.x).toBe(10);
    });

    it('should align bottom edges to the maximum bottom boundary', () => {
      const a = createGraphic('a', 0, 0, 50, 100);
      const b = createGraphic('b', 0, 40, 50, 30);
      manager.alignBottom(asGraphics([a, b]));
      expect(a.y).toBe(0);
      expect(b.y).toBe(70);
    });

    it('should skip locked graphics when aligning vertically', () => {
      const locked = createGraphic('locked', 0, 5, 50, 50, true);
      const movable = createGraphic('movable', 0, 200, 50, 50);
      manager.alignTop(asGraphics([locked, movable]));
      expect(locked.y).toBe(5);
      expect(movable.y).toBe(5);
    });
  });

  describe('alignCenter / alignMiddle', () => {
    it('should align horizontal centers to the overall bounding center', () => {
      const a = createGraphic('a', 0, 0, 100, 50);
      const b = createGraphic('b', 300, 0, 100, 50);
      manager.alignCenter(asGraphics([a, b]));

      const boundsCenter = (0 + 400) / 2;
      expect(a.x).toBe(boundsCenter - 50);
      expect(b.x).toBe(boundsCenter - 50);
      expect(a.y).toBe(0);
    });

    it('should align vertical middles to the overall bounding middle', () => {
      const a = createGraphic('a', 0, 0, 50, 100);
      const b = createGraphic('b', 0, 300, 50, 100);
      manager.alignMiddle(asGraphics([a, b]));

      const boundsMiddle = (0 + 400) / 2;
      expect(a.y).toBe(boundsMiddle - 50);
      expect(b.y).toBe(boundsMiddle - 50);
      expect(a.x).toBe(0);
    });

    it('should respect locked reference graphics for center alignment', () => {
      const locked = createGraphic('locked', 100, 0, 100, 50, true);
      const movable = createGraphic('movable', 400, 0, 100, 50);
      manager.alignCenter(asGraphics([locked, movable]));
      const boundsCenter = (100 + 500) / 2;
      expect(locked.x).toBe(100);
      expect(movable.x).toBe(boundsCenter - 50);
    });
  });

  describe('distributeHorizontal / distributeVertical', () => {
    it('should sort unsorted input and distribute middle graphics with a uniform gap', () => {
      const right = createGraphic('right', 500, 10, 100, 50);
      const left = createGraphic('left', 0, 10, 100, 50);
      const middle = createGraphic('middle', 400, 10, 100, 50);
      manager.distributeHorizontal(asGraphics([right, left, middle]));

      expect(left.x).toBe(0);
      expect(right.x).toBe(500);
      expect(middle.x).toBe(250);
    });

    it('should support negative gaps when the span overlaps the elements', () => {
      const first = createGraphic('first', 0, 0, 100, 40);
      const middle = createGraphic('middle', 10, 0, 100, 40);
      const last = createGraphic('last', 50, 0, 100, 40);
      manager.distributeHorizontal(asGraphics([first, middle, last]));

      expect(first.x).toBe(0);
      expect(last.x).toBe(50);
      expect(middle.x).toBe(25);
    });

    it('should not move a locked middle graphic', () => {
      const first = createGraphic('first', 0, 0, 100, 40);
      const locked = createGraphic('locked', 30, 0, 100, 40, true);
      const last = createGraphic('last', 400, 0, 100, 40);
      manager.distributeHorizontal(asGraphics([first, locked, last]));

      expect(locked.x).toBe(30);
      expect(last.x).toBe(400);
    });

    it('should distribute vertically with uniform gap and preserve x', () => {
      const bottom = createGraphic('bottom', 15, 600, 40, 100);
      const top = createGraphic('top', 15, 0, 40, 100);
      const middle = createGraphic('middle', 15, 100, 40, 100);
      manager.distributeVertical(asGraphics([bottom, middle, top]));

      expect(top.y).toBe(0);
      expect(bottom.y).toBe(600);
      expect(middle.y).toBe(300);
      expect(middle.x).toBe(15);
    });

    it('should support negative vertical gaps', () => {
      const first = createGraphic('first', 0, 0, 40, 100);
      const middle = createGraphic('middle', 0, 5, 40, 100);
      const last = createGraphic('last', 0, 50, 40, 100);
      manager.distributeVertical(asGraphics([first, middle, last]));

      expect(middle.y).toBe(25);
      expect(last.y).toBe(50);
    });

    it('should not move a locked middle graphic in vertical distribution', () => {
      const first = createGraphic('first', 0, 0, 40, 100);
      const locked = createGraphic('locked', 0, 20, 40, 100, true);
      const last = createGraphic('last', 0, 500, 40, 100);
      manager.distributeVertical(asGraphics([first, locked, last]));

      expect(locked.y).toBe(20);
      expect(last.y).toBe(500);
    });
  });

  describe('makeSameWidth / makeSameHeight / makeSameSize', () => {
    it('should resize all unlocked graphics to the maximum width', () => {
      const a = createGraphic('a', 0, 0, 80, 40);
      const b = createGraphic('b', 0, 0, 200, 60);
      const c = createGraphic('c', 0, 0, 120, 20);
      manager.makeSameWidth(asGraphics([a, b, c]));

      expect(a.width).toBe(200);
      expect(b.width).toBe(200);
      expect(c.width).toBe(200);
      expect(a.height).toBe(40);
      expect(b.height).toBe(60);
      expect(c.height).toBe(20);
    });

    it('should use locked graphics as width reference without resizing them', () => {
      const locked = createGraphic('locked', 0, 0, 300, 50, true);
      const movable = createGraphic('movable', 0, 0, 100, 50);
      manager.makeSameWidth(asGraphics([locked, movable]));

      expect(locked.width).toBe(300);
      expect(movable.width).toBe(300);
    });

    it('should resize all unlocked graphics to the maximum height', () => {
      const a = createGraphic('a', 0, 0, 50, 30);
      const b = createGraphic('b', 0, 0, 70, 160);
      manager.makeSameHeight(asGraphics([a, b]));

      expect(a.height).toBe(160);
      expect(b.height).toBe(160);
      expect(a.width).toBe(50);
      expect(b.width).toBe(70);
    });

    it('should apply the independent max width and max height for makeSameSize', () => {
      const a = createGraphic('a', 0, 0, 300, 20);
      const b = createGraphic('b', 0, 0, 100, 250);
      manager.makeSameSize(asGraphics([a, b]));

      expect(a.width).toBe(300);
      expect(a.height).toBe(250);
      expect(b.width).toBe(300);
      expect(b.height).toBe(250);
    });

    it('should not resize locked graphics in makeSameSize', () => {
      const locked = createGraphic('locked', 0, 0, 400, 300, true);
      const movable = createGraphic('movable', 0, 0, 100, 100);
      manager.makeSameSize(asGraphics([locked, movable]));

      expect(locked.width).toBe(400);
      expect(locked.height).toBe(300);
      expect(movable.width).toBe(400);
      expect(movable.height).toBe(300);
    });
  });

  describe('adjustSpacing', () => {
    it('should lay out horizontal graphics with the requested spacing', () => {
      const a = createGraphic('a', 50, 10, 100, 40);
      const b = createGraphic('b', 400, 20, 60, 40);
      const c = createGraphic('c', 700, 30, 80, 40);
      manager.adjustSpacing(asGraphics([c, a, b]), 20, 'horizontal');

      expect(a.x).toBe(50);
      expect(b.x).toBe(170);
      expect(c.x).toBe(250);
      expect(b.y).toBe(20);
      expect(c.y).toBe(30);
    });

    it('should lay out vertical graphics with the requested spacing', () => {
      const a = createGraphic('a', 10, 0, 40, 50);
      const b = createGraphic('b', 20, 300, 40, 30);
      const c = createGraphic('c', 30, 600, 40, 70);
      manager.adjustSpacing(asGraphics([b, c, a]), 15, 'vertical');

      expect(a.y).toBe(0);
      expect(b.y).toBe(65);
      expect(c.y).toBe(110);
      expect(b.x).toBe(20);
    });

    it('should skip locked graphics but keep their actual bounds for subsequent spacing', () => {
      const first = createGraphic('first', 0, 0, 100, 50);
      const locked = createGraphic('locked', 50, 0, 100, 50, true);
      const last = createGraphic('last', 500, 0, 100, 50);
      manager.adjustSpacing(asGraphics([first, locked, last]), 10, 'horizontal');

      expect(first.x).toBe(0);
      expect(locked.x).toBe(50);
      expect(last.x).toBe(160);
    });

    it('should support zero and negative spacing', () => {
      const a = createGraphic('a', 0, 0, 100, 50);
      const b = createGraphic('b', 300, 0, 100, 50);
      manager.adjustSpacing(asGraphics([a, b]), 0, 'horizontal');
      expect(b.x).toBe(100);

      manager.adjustSpacing(asGraphics([a, b]), -20, 'horizontal');
      expect(b.x).toBe(80);
    });

    it('should support negative vertical spacing', () => {
      const a = createGraphic('a', 0, 0, 50, 100);
      const b = createGraphic('b', 0, 300, 50, 100);
      manager.adjustSpacing(asGraphics([a, b]), -30, 'vertical');
      expect(b.y).toBe(70);
    });
  });
});
