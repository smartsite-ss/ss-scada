// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { RAGQAService } from '../rag-qa.service';
import { AI_FEATURE_FLAGS } from '../feature-flag.service';

function makeChunk(id: string, content: string, overrides: Record<string, any> = {}) {
  return {
    id,
    content,
    sourcePath: `docs/${id}.md`,
    chunkIndex: 0,
    metadata: { heading: `Heading ${id}`, startPos: 0, endPos: content.length },
    ...overrides,
  };
}

function makeResult(id: string, content: string, similarity = 0.9) {
  return { chunk: makeChunk(id, content), similarity };
}

describe('RAGQAService', () => {
  let service: RAGQAService;
  let proxy: any;
  let embedding: any;
  let vectorStore: any;
  let retrieval: any;
  let chunking: any;
  let safetyGuard: any;
  let featureFlag: any;

  beforeEach(() => {
    proxy = {
      generate: jest.fn(),
      streamChat: jest.fn(),
    };
    embedding = { embed: jest.fn() };
    vectorStore = { addChunks: jest.fn(), clear: jest.fn() };
    retrieval = { retrieve: jest.fn() };
    chunking = { chunk: jest.fn() };
    safetyGuard = {
      filterInput: jest.fn().mockReturnValue({ passed: true, content: 'ok' }),
      sanitizeContext: jest.fn().mockReturnValue({ passed: true, content: 'ctx' }),
    };
    featureFlag = { isEnabled: jest.fn().mockReturnValue(true) };

    service = new RAGQAService(
      proxy,
      embedding,
      vectorStore,
      retrieval,
      chunking,
      safetyGuard,
      featureFlag,
    );
  });

  describe('indexDocuments', () => {
    it('rejects when the knowledge-base feature flag is disabled', async () => {
      featureFlag.isEnabled.mockReturnValue(false);
      await expect(service.indexDocuments([])).rejects.toThrow('知识库功能未启用');
      expect(featureFlag.isEnabled).toHaveBeenCalledWith(AI_FEATURE_FLAGS.KB);
    });

    it('returns zero counts for an empty input and still marks indexed', async () => {
      await expect(service.indexDocuments([])).resolves.toEqual({ chunks: 0, errors: 0 });
      expect(service.isIndexed()).toBe(true);
      expect(vectorStore.addChunks).not.toHaveBeenCalled();
    });

    it('chunks, embeds and stores documents in order', async () => {
      const c1 = makeChunk('c1', 'alpha');
      const c2 = makeChunk('c2', 'beta');
      chunking.chunk.mockReturnValueOnce([c1, c2]);
      embedding.embed.mockResolvedValue({ vectors: [[1, 0], [0, 1]] });

      const result = await service.indexDocuments([{ path: 'docs/a.md', content: 'alpha beta' }]);

      expect(result).toEqual({ chunks: 2, errors: 0 });
      expect(chunking.chunk).toHaveBeenCalledWith('alpha beta', 'docs/a.md');
      expect(embedding.embed).toHaveBeenCalledWith(['alpha', 'beta']);
      expect(vectorStore.addChunks).toHaveBeenCalledWith([c1, c2], [[1, 0], [0, 1]]);
      expect(service.isIndexed()).toBe(true);
    });

    it('counts per-document errors and continues indexing the remaining items', async () => {
      chunking.chunk
        .mockImplementationOnce(() => {
          throw new Error('bad markdown');
        })
        .mockReturnValueOnce([makeChunk('c3', 'gamma')]);
      embedding.embed.mockResolvedValue({ vectors: [[1, 1]] });

      const result = await service.indexDocuments([
        { path: 'bad.md', content: '###' },
        { path: 'good.md', content: 'gamma' },
      ]);

      expect(result).toEqual({ chunks: 1, errors: 1 });
      expect(vectorStore.addChunks).toHaveBeenCalledTimes(1);
    });

    it('counts embedding failures as errors without calling addChunks', async () => {
      chunking.chunk.mockReturnValue([makeChunk('c1', 'alpha')]);
      embedding.embed.mockRejectedValue(new Error('embedding service down'));

      await expect(
        service.indexDocuments([{ path: 'a.md', content: 'alpha' }]),
      ).resolves.toEqual({ chunks: 0, errors: 1 });
      expect(vectorStore.addChunks).not.toHaveBeenCalled();
    });
  });

  describe('ask', () => {
    it('rejects when feature flag is disabled', async () => {
      featureFlag.isEnabled.mockReturnValue(false);
      await expect(service.ask({ question: 'q' })).rejects.toThrow('知识库功能未启用');
      expect(safetyGuard.filterInput).not.toHaveBeenCalled();
    });

    it('rejects when input safety filter blocks the question', async () => {
      safetyGuard.filterInput.mockReturnValue({ passed: false, reason: 'sensitive' });
      await expect(service.ask({ question: 'bad' })).rejects.toThrow('输入被安全过滤拦截：sensitive');
      expect(retrieval.retrieve).not.toHaveBeenCalled();
    });

    it('returns a fallback answer when retrieval returns no results', async () => {
      retrieval.retrieve.mockResolvedValue([]);
      safetyGuard.sanitizeContext.mockReturnValue({ passed: false, content: '' });
      const result = await service.ask({ question: 'unknown' });
      expect(result.answer).toContain('未找到相关知识');
      expect(result.sources).toEqual([]);
      expect(proxy.generate).not.toHaveBeenCalled();
      expect(typeof result.latencyMs).toBe('number');
    });

    it('returns a fallback answer when all retrieved chunks are filtered out', async () => {
      retrieval.retrieve.mockResolvedValue([makeResult('c1', 'bad')]);
      safetyGuard.sanitizeContext.mockReturnValue({ passed: false, content: '' });
      const result = await service.ask({ question: 'q' });
      expect(result.sources).toEqual([]);
      expect(proxy.generate).not.toHaveBeenCalled();
    });

    it('builds the prompt with history, context and source headings and returns citations', async () => {
      retrieval.retrieve.mockResolvedValue([
        makeResult('c1', 'alpha'),
        makeResult('c2', 'beta', 0.85),
        makeResult('c3', 'gamma', 0.8),
        makeResult('c4', 'delta', 0.75),
        makeResult('c5', 'epsilon', 0.7),
        makeResult('c6', 'zeta', 0.65),
      ]);
      safetyGuard.sanitizeContext.mockReturnValue({ passed: true, content: 'sanitized context' });
      proxy.generate.mockResolvedValue({ content: 'The answer' });

      const history = [{ role: 'user' as const, content: 'prior question' }];
      const result = await service.ask({
        question: 'How to configure?',
        history,
        retrievalConfig: { topK: 3 },
      });

      expect(retrieval.retrieve).toHaveBeenCalledWith('How to configure?', { topK: 3 });
      expect(safetyGuard.sanitizeContext).toHaveBeenCalledWith([
        'alpha',
        'beta',
        'gamma',
        'delta',
        'epsilon',
        'zeta',
      ]);

      const generateArg = proxy.generate.mock.calls[0][0];
      expect(proxy.generate.mock.calls[0][1]).toBe('chat');
      expect(generateArg.stream).toBe(false);
      expect(generateArg.messages).toHaveLength(3);
      expect(generateArg.messages[0].role).toBe('system');
      expect(generateArg.messages[0].content).toContain('sanitized context');
      expect(generateArg.messages[0].content).toContain('Heading c1');
      expect(generateArg.messages[0].content).toContain('Heading c3');
      expect(generateArg.messages[0].content).not.toContain('Heading c4');
      expect(generateArg.messages[1]).toEqual({ role: 'user', content: 'prior question' });
      expect(generateArg.messages[2]).toEqual({ role: 'user', content: 'How to configure?' });

      expect(result.answer).toBe('The answer');
      expect(result.sources).toHaveLength(5);
      expect(result.sources[0]).toEqual({
        text: 'alpha',
        sourcePath: 'docs/c1.md',
        heading: 'Heading c1',
      });
    });

    it('truncates long citation snippets to 200 characters', async () => {
      retrieval.retrieve.mockResolvedValue([makeResult('c1', 'x'.repeat(500))]);
      safetyGuard.sanitizeContext.mockReturnValue({ passed: true, content: 'ctx' });
      proxy.generate.mockResolvedValue({ content: 'ok' });

      const result = await service.ask({ question: 'q' });
      expect(result.sources[0].text).toHaveLength(200);
    });

    it('falls back to sourcePath in the prompt when heading is missing', async () => {
      const result = makeResult('c1', 'alpha');
      result.chunk.metadata.heading = undefined;
      retrieval.retrieve.mockResolvedValue([result]);
      safetyGuard.sanitizeContext.mockReturnValue({ passed: true, content: 'ctx' });
      proxy.generate.mockResolvedValue({ content: 'ok' });

      await service.ask({ question: 'q' });
      const prompt = proxy.generate.mock.calls[0][0].messages[0].content;
      expect(prompt).toContain('docs/c1.md');
    });

    it('uses the fallback answer text when the model returns empty content', async () => {
      retrieval.retrieve.mockResolvedValue([makeResult('c1', 'alpha')]);
      safetyGuard.sanitizeContext.mockReturnValue({ passed: true, content: 'ctx' });
      proxy.generate.mockResolvedValue({ content: '' });

      const result = await service.ask({ question: 'q' });
      expect(result.answer).toBe('(无响应)');
    });

    it('propagates LLM generation failures', async () => {
      retrieval.retrieve.mockResolvedValue([makeResult('c1', 'alpha')]);
      safetyGuard.sanitizeContext.mockReturnValue({ passed: true, content: 'ctx' });
      proxy.generate.mockRejectedValue(new Error('model timeout'));

      await expect(service.ask({ question: 'q' })).rejects.toThrow('model timeout');
    });
  });

  describe('askStream', () => {
    async function collect(gen: AsyncGenerator<any>) {
      const out = [];
      for await (const chunk of gen) out.push(chunk);
      return out;
    }

    it('yields an error chunk when feature flag is disabled', async () => {
      featureFlag.isEnabled.mockReturnValue(false);
      const out = await collect(service.askStream({ question: 'q' }));
      expect(out).toEqual([{ delta: '[ERROR] 知识库功能未启用', done: true }]);
      expect(retrieval.retrieve).not.toHaveBeenCalled();
    });

    it('yields an error chunk when input safety filter blocks the question', async () => {
      safetyGuard.filterInput.mockReturnValue({ passed: false, reason: 'blocked' });
      const out = await collect(service.askStream({ question: 'q' }));
      expect(out).toEqual([{ delta: '[ERROR] 输入被安全过滤拦截：blocked', done: true }]);
    });

    it('yields a not-found chunk when sanitized context is empty', async () => {
      retrieval.retrieve.mockResolvedValue([]);
      safetyGuard.sanitizeContext.mockReturnValue({ passed: false, content: '' });
      const out = await collect(service.askStream({ question: 'q' }));
      expect(out).toEqual([{ delta: '抱歉，未找到相关知识。', done: true }]);
      expect(proxy.streamChat).not.toHaveBeenCalled();
    });

    it('streams proxy chunks in order after building the prompt', async () => {
      retrieval.retrieve.mockResolvedValue([makeResult('c1', 'alpha')]);
      safetyGuard.sanitizeContext.mockReturnValue({ passed: true, content: 'ctx' });
      proxy.streamChat.mockImplementation(async function* () {
        yield { delta: 'Hello', done: false };
        yield { delta: ' world', done: true };
      });

      const out = await collect(service.askStream({ question: 'q', history: [] }));

      expect(out).toEqual([
        { delta: 'Hello', done: false },
        { delta: ' world', done: true },
      ]);
      const arg = proxy.streamChat.mock.calls[0][0];
      expect(arg.stream).toBe(true);
      expect(arg.messages[0].role).toBe('system');
      expect(arg.messages[arg.messages.length - 1]).toEqual({ role: 'user', content: 'q' });
      expect(proxy.streamChat.mock.calls[0][1]).toBe('chat');
    });

    it('propagates errors raised while streaming', async () => {
      retrieval.retrieve.mockResolvedValue([makeResult('c1', 'alpha')]);
      safetyGuard.sanitizeContext.mockReturnValue({ passed: true, content: 'ctx' });
      proxy.streamChat.mockImplementation(async function* () {
        yield { delta: 'partial', done: false };
        throw new Error('stream broke');
      });

      await expect(collect(service.askStream({ question: 'q' }))).rejects.toThrow('stream broke');
    });
  });

  describe('isIndexed and reset', () => {
    it('starts unindexed and resets store and state', () => {
      expect(service.isIndexed()).toBe(false);
      (service as any).indexed = true;
      service.reset();
      expect(service.isIndexed()).toBe(false);
      expect(vectorStore.clear).toHaveBeenCalledTimes(1);
    });

    it('does not flip indexed after a failed ask', async () => {
      featureFlag.isEnabled.mockReturnValue(false);
      await expect(service.ask({ question: 'q' })).rejects.toThrow();
      expect(service.isIndexed()).toBe(false);
    });
  });
});
