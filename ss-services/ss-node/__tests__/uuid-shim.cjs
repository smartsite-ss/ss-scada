// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

// Self-contained CJS uuid shim for Jest. The local pnpm store's uuid@9.0.1 CJS
// entry requires ESM-only dist/*.js files, which Node cannot load under Jest's
// CJS runtime ("Cannot use import statement outside a module"). Using node:crypto
// keeps the test runtime independent of that broken store entry.
const { randomUUID, createHash } = require('crypto');

const NIL = '00000000-0000-0000-0000-000000000000';

function v4() {
  return randomUUID();
}

function v1() {
  return randomUUID();
}

function v3(namespace, name) {
  return hashUuid(namespace, name, 3);
}

function v5(namespace, name) {
  return hashUuid(namespace, name, 5);
}

function hashUuid(namespace, name, version) {
  const ns = typeof namespace === 'string' ? Buffer.from(namespace.replace(/-/g, ''), 'hex') : namespace;
  const hash = createHash('md5').update(ns).update(String(name)).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${version}${hash.slice(13, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validate(uuid) {
  return typeof uuid === 'string' && UUID_RE.test(uuid);
}

function parse(uuid) {
  if (!validate(uuid)) throw new TypeError('Invalid UUID');
  return Buffer.from(uuid.replace(/-/g, ''), 'hex');
}

function stringify(bytes) {
  const hex = Buffer.from(bytes).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

module.exports = { v1, v3, v4, v5, NIL, validate, parse, stringify };
