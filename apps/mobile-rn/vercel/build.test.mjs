import assert from 'node:assert/strict';
import { test } from 'node:test';
import { published } from './build.mjs';

test('a remote publishes its manifest, its container and its chunks', () => {
  for (const file of ['mf-manifest.json', 'catalog.container.js.bundle', '__federation_expose_CatalogScreen.959dcbed.chunk.bundle']) {
    assert.equal(published(file), true, file);
  }
});

test('nor source maps, nor the unused entry bundle, nor build stats', () => {
  for (const file of ['catalog.container.js.bundle.map', 'index.bundle', 'index.bundle.map', 'mf-stats.json']) {
    assert.equal(published(file), false, file);
  }
});
