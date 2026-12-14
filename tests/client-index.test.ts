/**
 * Browser-half tests: the capturing listener `apply` installs, the decisions one
 * press goes through, and the console diagnostic accessor it exposes.
 *
 * The doubles mirror the real contracts they stand in for: `document` is a
 * keydown target with a listener table (capture flag included), `ctx.effect`
 * runs its factory immediately and hands back a disposer the way the Cordis
 * fiber does, and the plan is the three service faces a live context resolves.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, inject } from '../src/client/index.ts';
import type { Plan } from '../src/client/apply.ts';

/** One listener registration the document double recorded. */
interface Registration {
  type: string;
  handler: (event: unknown) => void;
  capture: boolean | undefined;
}

/** The observable state of one mounted plugin. */
interface Harness {
  registrations: Registration[];
  removals: Registration[];
  frames: (() => void)[];
  infos: unknown[][];
  errors: unknown[][];
  labels: string[];
  snapshot: () => Record<string, unknown>;
  accessor: () => unknown;
  teardown: () => void;
  restore: () => void;
}

/** Options that change what the context double answers. */
interface MountOptions {
  uiWorkspaceThrows?: boolean;
}

/** The workspace-list face: one workspace holding the two sessions below. */
function workspacesFace() {
  return {
    list: {
      getSnapshot: () => ({
        items: [{ workspaceId: 'w-a', path: 'E:/w-a', sessionIds: ['s-1', 's-2'] }],
        archivedSessionIds: [],
        phase: 'ready',
      }),
    },
  };
}

/** The session-list face: `s-1` selected, `s-2` next to it, both ready. */
function sessionsFace(open?: (id: string) => void) {
  return {
    list: {
      getSnapshot: () => ({
        current: 's-1',
        phase: 'ready',
        byId: {
          's-1': { displayTitle: 'one', updatedAt: 1 },
          's-2': { displayTitle: 'two', updatedAt: 2 },
        },
      }),
    },
    ...(open === undefined ? {} : { open }),
  };
}

/** The ui-workspace face; every call it receives is recorded in `opened`. */
function uiWorkspaceFace(opened: string[]) {
  return {
    openSession: (id: string): void => {
      opened.push(id);
    },
    connectWorkspace: (id: string): Promise<string> => {
      opened.push(`connect:${id}`);
      return Promise.resolve(id);
    },
  };
}

/**
 * Mount the plugin once against a double document and context.
 * @param plan - the service faces the plugin reads.
 * @param options - context behaviours to simulate.
 * @returns the harness; call `restore` in a `finally`.
 */
function mount(plan: Plan, options: MountOptions = {}): Harness {
  const registrations: Registration[] = [];
  const removals: Registration[] = [];
  const frames: (() => void)[] = [];
  const infos: unknown[][] = [];
  const errors: unknown[][] = [];
  const labels: string[] = [];
  const disposers: (() => void)[] = [];

  const doc = {
    activeElement: null,
    querySelector: () => null,
    addEventListener: (type: string, handler: (event: unknown) => void, capture?: boolean): void => {
      registrations.push({ type, handler, capture });
    },
    removeEventListener: (type: string, handler: (event: unknown) => void, capture?: boolean): void => {
      removals.push({ type, handler, capture });
    },
  };

  const ctx: Record<string, unknown> = {
    sessions: plan.sessions,
    workspaces: plan.workspaces,
    effect: (factory: () => () => void, label: string): (() => void) => {
      labels.push(label);
      const dispose = factory();
      disposers.push(dispose);
      return dispose;
    },
  };
  if (options.uiWorkspaceThrows === true) {
    // The modern runner's strict context proxy throws on an undeclared service.
    Object.defineProperty(ctx, 'uiWorkspace', {
      enumerable: true,
      get(): never {
        throw new Error('service is not registered');
      },
    });
  } else if (plan.uiWorkspace !== undefined) {
    ctx.uiWorkspace = plan.uiWorkspace;
  }

  const globals = globalThis as Record<string, unknown>;
  const previousDocument = globals.document;
  const previousFrame = globals.requestAnimationFrame;
  const previousAccessor = globals.__dshArrowkeyNav;
  globals.document = doc;
  globals.requestAnimationFrame = (callback: () => void): number => {
    frames.push(callback);
    return frames.length;
  };

  const originalInfo = console.info;
  const originalError = console.error;
  console.info = (...args: unknown[]): void => {
    infos.push(args);
  };
  console.error = (...args: unknown[]): void => {
    errors.push(args);
  };

  apply(ctx as unknown as Parameters<typeof apply>[0]);

  return {
    registrations,
    removals,
    frames,
    infos,
    errors,
    labels,
    snapshot: () => (globals.__dshArrowkeyNav as { snapshot: () => Record<string, unknown> }).snapshot(),
    accessor: () => globals.__dshArrowkeyNav,
    teardown: () => {
      for (const dispose of disposers) dispose();
    },
    restore: () => {
      console.info = originalInfo;
      console.error = originalError;
      globals.document = previousDocument;
      globals.requestAnimationFrame = previousFrame;
      if (previousAccessor === undefined) delete globals.__dshArrowkeyNav;
      else globals.__dshArrowkeyNav = previousAccessor;
    },
  };
}

/** Deliver one keydown to the listener the plugin installed. */
function pressKey(harness: Harness, key: string): { prevented: boolean; threw: boolean } {
  const registration = harness.registrations.find(entry => entry.type === 'keydown');
  assert.ok(registration !== undefined, 'apply must install one keydown listener');
  let prevented = false;
  const event = {
    key,
    target: null,
    defaultPrevented: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    isComposing: false,
    preventDefault: (): void => {
      prevented = true;
    },
  };
  let threw = false;
  try {
    registration.handler(event);
  } catch {
    threw = true;
  }
  return { prevented, threw };
}

test('inject declares every service the listener reads, once each', () => {
  assert.deepEqual(inject, ['sessions', 'workspaces', 'uiWorkspace']);
  assert.equal(new Set(inject).size, inject.length);
});

test('apply installs one capturing keydown listener and tears it down on unload', () => {
  const h = mount({ workspaces: workspacesFace(), sessions: sessionsFace(), uiWorkspace: uiWorkspaceFace([]) } as unknown as Plan);
  try {
    assert.equal(h.registrations.length, 1);
    assert.equal(h.registrations[0]?.type, 'keydown');
    assert.equal(h.registrations[0]?.capture, true);
    assert.equal(h.labels.length, 2);
    h.teardown();
    assert.equal(h.removals.length, 1);
    assert.equal(h.removals[0]?.handler, h.registrations[0]?.handler);
    assert.equal(h.removals[0]?.capture, true);
    assert.equal(h.accessor(), undefined);
  } finally {
    h.restore();
  }
});

test('the attach log reports which service faces the host resolved', () => {
  const h = mount({ workspaces: workspacesFace(), sessions: sessionsFace(), uiWorkspace: uiWorkspaceFace([]) } as unknown as Plan);
  try {
    assert.equal(h.infos.length, 1);
    assert.equal(h.infos[0]?.[0], 'dsh-arrowkey-nav: listener attached');
    assert.deepEqual(h.infos[0]?.[1], { sessions: true, workspaces: true, uiWorkspace: true });
  } finally {
    h.restore();
  }
});

test('an arrow press switches session, consumes the event and schedules the scroll', () => {
  const opened: string[] = [];
  const h = mount({ workspaces: workspacesFace(), sessions: sessionsFace(), uiWorkspace: uiWorkspaceFace(opened) } as unknown as Plan);
  try {
    const result = pressKey(h, 'ArrowDown');
    assert.deepEqual(opened, ['s-2']);
    assert.equal(result.prevented, true);
    assert.equal(h.frames.length, 1);
    assert.ok(h.infos.some(call => String(call[0]).includes('navigating')), 'the press must be traced');
  } finally {
    h.restore();
  }
});

test('non-arrow keys are neither consumed nor traced', () => {
  const opened: string[] = [];
  const h = mount({ workspaces: workspacesFace(), sessions: sessionsFace(), uiWorkspace: uiWorkspaceFace(opened) } as unknown as Plan);
  try {
    const result = pressKey(h, 'a');
    assert.equal(result.prevented, false);
    assert.deepEqual(opened, []);
    assert.equal(h.frames.length, 0);
    assert.equal(h.infos.length, 1, 'only the attach line may be logged');
  } finally {
    h.restore();
  }
});

test('a throwing snapshot is logged instead of breaking the listener', () => {
  let calls = 0;
  const sessions = {
    list: {
      getSnapshot: () => {
        calls += 1;
        throw new Error('snapshot gone');
      },
    },
  };
  const h = mount({ sessions, workspaces: workspacesFace(), uiWorkspace: uiWorkspaceFace([]) } as unknown as Plan);
  try {
    const result = pressKey(h, 'ArrowDown');
    assert.equal(result.threw, false);
    assert.equal(calls, 1);
    assert.equal(result.prevented, false);
    assert.equal(h.errors.length, 1);
    assert.equal(h.errors[0]?.[0], 'dsh-arrowkey-nav: keydown failed');
    assert.match(String(h.snapshot().error), /snapshot gone/);
  } finally {
    h.restore();
  }
});

test('a context that throws on uiWorkspace stays inert on that face and uses the legacy open path', () => {
  const opened: string[] = [];
  const h = mount(
    { sessions: sessionsFace(id => opened.push(id)), workspaces: workspacesFace() } as unknown as Plan,
    { uiWorkspaceThrows: true },
  );
  try {
    const attach = h.infos[0]?.[1] as Record<string, boolean>;
    assert.equal(attach.uiWorkspace, false);
    assert.equal(attach.sessions, true);
    const result = pressKey(h, 'ArrowDown');
    assert.equal(result.prevented, true);
    assert.deepEqual(opened, ['s-2']);
  } finally {
    h.restore();
  }
});

test('the console accessor reports the service snapshots and is removed with the plugin', () => {
  const h = mount({ workspaces: workspacesFace(), sessions: sessionsFace(), uiWorkspace: uiWorkspaceFace([]) } as unknown as Plan);
  try {
    const snapshot = h.snapshot();
    assert.deepEqual(snapshot.services, { sessions: true, workspaces: true, uiWorkspace: true });
    const sessionsView = snapshot.sessions as Record<string, unknown>;
    assert.equal(sessionsView.rowCount, 2);
    assert.equal(sessionsView.current, 's-1');
    const workspacesView = snapshot.workspaces as Record<string, unknown>;
    assert.equal(workspacesView.workspaceCount, 1);
    assert.equal(workspacesView.archivedCount, 0);
    h.teardown();
    assert.equal(h.accessor(), undefined);
  } finally {
    h.restore();
  }
});
