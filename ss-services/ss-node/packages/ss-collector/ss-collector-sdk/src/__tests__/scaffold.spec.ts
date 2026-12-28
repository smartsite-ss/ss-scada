// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { scaffoldPlugin, ScaffoldOptions } from '../scaffold';

describe('scaffoldPlugin', () => {
  let tmpDir: string;

  const baseOptions = (): ScaffoldOptions => ({
    name: 'bacnet',
    displayName: 'BACnet/IP',
    category: 'building',
    transport: 'udp',
    author: 'Tester',
    outputDir: tmpDir,
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-scaffold-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('generates the complete plugin directory structure', () => {
    const result = scaffoldPlugin(baseOptions());

    expect(result.packageName).toBe('@ss-node/ss-collector-bacnet');
    expect(result.outputPath).toBe(path.resolve(tmpDir, 'ss-collector-bacnet'));
    expect(result.files).toHaveLength(10);

    const relativeFiles = result.files
      .map((f) => path.relative(result.outputPath, f).replace(/\\/g, '/'))
      .sort();
    expect(relativeFiles).toEqual(
      [
        'CHANGELOG.md',
        'README.md',
        'examples/basic-usage.ts',
        'package.json',
        'src/__tests__/bacnet.service.spec.ts',
        'src/bacnet.module.ts',
        'src/bacnet.service.ts',
        'src/bacnet.types.ts',
        'src/index.ts',
        'tsconfig.json',
      ].sort(),
    );

    for (const file of result.files) {
      expect(fs.existsSync(file)).toBe(true);
    }
  });

  it('writes package.json metadata consumed by plugin discovery', () => {
    const result = scaffoldPlugin(baseOptions());
    const pkg = JSON.parse(fs.readFileSync(path.join(result.outputPath, 'package.json'), 'utf-8'));

    expect(pkg.name).toBe('@ss-node/ss-collector-bacnet');
    expect(pkg.version).toBe('0.1.0');
    expect(pkg.private).toBe(true);
    expect(pkg.collectorPlugin).toMatchObject({
      protocol: 'bacnet',
      displayName: 'BACnet/IP',
      author: 'Tester',
      category: 'building',
      transport: 'udp',
      version: '0.1.0',
      enabledByDefault: true,
      defaultConnection: { host: '127.0.0.1', port: 0, timeout: 3000 },
      tags: ['bacnet', 'building'],
    });
    expect(pkg.collectorPlugin.connectionSchema.required).toEqual(['host', 'port']);
    expect(pkg.collectorPlugin.connectionSchema.properties.host.default).toBe('127.0.0.1');
  });

  it('converts hyphenated and underscored names to PascalCase identifiers', () => {
    const result = scaffoldPlugin({ ...baseOptions(), name: 'my-proto_v2' });
    const index = fs.readFileSync(path.join(result.outputPath, 'src', 'index.ts'), 'utf-8');
    const service = fs.readFileSync(
      path.join(result.outputPath, 'src', 'my-proto_v2.service.ts'),
      'utf-8',
    );

    expect(result.packageName).toBe('@ss-node/ss-collector-my-proto_v2');
    expect(index).toContain('MyProtoV2CollectorModule');
    expect(index).toContain('MyProtoV2Service');
    expect(service).toContain('export class MyProtoV2Service');
    expect(service).toContain("protocol: 'my-proto_v2'");
  });

  it('maps known categories to PluginCategory enum values and defaults unknown to CUSTOM', () => {
    const cases: Array<[string, string]> = [
      ['industrial_bus', 'INDUSTRIAL_BUS'],
      ['iot', 'IOT'],
      ['power', 'POWER'],
      ['building', 'BUILDING'],
      ['unknown-category', 'CUSTOM'],
    ];

    for (const [category, expected] of cases) {
      const name = `p_${category.replace(/[^a-z]/g, '')}`;
      const result = scaffoldPlugin({ ...baseOptions(), name, category });
      const service = fs.readFileSync(
        path.join(result.outputPath, 'src', `${name}.service.ts`),
        'utf-8',
      );
      expect(service).toContain(`category: PluginCategory.${expected}`);
    }
  });

  it('throws when the target directory already exists and does not overwrite files', () => {
    const first = scaffoldPlugin(baseOptions());
    const marker = path.join(first.outputPath, 'README.md');
    fs.writeFileSync(marker, 'CUSTOM CONTENT', 'utf-8');

    expect(() => scaffoldPlugin(baseOptions())).toThrow('Directory already exists');
    expect(fs.readFileSync(marker, 'utf-8')).toBe('CUSTOM CONTENT');
  });

  it('writes changelog, readme, example, test and tsconfig templates', () => {
    const result = scaffoldPlugin(baseOptions());
    const readme = fs.readFileSync(path.join(result.outputPath, 'README.md'), 'utf-8');
    const changelog = fs.readFileSync(path.join(result.outputPath, 'CHANGELOG.md'), 'utf-8');
    const example = fs.readFileSync(
      path.join(result.outputPath, 'examples', 'basic-usage.ts'),
      'utf-8',
    );
    const spec = fs.readFileSync(
      path.join(result.outputPath, 'src', '__tests__', 'bacnet.service.spec.ts'),
      'utf-8',
    );
    const tsconfig = JSON.parse(
      fs.readFileSync(path.join(result.outputPath, 'tsconfig.json'), 'utf-8'),
    );

    expect(readme).toContain('BACnet/IP');
    expect(readme).toContain('@ss-node/ss-collector-bacnet');
    expect(changelog).toContain('## [0.1.0]');
    expect(example).toContain('new BacnetService()');
    expect(spec).toContain("describe('BacnetService'");
    expect(tsconfig.extends).toBe('../../../tsconfig.base.json');
    expect(tsconfig.compilerOptions.outDir).toBe('./dist');
  });

  it('resolves relative outputDir against the current working directory', () => {
    const relativeDir = path.relative(process.cwd(), tmpDir);
    const result = scaffoldPlugin({ ...baseOptions(), outputDir: relativeDir });
    expect(result.outputPath).toBe(path.resolve(relativeDir, 'ss-collector-bacnet'));
    expect(fs.existsSync(result.outputPath)).toBe(true);
  });
});
