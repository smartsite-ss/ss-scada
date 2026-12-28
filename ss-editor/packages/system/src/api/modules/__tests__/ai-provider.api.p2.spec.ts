// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosInstance } from 'axios';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPut = vi.fn();
const mockDelete = vi.fn();

const mockClient = {
  get: mockGet,
  post: mockPost,
  put: mockPut,
  delete: mockDelete,
} as unknown as AxiosInstance;

vi.mock('../../client', () => ({ default: mockClient }));

async function importAiProviderApi() {
  const mod = await import('../ai-provider.api');
  return mod.aiProviderApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('aiProviderApi P2 preset, CRUD, toggle and connection-test branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty arrays when list or presets payloads lack data', async () => {
    const api = await importAiProviderApi();
    mockGet.mockResolvedValueOnce({ data: { code: 200, data: null } });
    mockGet.mockResolvedValueOnce({ data: { code: 200, data: { presets: [] } } });

    expect(await api.list()).toEqual([]);
    expect(await api.presets()).toEqual([]);
    expect(mockGet.mock.calls.map((c) => c[0])).toEqual([
      '/ai/providers',
      '/ai/providers/presets',
    ]);
  });

  it('supports quick creation from a preset with only providerId and apiKey', async () => {
    const api = await importAiProviderApi();
    const provider = { id: 'p1', providerId: 'openai', name: 'OpenAI', enabled: true };
    mockPost.mockResolvedValueOnce(ok(provider));

    expect(await api.createFromPreset({ providerId: 'openai', apiKey: 'sk-test' })).toEqual(provider);
    expect(mockPost).toHaveBeenCalledWith('/ai/providers/from-preset', {
      providerId: 'openai',
      apiKey: 'sk-test',
    });
  });

  it('creates, updates, toggles and updates API key via PUT', async () => {
    const api = await importAiProviderApi();
    mockPost.mockResolvedValueOnce(ok({ id: 'p1' }));
    mockPut.mockResolvedValue(ok({ id: 'p1', enabled: false }));

    await api.create({ providerId: 'openai', name: 'OpenAI', apiKey: 'k', apiBase: 'https://api', defaultModel: 'gpt' });
    expect(mockPost).toHaveBeenCalledWith('/ai/providers', {
      providerId: 'openai',
      name: 'OpenAI',
      apiKey: 'k',
      apiBase: 'https://api',
      defaultModel: 'gpt',
    });

    await api.update('p1', { name: 'Renamed' });
    await api.toggle('p1', false);
    await api.updateApiKey('p1', 'sk-new');

    expect(mockPut.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['/ai/providers/p1', { name: 'Renamed' }],
      ['/ai/providers/p1/toggle', { enabled: false }],
      ['/ai/providers/p1', { apiKey: 'sk-new' }],
    ]);
  });

  it('removes a provider and returns connection test result with latency or error', async () => {
    const api = await importAiProviderApi();
    mockDelete.mockResolvedValueOnce({ data: ok(null) });
    mockPost.mockResolvedValueOnce(ok({ success: false, error: 'Invalid API key', checkedAt: 1000 }));

    await expect(api.remove('p1')).resolves.toBeUndefined();
    expect(mockDelete).toHaveBeenCalledWith('/ai/providers/p1');

    const result = await api.test('p1');
    expect(result.success).toBe(false);
    expect(result.error).toBe('Invalid API key');
    expect(mockPost).toHaveBeenCalledWith('/ai/providers/p1/test');
  });

  it('propagates provider creation and API key update errors', async () => {
    const api = await importAiProviderApi();
    mockPost.mockRejectedValueOnce(new Error('Provider already exists'));
    await expect(api.createFromPreset({ providerId: 'openai', apiKey: 'k' }))
      .rejects.toThrow('Provider already exists');

    mockPut.mockRejectedValueOnce(new Error('Invalid key format'));
    await expect(api.updateApiKey('p1', 'bad')).rejects.toThrow('Invalid key format');
  });
});
