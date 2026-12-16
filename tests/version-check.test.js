import test from 'node:test';
import assert from 'node:assert/strict';
import { startVersionCheck } from '../src/version-check.js';

test('只在版本变化时通知更新', async () => {
  const versions = ['v1', 'v1', 'v2'];
  const originalFetch = globalThis.fetch;
  const originalDocument = globalThis.document;
  const originalInterval = globalThis.setInterval;
  let visibilityHandler;
  globalThis.document = { hidden: false, addEventListener: (_, handler) => { visibilityHandler = handler; } };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ version: versions.shift() }) });
  globalThis.setInterval = () => 1;
  const updates = [];
  startVersionCheck(data => updates.push(data.version));
  await Promise.resolve();
  await Promise.resolve();
  visibilityHandler();
  await Promise.resolve();
  await Promise.resolve();
  visibilityHandler();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(updates, ['v2']);
  globalThis.fetch = originalFetch;
  globalThis.document = originalDocument;
  globalThis.setInterval = originalInterval;
});
