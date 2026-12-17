// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { useWsTagSubscription } from '../useWsTagSubscription';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

const { mockWsStore } = vi.hoisted(() => {
  const store = {
    isConnected: false,
    subscribedProjectId: '',
    connect: vi.fn(async (pid: string) => {
      store.isConnected = true;
      store.subscribedProjectId = pid;
    }),
    subscribeTags: vi.fn(),
    unsubscribeTags: vi.fn(),
    tagValues: new Map<string, any>(),
  };
  return { mockWsStore: store };
});

vi.mock('@scada-editor/system', () => ({
  useWsStore: () => mockWsStore,
}));

let realDoc: Document;
let realWin: any;
let warnSpy: ReturnType<typeof vi.spyOn>;

describe('useWsTagSubscription', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    // The composable is exercised outside a component for most cases; Vue warns about onUnmounted.
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    mockWsStore.isConnected = false;
    mockWsStore.subscribedProjectId = '';
    mockWsStore.connect.mockImplementation(async (pid: string) => {
      mockWsStore.isConnected = true;
      mockWsStore.subscribedProjectId = pid;
    });
    mockWsStore.connect.mockClear();
    mockWsStore.subscribeTags.mockClear();
    mockWsStore.unsubscribeTags.mockClear();
    mockWsStore.tagValues.clear();
  });

  afterEach(() => {
    warnSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  describe('ensureConnected', () => {
    it('connects to the configured project when disconnected', async () => {
      await useWsTagSubscription('project-1').ensureConnected();
      expect(mockWsStore.connect).toHaveBeenCalledWith('project-1');
    });

    it('does not connect again when already connected to the same project', async () => {
      mockWsStore.isConnected = true;
      mockWsStore.subscribedProjectId = 'project-1';
      await useWsTagSubscription('project-1').ensureConnected();
      expect(mockWsStore.connect).not.toHaveBeenCalled();
    });

    it('reconnects when the project id changes', async () => {
      mockWsStore.isConnected = true;
      mockWsStore.subscribedProjectId = 'project-old';
      await useWsTagSubscription(ref('project-new')).ensureConnected();
      expect(mockWsStore.connect).toHaveBeenCalledWith('project-new');
    });

    it('does nothing when the project id is empty', async () => {
      await useWsTagSubscription('').ensureConnected();
      expect(mockWsStore.connect).not.toHaveBeenCalled();
    });
  });

  describe('subscribe', () => {
    it('subscribes tags and tracks them for later cleanup', async () => {
      const sub = useWsTagSubscription('project-1');
      await sub.subscribe(['tag-a', 'tag-b']);

      expect(mockWsStore.connect).toHaveBeenCalledWith('project-1');
      expect(mockWsStore.subscribeTags).toHaveBeenCalledWith(['tag-a', 'tag-b']);
      expect(sub.subscribedTagIds.value).toEqual(['tag-a', 'tag-b']);
    });

    it('ignores an empty tag list', async () => {
      const sub = useWsTagSubscription('project-1');
      await sub.subscribe([]);
      expect(mockWsStore.connect).not.toHaveBeenCalled();
      expect(mockWsStore.subscribeTags).not.toHaveBeenCalled();
      expect(sub.subscribedTagIds.value).toEqual([]);
    });

    it('deduplicates tags subscribed more than once', async () => {
      const sub = useWsTagSubscription('project-1');
      await sub.subscribe(['tag-a', 'tag-b']);
      await sub.subscribe(['tag-b', 'tag-c']);
      expect(sub.subscribedTagIds.value).toEqual(['tag-a', 'tag-b', 'tag-c']);
    });

    it('propagates connection errors without tracking tags', async () => {
      const failure = new Error('connection failed');
      mockWsStore.connect.mockRejectedValueOnce(failure);
      const sub = useWsTagSubscription('project-1');

      await expect(sub.subscribe(['tag-a'])).rejects.toThrow('connection failed');
      expect(mockWsStore.subscribeTags).not.toHaveBeenCalled();
      expect(sub.subscribedTagIds.value).toEqual([]);
    });
  });

  describe('unsubscribe', () => {
    it('unsubscribes selected tags and removes them from tracking', async () => {
      const sub = useWsTagSubscription('project-1');
      await sub.subscribe(['tag-a', 'tag-b']);
      sub.unsubscribe(['tag-a']);

      expect(mockWsStore.unsubscribeTags).toHaveBeenCalledWith(['tag-a']);
      expect(sub.subscribedTagIds.value).toEqual(['tag-b']);
    });

    it('ignores an empty unsubscribe list', async () => {
      const sub = useWsTagSubscription('project-1');
      await sub.subscribe(['tag-a']);
      sub.unsubscribe([]);
      expect(mockWsStore.unsubscribeTags).not.toHaveBeenCalled();
      expect(sub.subscribedTagIds.value).toEqual(['tag-a']);
    });

    it('unsubscribeAll clears all tracked tags', async () => {
      const sub = useWsTagSubscription('project-1');
      await sub.subscribe(['tag-a', 'tag-b']);
      sub.unsubscribeAll();

      expect(mockWsStore.unsubscribeTags).toHaveBeenCalledWith(['tag-a', 'tag-b']);
      expect(sub.subscribedTagIds.value).toEqual([]);
    });

    it('unsubscribeAll does nothing when no tags are tracked', () => {
      useWsTagSubscription('project-1').unsubscribeAll();
      expect(mockWsStore.unsubscribeTags).not.toHaveBeenCalled();
    });
  });

  describe('getTagValue', () => {
    it('returns the value, quality and timestamp from the ws store', () => {
      mockWsStore.tagValues.set('tag-a', { value: 42, quality: 'good', timestamp: 1234 });
      expect(useWsTagSubscription('project-1').getTagValue('tag-a')).toEqual({
        value: 42, quality: 'good', timestamp: 1234,
      });
    });

    it('returns null for an unknown tag', () => {
      expect(useWsTagSubscription('project-1').getTagValue('missing')).toBeNull();
    });
  });

  it('releases subscriptions automatically on unmount', async () => {
    let sub: ReturnType<typeof useWsTagSubscription> | undefined;
    const Host = defineComponent({
      setup() {
        sub = useWsTagSubscription('project-1');
        return () => h('div', { class: 'host' });
      },
    });

    const wrapper = mount(Host);
    await sub!.subscribe(['tag-a', 'tag-b']);
    wrapper.unmount();

    expect(mockWsStore.unsubscribeTags).toHaveBeenCalledWith(['tag-a', 'tag-b']);
    expect(sub!.subscribedTagIds.value).toEqual([]);
  });
});
