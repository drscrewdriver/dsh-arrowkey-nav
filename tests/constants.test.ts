/**
 * Constants tests: the key map and the DOM anchors every press is resolved with.
 *
 * These values are the plugin's contract with the shipped client, so each one is
 * pinned literally: a flipped delta inverts a key, a renamed selector finds
 * nothing and navigation silently dies. The scroller selector is asserted as the
 * composition the DOM layer builds (\`${SIDEBAR_SCOPE} ${TREE}\`), which is
 * also the selector the app-wide rendering helper queries in
 * \`tests/display-order.test.ts\`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPOSER,
  DELTA,
  EDITABLE_SELECTOR,
  HEADER,
  OVERLAY_SELECTOR,
  ROW,
  SIDEBAR_SCOPE,
  TREE,
  UNGROUPED,
} from '../src/client/constants.ts';

test('DELTA maps each arrow key to its step direction', () => {
  assert.deepEqual(DELTA, { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 });
  assert.equal(Object.keys(DELTA).length, 4);
});

test('DELTA binds arrow keys only and keeps the axes symmetric', () => {
  assert.equal(DELTA.Enter, undefined);
  assert.equal(DELTA.a, undefined);
  assert.equal(DELTA.ArrowUp, DELTA.ArrowLeft);
  assert.equal(DELTA.ArrowDown, DELTA.ArrowRight);
  assert.equal(DELTA.ArrowUp, -DELTA.ArrowDown);
});

test('UNGROUPED is the empty group key the sidebar uses for orphan sessions', () => {
  assert.equal(UNGROUPED, '');
  assert.notEqual(UNGROUPED, 'ungrouped');
});

test('the sidebar scroller selector is the composed slot anchor and tree role', () => {
  assert.equal(SIDEBAR_SCOPE, '[data-slot="sidebar.workspaces"]');
  assert.equal(TREE, '[role="tree"]');
  assert.equal(`${SIDEBAR_SCOPE} ${TREE}`, '[data-slot="sidebar.workspaces"] [role="tree"]');
});

test('HEADER and ROW select the two authored treeitem variants', () => {
  assert.equal(HEADER, 'div[role="treeitem"][aria-expanded]');
  assert.equal(ROW, 'div[role="treeitem"][aria-selected]');
  assert.notEqual(HEADER, ROW);
  assert.equal(HEADER.split('[aria-expanded]').length, 2);
});

test('EDITABLE_SELECTOR lists the authored editable surfaces as one list', () => {
  const parts = EDITABLE_SELECTOR.split(', ');
  assert.deepEqual(parts, [
    'input',
    'textarea',
    'select',
    '[contenteditable=""]',
    '[contenteditable="true"]',
    '[role="textbox"]',
  ]);
  assert.equal(EDITABLE_SELECTOR, parts.join(', '));
  assert.equal(parts.includes(COMPOSER), false);
});

test('COMPOSER is the authored composer anchor, kept out of the editable list', () => {
  assert.equal(COMPOSER, '[data-composer-input]');
  assert.equal(COMPOSER.includes(EDITABLE_SELECTOR), false);
  assert.equal(EDITABLE_SELECTOR.includes(COMPOSER), false);
});

test('OVERLAY_SELECTOR lists the surfaces that own their own arrow keys', () => {
  const parts = OVERLAY_SELECTOR.split(', ');
  assert.deepEqual(parts, ['[role="dialog"]', '[role="menu"]', '[role="listbox"]', '[aria-modal="true"]']);
  assert.equal(parts.length, 4);
  assert.equal(OVERLAY_SELECTOR, parts.join(', '));
});
