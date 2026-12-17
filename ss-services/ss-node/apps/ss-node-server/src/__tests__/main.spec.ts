// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

// ============================================================
// Stable mock state shared across jest.mock factories.
// `jest.resetModules()` re-runs the factories for every bootstrap,
// so all functions under test must live here to stay observable.
// ============================================================
const mockState = {
  expressStatic: jest.fn(),
  serveStatic: jest.fn(),
  compress: jest.fn(),
  existsSync: jest.fn(),
  readFileSync: jest.fn(),
  mkdirSync: jest.fn(),
  nestRequestHandler: jest.fn(),
  capturedSpaHandler: undefined as ((req: any, res: any) => void) | undefined,
  httpServer: undefined as any,
  app: undefined as any,
  nestFactoryCreate: jest.fn(),
  getLogConfig: jest.fn(),
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
    verbose: jest.fn(),
  },
  staticLogger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
  indexHtmlExists: false,
  nestListeners: jest.fn(),
};

jest.mock('express', () => ({
  static: mockState.expressStatic,
  json: jest.fn(() => jest.fn()),
  urlencoded: jest.fn(() => jest.fn()),
}));

jest.mock('compression', () => ({
  __esModule: true,
  default: jest.fn(() => mockState.compress),
}));

jest.mock('helmet', () => ({
  __esModule: true,
  default: jest.fn(() => jest.fn()),
}));

jest.mock('cookie-parser', () => ({
  __esModule: true,
  default: jest.fn(() => jest.fn()),
}));

jest.mock('path', () => ({
  resolve: jest.fn((...parts: string[]) => {
    const last = parts[parts.length - 1];
    return last === '..' ? '/mock/project-root' : `/mock/${last}`;
  }),
  join: jest.fn((dir: string, file: string) => `${dir}/${file}`),
}));

jest.mock('fs', () => ({
  existsSync: mockState.existsSync,
  readFileSync: mockState.readFileSync,
  mkdirSync: mockState.mkdirSync,
}));

jest.mock('@nestjs/core', () => ({
  NestFactory: { create: mockState.nestFactoryCreate },
}));

jest.mock('@nestjs/common', () => ({
  ValidationPipe: jest.fn(() => ({})),
  Logger: Object.assign(jest.fn(() => mockState.logger), mockState.staticLogger),
}));

jest.mock('@nestjs/swagger', () => {
  const builder: any = {};
  ['setTitle', 'setDescription', 'setVersion', 'addBearerAuth', 'addTag'].forEach((key) => {
    builder[key] = jest.fn(() => builder);
  });
  builder.build = jest.fn(() => ({}));
  return {
    DocumentBuilder: jest.fn(() => builder),
    SwaggerModule: {
      createDocument: jest.fn(() => ({})),
      setup: jest.fn(),
    },
  };
});

jest.mock('nest-winston', () => ({
  WinstonModule: { createLogger: jest.fn(() => ({})) },
}));

jest.mock('winston', () => {
  const format: any = jest.fn(() => jest.fn());
  format.combine = jest.fn(() => ({}));
  format.timestamp = jest.fn(() => ({}));
  format.ms = jest.fn(() => ({}));
  format.colorize = jest.fn(() => ({}));
  format.printf = jest.fn(() => ({}));
  return {
    transports: { Console: jest.fn(() => ({})) },
    format,
  };
});

jest.mock('typeorm', () => ({
  DataSource: class {},
}));

jest.mock('../app.module', () => ({
  AppModule: class {},
  getProductMode: jest.fn(() => 'full'),
}));

jest.mock('../filters/global-exception.filter', () => ({
  GlobalExceptionFilter: class {},
}));

jest.mock('../utils/single-instance-guard', () => ({
  acquireInstanceLock: jest.fn(),
}));

jest.mock('@ss-node/ss-core', () => ({
  TransformInterceptor: class {},
  getLogConfig: mockState.getLogConfig,
  createAppFileTransport: jest.fn(() => ({})),
  createErrorFileTransport: jest.fn(() => ({})),
}));

// ============================================================
// Helpers
// ============================================================

async function flushBootstrap(): Promise<void> {
  for (let i = 0; i < 40; i++) {
    await Promise.resolve();
  }
}

async function bootstrapApp(options: {
  spaDir?: string;
  indexExists?: boolean;
  noRequestHandler?: boolean;
} = {}): Promise<void> {
  mockState.indexHtmlExists = options.indexExists === true;

  mockState.getLogConfig.mockReturnValue({ logDir: '/mock/logs' });
  mockState.existsSync.mockImplementation((p: string) => {
    if (typeof p === 'string' && p.endsWith('index.html')) return mockState.indexHtmlExists;
    return true;
  });
  mockState.readFileSync.mockImplementation((_p: string, enc?: string) => {
    if (enc === 'utf-8') return 'ASCII banner';
    return Buffer.from('<!doctype html><html>SPA</html>');
  });
  mockState.expressStatic.mockReturnValue(mockState.serveStatic);
  mockState.serveStatic.mockImplementation((_req: any, _res: any, next: any) => next());
  mockState.compress.mockImplementation((_req: any, _res: any, next: any) => next());

  if (options.spaDir) {
    process.env.WEB_DIST_DIR = options.spaDir;
  } else {
    delete process.env.WEB_DIST_DIR;
  }

  mockState.httpServer = {
    listeners: mockState.nestListeners,
    removeAllListeners: jest.fn(),
    on: jest.fn((event: string, handler: (req: any, res: any) => void) => {
      if (event === 'request') {
        mockState.capturedSpaHandler = handler;
      }
    }),
    keepAliveTimeout: 0,
    headersTimeout: 0,
  };
  if (options.noRequestHandler) {
    mockState.nestListeners.mockReturnValue([]);
  } else {
    mockState.nestListeners.mockReturnValue([mockState.nestRequestHandler]);
  }

  const migrationRunner = { runMigrations: jest.fn().mockResolvedValue([]) };
  mockState.app = {
    getHttpServer: jest.fn(() => mockState.httpServer),
    get: jest.fn(() => migrationRunner),
    useGlobalFilters: jest.fn(),
    useGlobalInterceptors: jest.fn(),
    useGlobalPipes: jest.fn(),
    use: jest.fn(),
    getHttpAdapter: jest.fn(() => ({
      getInstance: jest.fn(() => ({ disable: jest.fn() })),
    })),
    enableCors: jest.fn(),
    setGlobalPrefix: jest.fn(),
    listen: jest.fn().mockResolvedValue(undefined),
  };
  mockState.nestFactoryCreate.mockResolvedValue(mockState.app);

  jest.resetModules();
  require('../main');
  await flushBootstrap();
}

function createReq(method = 'GET', url = '/dashboard'): any {
  return { method, url };
}

function createRes(overrides: Record<string, any> = {}): any {
  return {
    writeHead: jest.fn(),
    end: jest.fn(),
    writableEnded: false,
    headersSent: false,
    setHeader: jest.fn(),
    ...overrides,
  };
}

function invokeSpaHandler(req: any, res: any): void {
  expect(mockState.capturedSpaHandler).toBeDefined();
  mockState.capturedSpaHandler!(req, res);
}

describe('main bootstrap - optional SPA static hosting', () => {
  let originalEnv: NodeJS.ProcessEnv;
  let consoleLogSpy: jest.SpyInstance;
  let consoleWarnSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    originalEnv = { ...process.env };
    process.env.NODE_ENV = 'test';
    // Long, non-placeholder secret so validateJwtSecret passes without process.exit.
    process.env.JWT_SECRET = 'aB3dE5gH7jK9mN2pQ4rS6tU8vW0xY2zB4cD6eF8gH0';

    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
  });

  afterEach(() => {
    process.env = originalEnv;
    consoleLogSpy.mockRestore();
    consoleWarnSpy.mockRestore();
    consoleErrorSpy.mockRestore();
    jest.restoreAllMocks();
  });

  // ──────── hosting disabled ────────
  it('TC-MAIN-001: should skip SPA hosting when WEB_DIST_DIR is not set', async () => {
    await bootstrapApp();

    expect(mockState.expressStatic).not.toHaveBeenCalled();
    expect(mockState.httpServer.removeAllListeners).not.toHaveBeenCalledWith('request');
    expect(mockState.capturedSpaHandler).toBeUndefined();
    expect(mockState.app.listen).toHaveBeenCalled();
  });

  it('TC-MAIN-002: should skip SPA hosting when index.html does not exist', async () => {
    await bootstrapApp({ spaDir: 'dist', indexExists: false });

    expect(mockState.expressStatic).not.toHaveBeenCalled();
    expect(mockState.capturedSpaHandler).toBeUndefined();
  });

  it('TC-MAIN-003: should skip SPA hosting when the HTTP request handler is unavailable', async () => {
    await bootstrapApp({ spaDir: 'dist', indexExists: true, noRequestHandler: true });

    expect(mockState.expressStatic).not.toHaveBeenCalled();
    expect(mockState.capturedSpaHandler).toBeUndefined();
    expect(mockState.staticLogger.warn).toHaveBeenCalledWith(
      expect.stringContaining('skipping SPA hosting'),
      'Bootstrap',
    );
  });

  // ──────── hosting enabled ────────
  it('TC-MAIN-010: should install a static middleware and replace the request listener', async () => {
    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    expect(mockState.expressStatic).toHaveBeenCalledWith('/mock/dist', {
      index: false,
      maxAge: '7d',
      redirect: false,
    });
    expect(mockState.readFileSync).toHaveBeenCalledWith('/mock/dist/index.html');
    expect(mockState.httpServer.removeAllListeners).toHaveBeenCalledWith('request');
    expect(mockState.httpServer.on).toHaveBeenCalledWith('request', expect.any(Function));
    expect(mockState.capturedSpaHandler).toBeDefined();
  });

  it('TC-MAIN-011: should let serve-static handle a request without falling back', async () => {
    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    // Simulate an existing static file: write to the response and never call next().
    mockState.serveStatic.mockImplementation((_req: any, res: any, _next: any) => {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      res.end('asset-content');
    });

    const req = createReq('GET', '/assets/app.js');
    const res = createRes();
    invokeSpaHandler(req, res);

    expect(res.writeHead).toHaveBeenCalledWith(200, { 'Content-Type': 'text/javascript' });
    expect(res.end).toHaveBeenCalledWith('asset-content');
  });

  it('TC-MAIN-012: should fall back to index.html for an SPA route', async () => {
    mockState.expressStatic.mockReturnValue(mockState.serveStatic);
    mockState.serveStatic.mockImplementation((_req: any, _res: any, next: any) => next());

    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    const req = createReq('GET', '/dashboard');
    const res = createRes();
    invokeSpaHandler(req, res);

    expect(res.writeHead).toHaveBeenCalledWith(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': String(Buffer.from('<!doctype html><html>SPA</html>').length),
      'Cache-Control': 'no-cache',
    });
    expect(res.end).toHaveBeenCalledWith(Buffer.from('<!doctype html><html>SPA</html>'));
  });

  it('TC-MAIN-013: should serve no body for a HEAD request to an SPA route', async () => {
    mockState.expressStatic.mockReturnValue(mockState.serveStatic);
    mockState.serveStatic.mockImplementation((_req: any, _res: any, next: any) => next());

    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    const req = createReq('HEAD', '/settings');
    const res = createRes();
    invokeSpaHandler(req, res);

    expect(res.writeHead).toHaveBeenCalledWith(200, expect.objectContaining({ 'Cache-Control': 'no-cache' }));
    expect(res.end).toHaveBeenCalledWith(undefined);
  });

  it('TC-MAIN-014: should return 404 for a missing asset request instead of index.html', async () => {
    mockState.expressStatic.mockReturnValue(mockState.serveStatic);
    mockState.serveStatic.mockImplementation((_req: any, _res: any, next: any) => next());

    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    const req = createReq('GET', '/plugins/cat/type/1.0/index.mjs');
    const res = createRes();
    invokeSpaHandler(req, res);

    expect(res.writeHead).toHaveBeenCalledWith(404, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Length': String(Buffer.from('Not Found').length),
      'Cache-Control': 'no-store',
    });
    expect(res.end).toHaveBeenCalledWith(Buffer.from('Not Found'));
  });

  it('TC-MAIN-015: should delegate API-prefixed requests to the Nest handler', async () => {
    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    const req = createReq('GET', '/api/v1/system/health');
    const res = createRes();
    invokeSpaHandler(req, res);

    expect(mockState.nestRequestHandler).toHaveBeenCalledWith(req, res);
    expect(mockState.compress).not.toHaveBeenCalled();
  });

  it('TC-MAIN-016: should delegate non-GET/HEAD requests to the Nest handler', async () => {
    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    const req = createReq('POST', '/dashboard');
    const res = createRes();
    invokeSpaHandler(req, res);

    expect(mockState.nestRequestHandler).toHaveBeenCalledWith(req, res);
    expect(mockState.compress).not.toHaveBeenCalled();
  });

  it('TC-MAIN-017: should delegate socket.io requests to the Nest handler', async () => {
    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    const req = createReq('GET', '/socket.io/?EIO=4');
    invokeSpaHandler(req, createRes());

    expect(mockState.nestRequestHandler).toHaveBeenCalledWith(req, expect.anything());
  });

  it('TC-MAIN-018: should do nothing when the response is already ended', async () => {
    mockState.expressStatic.mockReturnValue(mockState.serveStatic);
    mockState.serveStatic.mockImplementation((_req: any, _res: any, next: any) => next());

    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    const res = createRes({ writableEnded: true });
    invokeSpaHandler(createReq(), res);

    expect(res.writeHead).not.toHaveBeenCalled();
    expect(res.end).not.toHaveBeenCalled();
  });

  it('TC-MAIN-019: should end the response without a body when headers were already sent', async () => {
    mockState.expressStatic.mockReturnValue(mockState.serveStatic);
    mockState.serveStatic.mockImplementation((_req: any, _res: any, next: any) => next());

    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    const res = createRes({ headersSent: true });
    invokeSpaHandler(createReq(), res);

    expect(res.end).toHaveBeenCalledWith();
    expect(res.writeHead).not.toHaveBeenCalled();
  });

  it('TC-MAIN-020: should fall back to the Nest handler when writing index.html throws', async () => {
    mockState.expressStatic.mockReturnValue(mockState.serveStatic);
    mockState.serveStatic.mockImplementation((_req: any, _res: any, next: any) => next());

    await bootstrapApp({ spaDir: 'dist', indexExists: true });

    const req = createReq();
    const res = createRes();
    res.writeHead.mockImplementation(() => {
      throw new Error('response closed');
    });
    invokeSpaHandler(req, res);

    expect(mockState.nestRequestHandler).toHaveBeenCalledWith(req, res);
  });
});
