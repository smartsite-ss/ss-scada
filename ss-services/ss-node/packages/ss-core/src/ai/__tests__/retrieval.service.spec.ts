// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { RetrievalService } from '../retrieval.service';
import { VectorStoreService, SearchResult } from '../vector-store.service';
import { TextChunk } from '../chunking.service';

function makeChunk(id: string, content: string): TextChunk {
  return {
    id,
    content,
    sourcePath: `docs/${id}.md`,
    chunkIndex: 0,
    metadata: { startPos: 0, endPos: content.length },
  };
}

describe('RetrievalService', () => {
  let service: RetrievalService;
  let embeddingService: any;
  let vectorStore: VectorStoreService;

  beforeEach(() => {
    embeddingService = { embedSingle: jest.fn() };
    vectorStore = new VectorStoreService();
    service = new RetrievalService(embeddingService, vectorStore);
  });

  describe('empty store', () => {
    it('returns an empty result without embedding when the vector store is empty', async () => {
      const result = await service.retrieve('modbus tcp');
      expect(result).toEqual([]);
      expect(embeddingService.embedSingle).not.toHaveBeenCalled();
    });

    it('returns an empty result for an empty query when store is empty', async () => {
      await expect(service.retrieve('')).resolves.toEqual([]);
      expect(embeddingService.embedSingle).not.toHaveBeenCalled();
    });

    it('returns an empty result if the store is cleared between calls', async () => {
      vectorStore.addChunk(makeChunk('c1', 'modbus'), [1, 0]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);
      const first = await service.retrieve('modbus');
      expect(first.length).toBeGreaterThan(0);

      vectorStore.clear();
      const second = await service.retrieve('modbus');
      expect(second).toEqual([]);
    });
  });

  describe('semantic-only retrieval', () => {
    beforeEach(() => {
      vectorStore.addChunk(makeChunk('c1', 'alpha'), [1, 0]);
      vectorStore.addChunk(makeChunk('c2', 'beta'), [0.8, 0.6]);
      vectorStore.addChunk(makeChunk('c3', 'gamma'), [0, 1]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);
    });

    it('returns results ordered by cosine similarity when hybrid is disabled', async () => {
      const results = await service.retrieve('unrelated query', { hybrid: false });
      expect(results.map((r) => r.chunk.id)).toEqual(['c1', 'c2']);
      expect(results[0].similarity).toBeCloseTo(1, 5);
      expect(results[1].similarity).toBeCloseTo(0.8, 5);
    });

    it('filters candidates below minSimilarity', async () => {
      const results = await service.retrieve('q', {
        hybrid: false,
        minSimilarity: 0.9,
      });
      expect(results.map((r) => r.chunk.id)).toEqual(['c1']);
    });

    it('respects topK truncation', async () => {
      const results = await service.retrieve('q', {
        hybrid: false,
        topK: 1,
        minSimilarity: 0.1,
      });
      expect(results).toHaveLength(1);
      expect(results[0].chunk.id).toBe('c1');
    });

    it('returns empty results when nothing meets minSimilarity', async () => {
      const results = await service.retrieve('q', {
        hybrid: false,
        minSimilarity: 0.99,
      });
      expect(results.map((r) => r.chunk.id)).toEqual(['c1']);
      embeddingService.embedSingle.mockResolvedValue([-1, -1]);
      const orthogonal = await service.retrieve('q', {
        hybrid: false,
        minSimilarity: 0.99,
      });
      expect(orthogonal).toEqual([]);
    });

    it('propagates embedding errors', async () => {
      embeddingService.embedSingle.mockRejectedValue(new Error('embed failed'));
      await expect(service.retrieve('q')).rejects.toThrow('embed failed');
    });
  });

  describe('hybrid retrieval and fusion rank', () => {
    it('finds keyword matches even when semantic similarity is below threshold', async () => {
      vectorStore.addChunk(makeChunk('c1', 'How to configure Modbus TCP device'), [0, 1]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);

      const results = await service.retrieve('modbus tcp');

      expect(results).toHaveLength(1);
      expect(results[0].chunk.id).toBe('c1');
      expect(results[0].similarity).toBeGreaterThan(0);
      expect(results[0].similarity).toBeLessThanOrEqual(0.99);
    });

    it('matches keywords case-insensitively', async () => {
      vectorStore.addChunk(makeChunk('c1', 'Modbus TCP Gateway'), [0, 1]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);

      const lower = await service.retrieve('MODBUS');
      expect(lower.map((r) => r.chunk.id)).toEqual(['c1']);
    });

    it('tokenizes Chinese text into bigrams and matches queries', async () => {
      vectorStore.addChunk(makeChunk('c1', '设备报警配置说明'), [0, 1]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);

      const results = await service.retrieve('报警配置');
      expect(results.map((r) => r.chunk.id)).toEqual(['c1']);
    });

    it('merges semantic and keyword scores for the same chunk without duplication', async () => {
      vectorStore.addChunk(makeChunk('c1', 'modbus device'), [1, 0]);
      vectorStore.addChunk(makeChunk('c2', 'unrelated text'), [0.5, Math.sqrt(0.75)]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);

      const results = await service.retrieve('modbus', { semanticWeight: 0.5 });
      const ids = results.map((r) => r.chunk.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids[0]).toBe('c1');
    });

    it('ranks semantic-heavy results first when semanticWeight is 1', async () => {
      vectorStore.addChunk(makeChunk('semantic', 'nothing relevant'), [1, 0]);
      vectorStore.addChunk(makeChunk('keyword', 'modbus modbus modbus'), [0, 1]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);

      const results = await service.retrieve('modbus', { semanticWeight: 1, topK: 2 });
      expect(results[0].chunk.id).toBe('semantic');
    });

    it('truncates fused results to topK', async () => {
      for (let i = 0; i < 6; i++) {
        vectorStore.addChunk(makeChunk(`c${i}`, `modbus device ${i}`), [1, i * 0.01]);
      }
      embeddingService.embedSingle.mockResolvedValue([1, 0]);

      const results = await service.retrieve('modbus', { topK: 3, semanticWeight: 0.5 });
      expect(results).toHaveLength(3);
    });

    it('caps keyword similarity score at 0.99', async () => {
      vectorStore.addChunk(makeChunk('c1', 'a a a a a a'), [0, 1]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);

      const results = await service.retrieve('a');
      expect(results).toHaveLength(1);
      expect(results[0].similarity).toBeLessThanOrEqual(0.99);
    });

    it('returns empty results when neither semantic nor keyword matches', async () => {
      vectorStore.addChunk(makeChunk('c1', 'completely different content'), [0, 1]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);

      const results = await service.retrieve('zzz-unknown-term');
      expect(results).toEqual([]);
    });

    it('skips empty token segments and tolerates blank chunk content', async () => {
      vectorStore.addChunk(makeChunk('c1', ''), [0, 1]);
      vectorStore.addChunk(makeChunk('c2', 'modbus'), [0, 1]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);

      const results = await service.retrieve('modbus');
      expect(results.map((r) => r.chunk.id)).toEqual(['c2']);
    });

    it('handles a query with only punctuation without throwing', async () => {
      vectorStore.addChunk(makeChunk('c1', 'modbus'), [1, 0]);
      embeddingService.embedSingle.mockResolvedValue([1, 0]);
      const results = await service.retrieve('...!!!');
      // Semantic result c1 still qualifies (similarity 1), keyword adds nothing
      expect(results).toHaveLength(1);
      expect(results[0].chunk.id).toBe('c1');
    });
  });
});
