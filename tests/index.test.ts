/**
 * Node-half tests: the entry point the Cordis loader mounts for the profile row.
 *
 * This half owns no behaviour, but it is what the loader reads to identify the
 * row, so its exported identity and its empty apply are pinned here. The suite
 * is intentionally small; the browser half carries the plugin's logic.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apply, name } from '../src/index.ts';
import * as nodeFace from '../src/index.ts';

/** The repository manifest, read relative to this test file. */
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { name: string };

/** The assembly patch that mounts this package into a profile. */
const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8');

test('the node half exports the profile-row identity the loader mounts', () => {
  assert.equal(name, 'dsh-arrowkey-nav');
  assert.equal(name, pkg.name);
  assert.equal(typeof name, 'string');
});

test('the assembly patch mounts this plugin under the exported name', () => {
  assert.match(patch, /^\s*- id: dsh-arrowkey-nav$/m);
  assert.ok(patch.includes(`name: ${name}`), 'patch row name must match the exported name');
});

test('the node-face apply installs nothing and takes no arguments', () => {
  assert.equal(apply.length, 0);
  assert.equal(apply(), undefined);
});

test('the node half exposes exactly the loader contract', () => {
  assert.deepEqual(Object.keys(nodeFace).sort(), ['apply', 'name']);
  assert.equal(typeof nodeFace.apply, 'function');
});
