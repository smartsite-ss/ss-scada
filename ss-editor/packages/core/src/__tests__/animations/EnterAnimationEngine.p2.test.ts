// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EnterAnimationEngine } from '../../animations/EnterAnimationEngine';
import { EASING } from '../../animations/easing';
import { BaseGraphic } from '@scada-editor/plugin-sdk';
import type { IAnimation } from '@scada-editor/plugin-sdk';

class AnimShape extends BaseGraphic {
  constructor(x = 0, y = 0, width = 100, height = 100) {
    super('anim-shape', x, y, width, height);
  }

  draw(): void {}
}

function createAnimatedGraphic(id: string, animation?: Partial<IAnimation> | null): AnimShape {
  const graphic = new AnimShape();
  graphic.id = id;
  graphic.config.id = id;
  if (animation === null) {
    graphic.animation = undefined;
  } else {
    graphic.animation = {
      enabled: true,
      type: 'fade-in',
      duration: 1,
      delay: 0,
      easing: 'linear',
      properties: {},
      ...animation,
    };
  }
  return graphic;
}

describe('EnterAnimationEngine P2', () => {
  let engine: EnterAnimationEngine;
  let frameQueue: Map<number, FrameRequestCallback>;
  let nextFrameId: number;
  let now: number;

  function runNextFrame(): void {
    const callbacks = Array.from(frameQueue.values());
    frameQueue.clear();
    callbacks.forEach((cb) => cb(now));
  }

  beforeEach(() => {
    frameQueue = new Map();
    nextFrameId = 1;
    now = 1000;

    vi.spyOn(globalThis.performance, 'now').mockImplementation(() => now);
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        const id = nextFrameId++;
        frameQueue.set(id, cb);
        return id;
      }),
    );
    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn((id: number) => {
        frameQueue.delete(id);
      }),
    );

    engine = new EnterAnimationEngine();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('play guards', () => {
    it('should ignore graphics without an animation definition', () => {
      const graphic = createAnimatedGraphic('no-anim', null);
      engine.play(graphic);

      expect(engine.isPlaying('no-anim')).toBe(false);
      expect(engine.getTransform('no-anim', 100, 100)).toBeNull();
      expect(requestAnimationFrame).not.toHaveBeenCalled();
    });

    it('should ignore graphics whose animation is disabled', () => {
      const graphic = createAnimatedGraphic('disabled', { enabled: false });
      engine.play(graphic);

      expect(engine.isPlaying('disabled')).toBe(false);
      expect(engine.getTransform('disabled', 100, 100)).toBeNull();
      expect(requestAnimationFrame).not.toHaveBeenCalled();
    });
  });

  describe('play and progress', () => {
    it('should start playing and schedule a frame loop', () => {
      const graphic = createAnimatedGraphic('g1');
      engine.play(graphic);

      expect(engine.isPlaying('g1')).toBe(true);
      expect(requestAnimationFrame).toHaveBeenCalledTimes(1);

      const transform = engine.getTransform('g1', 100, 100);
      expect(transform).not.toBeNull();
      expect(transform!.opacity).toBe(0);
    });

    it('should keep progress at zero until the delay elapses', () => {
      const graphic = createAnimatedGraphic('delayed', { delay: 0.5 });
      const onFrame = vi.fn();
      engine.setFrameCallback(onFrame);
      engine.play(graphic);

      now = 1200;
      runNextFrame();

      expect(engine.isPlaying('delayed')).toBe(true);
      expect(engine.getTransform('delayed', 100, 100)!.opacity).toBe(0);
      expect(onFrame).toHaveBeenCalledTimes(1);
    });

    it('should advance progress after the delay elapses', () => {
      const graphic = createAnimatedGraphic('delayed-done', { delay: 0.5 });
      engine.play(graphic);

      now = 2000;
      runNextFrame();

      expect(engine.isPlaying('delayed-done')).toBe(true);
      expect(engine.getTransform('delayed-done', 100, 100)!.opacity).toBeCloseTo(0.5, 5);
    });

    it('should restart timing when play is called again', () => {
      const graphic = createAnimatedGraphic('restart');
      engine.play(graphic);

      now = 1500;
      runNextFrame();
      expect(engine.getTransform('restart', 100, 100)!.opacity).toBeCloseTo(0.5, 5);

      now = 2000;
      engine.play(graphic);

      now = 2250;
      runNextFrame();
      expect(engine.getTransform('restart', 100, 100)!.opacity).toBeCloseTo(0.25, 5);
    });

    it('should finish at duration and remove the entry', () => {
      const graphic = createAnimatedGraphic('finish');
      const onFrame = vi.fn();
      engine.setFrameCallback(onFrame);
      engine.play(graphic);

      now = 2000;
      runNextFrame();

      expect(engine.isPlaying('finish')).toBe(false);
      expect(engine.getTransform('finish', 100, 100)).toBeNull();
      expect(onFrame).not.toHaveBeenCalled();
      expect(frameQueue.size).toBe(0);
    });

    it('should finish on the first frame when duration is zero and time advanced', () => {
      const graphic = createAnimatedGraphic('zero-duration', { duration: 0 });
      engine.play(graphic);

      now = 1100;
      runNextFrame();

      expect(engine.isPlaying('zero-duration')).toBe(false);
      expect(engine.getTransform('zero-duration', 100, 100)).toBeNull();
    });

    it('should mark an entry finished when its animation is disabled mid-flight', () => {
      const graphic = createAnimatedGraphic('mid-disable');
      const onFrame = vi.fn();
      engine.setFrameCallback(onFrame);
      engine.play(graphic);

      graphic.animation!.enabled = false;
      now = 1500;
      runNextFrame();

      expect(engine.isPlaying('mid-disable')).toBe(false);
      expect(engine.getTransform('mid-disable', 100, 100)).toBeNull();
      expect(onFrame).not.toHaveBeenCalled();
    });

    it('should return null for unknown graphic ids', () => {
      expect(engine.getTransform('missing', 100, 100)).toBeNull();
      expect(engine.isPlaying('missing')).toBe(false);
    });

    it('should return an identity transform for unknown animation types', () => {
      const graphic = createAnimatedGraphic('unknown-type', {
        type: 'not-a-real-animation',
      });
      engine.play(graphic);

      const transform = engine.getTransform('unknown-type', 100, 100);
      expect(transform).not.toBeNull();
      expect(transform!.opacity).toBe(1);
      expect(transform!.translateX).toBe(0);
      expect(transform!.scaleX).toBe(1);
    });
  });

  describe('easing', () => {
    it('should apply the configured easing function', () => {
      const graphic = createAnimatedGraphic('eased', { easing: 'ease' });
      engine.play(graphic);

      now = 1250;
      runNextFrame();

      expect(engine.getTransform('eased', 100, 100)!.opacity).toBeCloseTo(EASING.ease(0.25), 5);
    });

    it('should fall back to raw progress for unknown easing names', () => {
      const graphic = createAnimatedGraphic('bogus-easing', { easing: 'not-an-easing' });
      engine.play(graphic);

      now = 1250;
      runNextFrame();

      const opacity = engine.getTransform('bogus-easing', 100, 100)!.opacity;
      expect(opacity).toBeCloseTo(0.25, 5);
      expect(opacity).not.toBeCloseTo(EASING.ease(0.25), 5);
    });
  });

  describe('frame callback', () => {
    it('should invoke the constructor frame callback on active frames', () => {
      const onFrame = vi.fn();
      engine = new EnterAnimationEngine(onFrame);
      engine.play(createAnimatedGraphic('cb-constructor'));

      now = 1500;
      runNextFrame();

      expect(onFrame).toHaveBeenCalledTimes(1);
    });

    it('should replace the frame callback with setFrameCallback', () => {
      const first = vi.fn();
      const second = vi.fn();
      engine = new EnterAnimationEngine(first);
      engine.play(createAnimatedGraphic('cb-replace'));

      now = 1500;
      runNextFrame();
      expect(first).toHaveBeenCalledTimes(1);

      engine.setFrameCallback(second);
      now = 1600;
      runNextFrame();

      expect(first).toHaveBeenCalledTimes(1);
      expect(second).toHaveBeenCalledTimes(1);
    });
  });

  describe('multiple graphics and stop', () => {
    it('should keep looping while another graphic is still animating', () => {
      const short = createAnimatedGraphic('short', { duration: 1 });
      const long = createAnimatedGraphic('long', { duration: 2 });
      engine.play(short);
      engine.play(long);

      now = 2000;
      runNextFrame();

      expect(engine.isPlaying('short')).toBe(false);
      expect(engine.isPlaying('long')).toBe(true);
      expect(engine.getTransform('short', 100, 100)).toBeNull();
      expect(engine.getTransform('long', 100, 100)!.opacity).toBeCloseTo(0.5, 5);

      now = 3000;
      runNextFrame();

      expect(engine.isPlaying('long')).toBe(false);
      expect(frameQueue.size).toBe(0);
    });

    it('should stop a single graphic and cancel the loop after the last one', () => {
      const a = createAnimatedGraphic('stop-a');
      const b = createAnimatedGraphic('stop-b');
      engine.play(a);
      engine.play(b);

      engine.stop('stop-a');
      expect(engine.isPlaying('stop-a')).toBe(false);
      expect(engine.isPlaying('stop-b')).toBe(true);
      expect(cancelAnimationFrame).not.toHaveBeenCalled();

      engine.stop('stop-b');
      expect(engine.isPlaying('stop-b')).toBe(false);
      expect(cancelAnimationFrame).toHaveBeenCalled();
      expect(frameQueue.size).toBe(0);
    });

    it('should ignore stop for unknown ids', () => {
      expect(() => engine.stop('unknown')).not.toThrow();
      expect(cancelAnimationFrame).not.toHaveBeenCalled();
    });
  });

  describe('previewOnce', () => {
    it('should do nothing when the graphic has no animation', () => {
      const graphic = createAnimatedGraphic('no-anim-preview', null);
      engine.previewOnce(graphic);

      expect(engine.isPlaying('no-anim-preview')).toBe(false);
      expect(requestAnimationFrame).not.toHaveBeenCalled();
    });

    it('should temporarily enable a disabled animation and restore it afterwards', () => {
      const graphic = createAnimatedGraphic('preview-disabled', { enabled: false });
      engine.previewOnce(graphic);

      expect(graphic.animation!.enabled).toBe(true);
      expect(engine.isPlaying('preview-disabled')).toBe(true);
      expect(engine.getTransform('preview-disabled', 100, 100)).not.toBeNull();

      now = 1000;
      runNextFrame();
      expect(graphic.animation!.enabled).toBe(true);

      now = 2000;
      runNextFrame();

      expect(graphic.animation!.enabled).toBe(false);
      expect(engine.isPlaying('preview-disabled')).toBe(false);
      expect(engine.getTransform('preview-disabled', 100, 100)).toBeNull();
    });

    it('should keep enabled graphics enabled after preview completes', () => {
      const graphic = createAnimatedGraphic('preview-enabled', { enabled: true });
      engine.previewOnce(graphic);

      now = 1000;
      runNextFrame();
      now = 2000;
      runNextFrame();

      expect(graphic.animation!.enabled).toBe(true);
      expect(engine.isPlaying('preview-enabled')).toBe(false);
    });

    it('should restart an animation that is already playing', () => {
      const graphic = createAnimatedGraphic('preview-restart');
      engine.play(graphic);

      now = 1500;
      runNextFrame();
      expect(engine.getTransform('preview-restart', 100, 100)!.opacity).toBeCloseTo(0.5, 5);

      now = 1750;
      engine.previewOnce(graphic);
      expect(engine.getTransform('preview-restart', 100, 100)!.opacity).toBe(0);

      now = 2250;
      runNextFrame();
      expect(engine.isPlaying('preview-restart')).toBe(true);

      now = 2750;
      runNextFrame();
      expect(engine.isPlaying('preview-restart')).toBe(false);
    });
  });

  describe('destroy', () => {
    it('should cancel the loop and clear all entries', () => {
      const a = createAnimatedGraphic('destroy-a');
      const b = createAnimatedGraphic('destroy-b');
      engine.play(a);
      engine.play(b);

      engine.destroy();

      expect(cancelAnimationFrame).toHaveBeenCalled();
      expect(frameQueue.size).toBe(0);
      expect(engine.isPlaying('destroy-a')).toBe(false);
      expect(engine.isPlaying('destroy-b')).toBe(false);
      expect(engine.getTransform('destroy-a', 100, 100)).toBeNull();
    });

    it('should be safe to call destroy twice', () => {
      engine.play(createAnimatedGraphic('destroy-twice'));
      engine.destroy();
      expect(() => engine.destroy()).not.toThrow();
    });
  });
});
