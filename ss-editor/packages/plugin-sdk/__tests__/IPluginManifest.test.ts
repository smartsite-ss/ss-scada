// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect } from 'vitest';
import { PluginManifestValidator } from '../src/utils/PluginManifestValidator';
import { DeployMode } from '../src/types/DeployMode';
import type { RemotePluginEntry } from '../src/registry/RemotePluginLoader';
import primaryCategories from '../src/config/primaryCategories.json';

/**
 * P1 tests around IPluginManifest.
 *
 * src/types/IPluginManifest.ts is a TypeScript type-only module and has no
 * runtime exports to exercise. The runtime contract around plugin manifests is
 * enforced by PluginManifestValidator (manifest/entry validation and SDK
 * version compatibility), so this file tests that validator. The final group
 * checks the structural invariants of the shipped primaryCategories.json,
 * which is the runtime configuration consumed alongside plugin manifests.
 */

function makeEntry(overrides: Partial<RemotePluginEntry> = {}): RemotePluginEntry {
  return {
    type: 'my-gauge',
    category: 'industrial',
    label: 'Gauge',
    labelEn: 'Gauge',
    url: 'https://cdn.example.com/plugins/gauge/index.js',
    version: '1.2.3',
    deployMode: DeployMode.DIRECTORY,
    sdkVersionRange: '^1.0.0',
    ...overrides,
  };
}

describe('PluginManifestValidator.validateManifest', () => {
  it('TC-MAN-001: should accept a complete manifest without errors or warnings', () => {
    const result = PluginManifestValidator.validateManifest({
      name: 'remote-plugins',
      version: '1.0.0',
      entries: [makeEntry()],
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('TC-MAN-002: should reject a manifest with a missing or non-string name or version', () => {
    const result = PluginManifestValidator.validateManifest({
      name: '',
      version: 42,
      entries: [],
    } as any);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('manifest.name is required and must be a string');
    expect(result.errors).toContain('manifest.version is required and must be a string');
  });

  it('TC-MAN-003: should reject a non-array entries field and warn on an empty one', () => {
    const invalid = PluginManifestValidator.validateManifest({
      name: 'plugins',
      version: '1.0.0',
      entries: {},
    } as any);
    expect(invalid.valid).toBe(false);
    expect(invalid.errors).toContain('manifest.entries is required and must be an array');

    const empty = PluginManifestValidator.validateManifest({
      name: 'plugins',
      version: '1.0.0',
      entries: [],
    });
    expect(empty.valid).toBe(true);
    expect(empty.warnings).toContain('manifest.entries is empty');
  });

  it('TC-MAN-004: should prefix nested entry errors with their array index', () => {
    const result = PluginManifestValidator.validateManifest({
      name: 'plugins',
      version: '1.0.0',
      entries: [makeEntry(), makeEntry({ type: '', category: '', deployMode: DeployMode.BUNDLED } as any)],
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('entries[1].type is required');
    expect(result.errors).toContain('entries[1].category is required');
    expect(result.errors).toContain('entries[1].deployMode must be "directory"');
  });

  it('TC-MAN-005: should collect entry warnings without invalidating the manifest', () => {
    const result = PluginManifestValidator.validateManifest({
      name: 'plugins',
      version: '1.0.0',
      entries: [
        makeEntry({ url: './local-plugin.js', checksum: 'md5-123', version: 'v1' }),
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings.some((w) => w.includes('not a full HTTP URL'))).toBe(true);
    expect(result.warnings.some((w) => w.includes('sha256-'))).toBe(true);
    expect(result.warnings.some((w) => w.includes('not valid semver'))).toBe(true);
  });
});

describe('PluginManifestValidator.validateEntry', () => {
  it('TC-MAN-006: should accept a well-formed directory entry', () => {
    const result = PluginManifestValidator.validateEntry(makeEntry());
    expect(result).toEqual({ valid: true, errors: [], warnings: [] });
  });

  it('TC-MAN-007: should report every missing required field without an index prefix', () => {
    const result = PluginManifestValidator.validateEntry({} as RemotePluginEntry);

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual([
      'type is required',
      'category is required',
      'url is required',
      'version is required',
      'sdkVersionRange is required',
      'deployMode must be "directory"',
    ]);
  });

  it('TC-MAN-008: should reject deploy modes other than DIRECTORY', () => {
    const result = PluginManifestValidator.validateEntry(
      makeEntry({ deployMode: DeployMode.BUNDLED } as any),
      2,
    );

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(['entries[2].deployMode must be "directory"']);
  });

  it('TC-MAN-009: should warn for non-HTTP urls, bad checksums and non-semver versions', () => {
    const result = PluginManifestValidator.validateEntry(
      makeEntry({ url: 'plugins/gauge.js', checksum: 'sha1-abc', version: 'latest' }),
      0,
    );

    expect(result.valid).toBe(true);
    expect(result.warnings).toEqual([
      'entries[0].url "plugins/gauge.js" is not a full HTTP URL, remote loading may fail',
      'entries[0].checksum should use "sha256-" prefix',
      'entries[0].version "latest" is not valid semver',
    ]);
  });

  it('TC-MAN-010: should accept semver versions with prerelease and build metadata', () => {
    const result = PluginManifestValidator.validateEntry(
      makeEntry({ version: '2.0.0-beta.1+build.7' }),
    );

    expect(result.valid).toBe(true);
    expect(result.warnings).toEqual([]);
  });
});

describe('PluginManifestValidator.checkSdkVersionCompatibility', () => {
  it('TC-MAN-011: should be incompatible when either version argument is missing', () => {
    expect(PluginManifestValidator.checkSdkVersionCompatibility('', '1.0.0')).toEqual({
      compatible: false,
      reason: 'Missing SDK version range or current version',
    });
    expect(PluginManifestValidator.checkSdkVersionCompatibility('^1.0.0', '')).toEqual({
      compatible: false,
      reason: 'Missing SDK version range or current version',
    });
  });

  it('TC-MAN-012: should treat caret ranges as compatible within the same major version', () => {
    expect(PluginManifestValidator.checkSdkVersionCompatibility('^1.2.0', '1.9.4')).toEqual({
      compatible: true,
    });
    const mismatch = PluginManifestValidator.checkSdkVersionCompatibility('^1.2.0', '2.0.0');
    expect(mismatch.compatible).toBe(false);
    expect(mismatch.reason).toContain('major version mismatch');
  });

  it('TC-MAN-013: should treat tilde ranges as compatible with the same or a higher minor', () => {
    expect(PluginManifestValidator.checkSdkVersionCompatibility('~1.2.0', '1.3.5')).toEqual({
      compatible: true,
    });
    const mismatch = PluginManifestValidator.checkSdkVersionCompatibility('~1.2.0', '1.1.9');
    expect(mismatch.compatible).toBe(false);
    expect(mismatch.reason).toContain('version mismatch');
  });

  it('TC-MAN-014: should require an exact major/minor match for plain version ranges', () => {
    expect(PluginManifestValidator.checkSdkVersionCompatibility('1.2.0', '1.2.9')).toEqual({
      compatible: true,
    });
    expect(PluginManifestValidator.checkSdkVersionCompatibility('1.2.0', '1.3.0').compatible).toBe(false);
  });

  it('TC-MAN-015: should reject malformed version strings', () => {
    const result = PluginManifestValidator.checkSdkVersionCompatibility('^abc.1.0', '1.0.0');
    expect(result).toEqual({ compatible: false, reason: 'Invalid SDK version format' });
  });
});

describe('primaryCategories.json structural invariants', () => {
  const categories = primaryCategories as Array<Record<string, any>>;

  it('TC-MAN-016: every category should expose the required non-empty fields', () => {
    expect(categories.length).toBeGreaterThan(0);
    for (const category of categories) {
      expect(typeof category.id).toBe('string');
      expect(category.id.length).toBeGreaterThan(0);
      expect(typeof category.label).toBe('string');
      expect(category.label.length).toBeGreaterThan(0);
      expect(typeof category.labelEn).toBe('string');
      expect(category.labelEn.length).toBeGreaterThan(0);
      expect(typeof category.icon).toBe('string');
      expect(typeof category.order).toBe('number');
      expect(Array.isArray(category.secondaryMapping)).toBe(true);
    }
  });

  it('TC-MAN-017: category ids and orders should be unique', () => {
    const ids = categories.map((c) => c.id);
    const orders = categories.map((c) => c.order);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(orders).size).toBe(orders.length);
  });

  it('TC-MAN-018: secondary mappings should be non-empty string arrays', () => {
    for (const category of categories) {
      expect(category.secondaryMapping.length).toBeGreaterThan(0);
      for (const mapping of category.secondaryMapping) {
        expect(typeof mapping).toBe('string');
        expect(mapping.length).toBeGreaterThan(0);
      }
    }
  });
});
