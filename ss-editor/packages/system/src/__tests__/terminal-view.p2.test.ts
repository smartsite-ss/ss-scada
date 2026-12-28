// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

const handlers: Record<string, (...args: any[]) => void> = {};
const mockSocket = {
  on: vi.fn((event: string, cb: (...args: any[]) => void) => {
    handlers[event] = cb;
  }),
  emit: vi.fn(),
  disconnect: vi.fn(),
};
const io = vi.fn(() => mockSocket);
const t = vi.fn((key: string) => key);

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t }),
}));

vi.mock('socket.io-client', () => ({ io }));

vi.mock('../api/client', () => ({
  getToken: vi.fn(() => 'test-token'),
}));

vi.mock('../utils/ws-url', () => ({
  getWsServerUrl: vi.fn(() => 'http://localhost:3001'),
}));

vi.mock('../stores/auth.store', () => ({
  useAuthStore: () => ({ user: { username: 'admin' } }),
}));

async function mountTerminal() {
  const mod = await import('../views/settings/TerminalView.vue');
  return mount(mod.default, { global: { mocks: { $t: t } } });
}

async function emitServer(event: string, payload?: any) {
  handlers[event]?.(payload);
  await flushPromises();
}

describe('TerminalView P2 connection, whitelist and command-history branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of Object.keys(handlers)) delete handlers[key];
  });

  it('connects to the /terminal namespace with token and disconnects on unmount', async () => {
    const wrapper = await mountTerminal();

    expect(io).toHaveBeenCalledWith('http://localhost:3001/terminal', {
      transports: ['websocket'],
      auth: { token: 'test-token' },
      reconnection: true,
      reconnectionAttempts: 3,
    });
    expect(wrapper.find('.connection-status').classes()).toContain('status-connecting');

    await emitServer('connect');
    expect(wrapper.find('.connection-status').classes()).toContain('status-connected');
    expect(wrapper.findAll('.terminal-line')).toHaveLength(1);

    wrapper.unmount();
    expect(mockSocket.disconnect).toHaveBeenCalled();
  });

  it('marks status error on connect_error and shows the whitelist toggle', async () => {
    const wrapper = await mountTerminal();
    await emitServer('connect_error');
    expect(wrapper.find('.connection-status').classes()).toContain('status-error');
    expect(wrapper.find('.line-error').exists()).toBe(true);

    await wrapper.find('.link-btn').trigger('click');
    expect(wrapper.findAll('.whitelist-tag').length).toBeGreaterThan(20);
    wrapper.unmount();
  });

  it('ignores empty commands and commands sent while disconnected or executing', async () => {
    const wrapper = await mountTerminal();
    const input = wrapper.find('.command-input');

    await input.setValue('   ');
    await input.trigger('keydown.enter');
    expect(mockSocket.emit).not.toHaveBeenCalled();

    await emitServer('connect');
    await input.setValue('ls');
    await input.trigger('keydown.enter');
    expect(mockSocket.emit).toHaveBeenCalledWith('terminal:execute', {
      command: 'ls',
      adminUser: 'admin',
    });
    expect(wrapper.find('.line-executing').exists()).toBe(true);

    await input.setValue('pwd');
    await input.trigger('keydown.enter');
    expect(mockSocket.emit).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('renders multiline output and marks non-completed status in history', async () => {
    const wrapper = await mountTerminal();
    await emitServer('connect');
    await wrapper.find('.command-input').setValue('dir');
    await wrapper.find('.command-input').trigger('keydown.enter');

    await emitServer('terminal:result', {
      output: 'file1.txt\n\nfile2.txt\n',
      status: 'blocked',
      exitCode: 126,
    });

    expect(wrapper.find('.line-executing').exists()).toBe(false);
    expect(wrapper.findAll('.line-output').length).toBe(2);
    expect(wrapper.find('.line-error').exists()).toBe(true);
    expect(wrapper.find('.history-status').classes()).toContain('blocked');
    wrapper.unmount();
  });

  it('marks history as error on terminal:error events', async () => {
    const wrapper = await mountTerminal();
    await emitServer('connect');
    await wrapper.find('.command-input').setValue('cat /etc');
    await wrapper.find('.command-input').trigger('keydown.enter');

    await emitServer('terminal:error', { message: 'Command blocked' });

    expect(wrapper.find('.line-error').text()).toBe('Command blocked');
    expect(wrapper.find('.history-status').classes()).toContain('error');
    expect(wrapper.find('.history-failed').exists()).toBe(true);
    wrapper.unmount();
  });

  it('navigates command history with arrow keys and clears input on down overflow', async () => {
    const wrapper = await mountTerminal();
    await emitServer('connect');
    const input = wrapper.find('.command-input');

    await input.setValue('ls');
    await input.trigger('keydown.enter');
    await emitServer('terminal:result', { output: 'ok' });
    await input.setValue('pwd');
    await input.trigger('keydown.enter');
    await emitServer('terminal:result', { output: '/work' });

    await input.trigger('keydown.arrow-up');
    expect((input.element as HTMLInputElement).value).toBe('pwd');
    await input.trigger('keydown.arrow-up');
    expect((input.element as HTMLInputElement).value).toBe('ls');
    await input.trigger('keydown.arrow-up');
    expect((input.element as HTMLInputElement).value).toBe('ls');

    await input.trigger('keydown.arrow-down');
    expect((input.element as HTMLInputElement).value).toBe('pwd');
    await input.trigger('keydown.arrow-down');
    expect((input.element as HTMLInputElement).value).toBe('');
    wrapper.unmount();
  });

  it('reuses a command from history and clears output and history', async () => {
    const wrapper = await mountTerminal();
    await emitServer('connect');
    await wrapper.find('.command-input').setValue('whoami');
    await wrapper.find('.command-input').trigger('keydown.enter');
    await emitServer('terminal:result', { output: 'admin' });

    await wrapper.find('.history-item').trigger('click');
    expect((wrapper.find('.command-input').element as HTMLInputElement).value).toBe('whoami');

    const clearButtons = wrapper.findAll('.header-actions .sys-btn');
    await clearButtons[1].trigger('click');
    expect(wrapper.find('.terminal-empty').exists()).toBe(true);

    const historyClear = wrapper.find('.history-section .sys-btn');
    await historyClear.trigger('click');
    expect(wrapper.find('.history-item').exists()).toBe(false);
    wrapper.unmount();
  });

  it('emits disconnect when disconnect button is clicked', async () => {
    const wrapper = await mountTerminal();
    await emitServer('connect');
    await wrapper.findAll('.header-actions .sys-btn')[0].trigger('click');

    expect(mockSocket.disconnect).toHaveBeenCalled();
    expect(wrapper.find('.connection-status').classes()).toContain('status-disconnected');
    wrapper.unmount();
  });
});
