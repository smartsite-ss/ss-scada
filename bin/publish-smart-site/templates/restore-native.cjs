#!/usr/bin/env node
// runtime/restore-native.cjs — restore missing native bindings from runtime/native/<os>-<arch>/
//
// Why: node_modules can only carry ONE ABI variant of a native addon at a time
// (node_modules/sqlite3/build/Release/node_sqlite3.node). The package keeps a copy under
// runtime/native/<platform>-<arch>/ so a lost binding (copy filters, antivirus, partial
// extraction) self-heals on the next start instead of failing with ERR_DLOPEN_FAILED.
//
// Called by start.bat / start.sh / start-services; always exits 0 (never blocks a start).

'use strict';

const fs = require('fs');
const path = require('path');

function main() {
  const tag = `${process.platform}-${process.arch}`;
  const root = path.join(__dirname, 'native', tag);
  if (!fs.existsSync(root)) return;

  const pkgRoot = path.dirname(__dirname);
  let restored = 0;

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      const rel = path.relative(root, full);
      const target = path.join(pkgRoot, rel);
      if (fs.existsSync(target)) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(full, target);
      restored++;
      console.log(`[INFO] restored native binding: ${rel.split(path.sep).join('/')}`);
    }
  };

  try {
    walk(root);
  } catch (e) {
    console.warn(`[WARN] native binding restore skipped: ${e.message}`);
    return;
  }
  if (!restored) console.log(`[INFO] native bindings intact (${tag})`);
}

try {
  main();
} catch (e) {
  console.warn(`[WARN] native binding restore failed: ${e && e.message ? e.message : e}`);
}
process.exit(0);
