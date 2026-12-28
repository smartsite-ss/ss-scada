// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, beforeAll, afterAll, vi } from 'vitest';
import { BasePage } from '../../../graphic-editing/graphic/base/BasePage';
import { BaseGraphic } from '@scada-editor/plugin-sdk';
import { GraphicFactory } from '../../../graphic-editing/graphic/factory/GraphicFactory';
import { eventBus, Events } from '../../../utils/event/eventBus';

class P2Shape extends BaseGraphic {
  static defaultWidth = 100;
  static defaultHeight = 80;

  constructor(x = 0, y = 0, width = 100, height = 80) {
    super('p2-shape', x, y, width, height);
  }

  draw(): void {}
}

function createPage(): BasePage {
  const page = new BasePage();
  page.init({ id: 'p2-page', name: 'P2 Page', width: 1920, height: 1080 });
  return page;
}

function addShape(
  page: BasePage,
  id: string,
  x: number,
  y: number,
  width = 100,
  height = 80,
): P2Shape {
  const graphic = new P2Shape(x, y, width, height);
  graphic.id = id;
  graphic.config.id = id;
  page.addGraphic(graphic as any);
  return graphic;
}

describe('BasePage P2 group edit and transforms', () => {
  let page: BasePage;

  beforeAll(() => {
    if (!GraphicFactory.hasGraphic('p2-shape')) {
      GraphicFactory.registerGraphic('p2-shape', P2Shape, 'P2 Shape', 'test');
    }
  });

  afterAll(() => {
    GraphicFactory.unregisterGraphic('p2-shape');
  });

  beforeEach(() => {
    eventBus.clear();
    page = createPage();
  });

  describe('group edit mode', () => {
    it('should enter group edit mode and select the first group member', () => {
      addShape(page, 'g1', 0, 0);
      addShape(page, 'g2', 100, 0);
      const group = page.groupGraphics(['g1', 'g2']);
      page.selectGraphic('g1');
      const listener = vi.fn();
      eventBus.on(Events.GROUP_EDIT_MODE_CHANGED, listener);

      page.enterGroupEditMode(group.id);

      expect(page.groupEditMode).toEqual({ active: true, groupId: group.id });
      expect(page.selectedGraphicIds).toEqual(['g1']);
      expect(listener).toHaveBeenCalledWith({
        pageId: page.id,
        groupId: group.id,
        active: true,
      });
    });

    it('should enter group edit mode even when the group has no members', () => {
      const listener = vi.fn();
      eventBus.on(Events.GROUP_EDIT_MODE_CHANGED, listener);

      page.enterGroupEditMode('missing-group');

      expect(page.groupEditMode).toEqual({ active: true, groupId: 'missing-group' });
      expect(page.selectedGraphicIds).toEqual([]);
      expect(listener).toHaveBeenCalledWith({
        pageId: page.id,
        groupId: 'missing-group',
        active: true,
      });
    });

    it('should exit group edit mode and reselect every member of the previous group', () => {
      addShape(page, 'g1', 0, 0);
      addShape(page, 'g2', 100, 0);
      addShape(page, 'g3', 200, 0);
      const group = page.groupGraphics(['g1', 'g2']);
      page.enterGroupEditMode(group.id);
      page.clearSelection();
      const listener = vi.fn();
      eventBus.on(Events.GROUP_EDIT_MODE_CHANGED, listener);

      page.exitGroupEditMode();

      expect(page.groupEditMode).toEqual({ active: false, groupId: null });
      expect([...page.selectedGraphicIds].sort()).toEqual(['g1', 'g2']);
      expect(page.selectedGraphicIds).not.toContain('g3');
      expect(listener).toHaveBeenCalledWith({ pageId: page.id, active: false });
    });

    it('should exit gracefully when no group edit mode is active', () => {
      const listener = vi.fn();
      eventBus.on(Events.GROUP_EDIT_MODE_CHANGED, listener);

      page.exitGroupEditMode();

      expect(page.groupEditMode).toEqual({ active: false, groupId: null });
      expect(listener).toHaveBeenCalledWith({ pageId: page.id, active: false });
    });

    it('should toggle group edit mode on and off', () => {
      addShape(page, 'g1', 0, 0);
      addShape(page, 'g2', 100, 0);
      const group = page.groupGraphics(['g1', 'g2']);

      page.toggleGroupEditMode(group.id);
      expect(page.groupEditMode.active).toBe(true);
      expect(page.groupEditMode.groupId).toBe(group.id);

      page.toggleGroupEditMode();
      expect(page.groupEditMode).toEqual({ active: false, groupId: null });
      expect([...page.selectedGraphicIds].sort()).toEqual(['g1', 'g2']);
    });

    it('should ignore toggle when inactive and no group id is provided', () => {
      page.toggleGroupEditMode();
      expect(page.groupEditMode).toEqual({ active: false, groupId: null });
    });

    it('should only select a single graphic instead of the whole group while editing a group', () => {
      addShape(page, 'g1', 0, 0);
      addShape(page, 'g2', 100, 0);
      const group = page.groupGraphics(['g1', 'g2']);
      page.enterGroupEditMode(group.id);
      page.clearSelection();

      page.selectGraphic('g1');

      expect(page.selectedGraphicIds).toEqual(['g1']);
    });

    it('should select the whole group when clicking a member outside group edit mode', () => {
      addShape(page, 'g1', 0, 0);
      addShape(page, 'g2', 100, 0);
      page.groupGraphics(['g1', 'g2']);
      page.clearSelection();

      page.selectGraphic('g2');

      expect([...page.selectedGraphicIds].sort()).toEqual(['g1', 'g2']);
    });

    it('should clear selection when selecting a null id', () => {
      addShape(page, 'g1', 0, 0);
      page.selectGraphic('g1');

      page.selectGraphic(null);

      expect(page.selectedGraphicIds).toEqual([]);
    });

    it('should ignore selecting a non-existent graphic id', () => {
      addShape(page, 'g1', 0, 0);
      page.selectGraphic('g1');

      page.selectGraphic('missing');

      expect(page.selectedGraphicIds).toEqual(['g1']);
    });
  });

  describe('group bounds and transforms', () => {
    it('should compute the union bounds of all group members', () => {
      addShape(page, 'g1', 10, 20, 100, 80);
      addShape(page, 'g2', 200, 150, 50, 40);
      const group = page.groupGraphics(['g1', 'g2']);

      expect(page.getGroupBounds(group.id)).toEqual({
        x: 10,
        y: 20,
        width: 240,
        height: 170,
      });
    });

    it('should return zero bounds for an unknown group', () => {
      expect(page.getGroupBounds('missing-group')).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    });

    it('should move all group members by the given delta and emit group-moved', () => {
      const a = addShape(page, 'g1', 0, 0);
      const b = addShape(page, 'g2', 100, 50);
      const group = page.groupGraphics(['g1', 'g2']);
      const listener = vi.fn();
      eventBus.on('group-moved', listener);

      page.moveGroup(group.id, 15, -20);

      expect(a.getPosition()).toEqual({ x: 15, y: -20 });
      expect(b.getPosition()).toEqual({ x: 115, y: 30 });
      expect(listener).toHaveBeenCalledWith({
        groupId: group.id,
        dx: 15,
        dy: -20,
        pageId: page.id,
      });
    });

    it('should ignore moving an unknown group', () => {
      const a = addShape(page, 'g1', 0, 0);
      page.moveGroup('missing-group', 50, 50);
      expect(a.getPosition()).toEqual({ x: 0, y: 0 });
    });

    it('should scale group members around the group center and emit group-scaled', () => {
      const a = addShape(page, 'g1', 0, 0, 100, 100);
      const b = addShape(page, 'g2', 100, 100, 100, 100);
      const group = page.groupGraphics(['g1', 'g2']);
      const listener = vi.fn();
      eventBus.on('group-scaled', listener);

      page.scaleGroup(group.id, 0.5, 0.5);

      expect(a.getPosition()).toEqual({ x: 50, y: 50 });
      expect(a.getSize()).toEqual({ width: 50, height: 50 });
      expect(b.getPosition()).toEqual({ x: 100, y: 100 });
      expect(b.getSize()).toEqual({ width: 50, height: 50 });
      expect(listener).toHaveBeenCalledWith({
        groupId: group.id,
        scaleX: 0.5,
        scaleY: 0.5,
        pageId: page.id,
      });
    });

    it('should scale around an explicit anchor point', () => {
      const a = addShape(page, 'g1', 10, 10, 20, 20);
      const b = addShape(page, 'g2', 30, 30, 20, 20);
      const group = page.groupGraphics(['g1', 'g2']);

      page.scaleGroup(group.id, 2, 2, 0, 0);

      expect(a.getPosition()).toEqual({ x: 20, y: 20 });
      expect(b.getPosition()).toEqual({ x: 60, y: 60 });
      expect(b.getSize()).toEqual({ width: 40, height: 40 });
    });

    it('should rotate group members around the group center and emit group-rotated', () => {
      const a = addShape(page, 'g1', 0, 0, 100, 50);
      const b = addShape(page, 'g2', 100, 0, 100, 50);
      const group = page.groupGraphics(['g1', 'g2']);
      const listener = vi.fn();
      eventBus.on('group-rotated', listener);

      page.rotateGroup(group.id, 90);

      expect(a.getPosition().x).toBeCloseTo(125, 5);
      expect(a.getPosition().y).toBeCloseTo(-75, 5);
      expect(b.getPosition().x).toBeCloseTo(125, 5);
      expect(b.getPosition().y).toBeCloseTo(25, 5);
      expect(a.config.geometry.rotation).toBeCloseTo(90, 5);
      expect(b.config.geometry.rotation).toBeCloseTo(90, 5);
      expect(listener).toHaveBeenCalledWith({
        groupId: group.id,
        angle: 90,
        pageId: page.id,
      });
    });

    it('should accumulate rotation angles across consecutive rotateGroup calls', () => {
      const a = addShape(page, 'g1', 0, 0, 50, 50);
      const b = addShape(page, 'g2', 50, 0, 50, 50);
      const group = page.groupGraphics(['g1', 'g2']);

      page.rotateGroup(group.id, 45, 0, 0);
      page.rotateGroup(group.id, 45, 0, 0);

      expect(a.config.geometry.rotation).toBeCloseTo(90, 5);
      expect(b.config.geometry.rotation).toBeCloseTo(90, 5);
    });

    it('should ignore rotating an unknown group', () => {
      const a = addShape(page, 'g1', 0, 0);
      page.rotateGroup('missing-group', 90);
      expect(a.config.geometry.rotation ?? 0).toBe(0);
    });

    it('should report group membership correctly', () => {
      addShape(page, 'g1', 0, 0);
      addShape(page, 'g2', 100, 0);
      const group = page.groupGraphics(['g1', 'g2']);

      expect(page.isGroup(group.id)).toBe(true);
      expect(page.isGroup('g1')).toBe(false);
      expect(page.getGroupMembers(group.id).map((g) => g.id)).toEqual(['g1', 'g2']);
    });
  });

  describe('alignment through BasePage', () => {
    it('should no-op alignGraphics when fewer than two graphics are selected', () => {
      const a = addShape(page, 'g1', 100, 100);
      page.selectMultipleGraphics(['g1']);

      page.alignGraphics('left');

      expect(a.getPosition()).toEqual({ x: 100, y: 100 });
    });

    it('should align selected graphics and skip unselected ones', () => {
      const a = addShape(page, 'g1', 100, 10);
      const b = addShape(page, 'g2', 300, 30);
      const c = addShape(page, 'g3', 50, 60);
      page.selectMultipleGraphics(['g1', 'g2']);

      page.alignGraphics('left');

      expect(a.getPosition().x).toBe(100);
      expect(b.getPosition().x).toBe(100);
      expect(c.getPosition().x).toBe(50);
    });

    it('should no-op distributeGraphics when fewer than three graphics are selected', () => {
      const a = addShape(page, 'g1', 0, 0);
      const b = addShape(page, 'g2', 300, 0);
      page.selectMultipleGraphics(['g1', 'g2']);

      page.distributeGraphics('horizontal');

      expect(a.getPosition().x).toBe(0);
      expect(b.getPosition().x).toBe(300);
    });

    it('should distribute three selected graphics horizontally', () => {
      const a = addShape(page, 'g1', 0, 0);
      const b = addShape(page, 'g2', 400, 0);
      const c = addShape(page, 'g3', 500, 0);
      page.selectMultipleGraphics(['g1', 'g2', 'g3']);

      page.distributeGraphics('horizontal');

      expect(a.getPosition().x).toBe(0);
      expect(b.getPosition().x).toBe(250);
      expect(c.getPosition().x).toBe(500);
    });

    it('should no-op adjustSpacing when fewer than two graphics are selected', () => {
      const a = addShape(page, 'g1', 10, 10);
      page.selectMultipleGraphics(['g1']);

      page.adjustSpacing(20, 'horizontal');

      expect(a.getPosition()).toEqual({ x: 10, y: 10 });
    });

    it('should adjust spacing between selected graphics', () => {
      const a = addShape(page, 'g1', 50, 0, 100, 40);
      const b = addShape(page, 'g2', 10, 10, 60, 40);
      const c = addShape(page, 'g3', 500, 20, 80, 40);
      page.selectMultipleGraphics(['g1', 'g2', 'g3']);

      page.adjustSpacing(20, 'horizontal');

      expect(a.getPosition().x).toBe(90);
      expect(b.getPosition().x).toBe(10);
      expect(c.getPosition().x).toBe(210);
      expect(c.getPosition().y).toBe(20);
    });
  });

  describe('cutSelectedGraphics boundaries', () => {
    it('should return an empty array when nothing is selected', () => {
      addShape(page, 'g1', 0, 0);
      expect(page.cutSelectedGraphics()).toEqual([]);
    });

    it('should remove selected graphics, clear selection and return serialized clones', () => {
      addShape(page, 'g1', 0, 0);
      addShape(page, 'g2', 120, 0);
      addShape(page, 'g3', 240, 0);
      page.selectMultipleGraphics(['g1', 'g3']);

      const cut = page.cutSelectedGraphics();

      expect(cut.map((g) => g.id).sort()).toEqual(['g1', 'g3']);
      expect(page.findGraphicById('g1')).toBeNull();
      expect(page.findGraphicById('g3')).toBeNull();
      expect(page.findGraphicById('g2')).not.toBeNull();
      expect(page.selectedGraphicIds).toEqual([]);
    });

    it('should skip stale selection ids that no longer exist on the page', () => {
      addShape(page, 'g1', 0, 0);
      page.selectMultipleGraphics(['g1']);
      page.getSelectionManager().addToSelection('ghost-id');

      const cut = page.cutSelectedGraphics();

      expect(cut).toHaveLength(1);
      expect(cut[0].id).toBe('g1');
      expect(page.findGraphicById('g1')).toBeNull();
    });
  });

  describe('duplicateGraphic extra boundaries', () => {
    it('should assign unique ids to repeated duplicates of the same graphic', () => {
      const original = addShape(page, 'orig', 10, 10);

      const first = page.duplicateGraphic('orig');
      const second = page.duplicateGraphic('orig');

      expect(first).not.toBeNull();
      expect(second).not.toBeNull();
      expect(first!.id).not.toBe('orig');
      expect(second!.id).not.toBe(first!.id);
      expect(page.graphics).toHaveLength(3);
      expect(page.findGraphicById('orig')).toBe(original);
    });

    it('should render the duplicate above the original in sorted order', () => {
      addShape(page, 'orig', 0, 0);
      const duplicate = page.duplicateGraphic('orig')!;
      const original = page.findGraphicById('orig')!;

      const sorted = page.getSortedGraphics().map((g) => g.id);
      expect(sorted.indexOf(duplicate.id)).toBeGreaterThan(sorted.indexOf(original.id));
    });
  });
});
