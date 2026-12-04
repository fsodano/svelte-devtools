import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SvelteDevToolsAPI } from '@fsodano/svelte-devtools-types';
import { runtime } from '../../packages/runtime/src/index.js';

const api = (window as unknown as { __SVELTE_DEVTOOLS__: SvelteDevToolsAPI }).__SVELTE_DEVTOOLS__;

interface RecordedEvent {
  type: string;
  timestamp: number;
  data: {
    componentId?: string;
    componentName?: string;
    key?: string;
    value?: unknown;
    data?: unknown;
  };
}

function eventsOfType(type: string): RecordedEvent[] {
  return api.getTimeline().filter(event => event.type === type) as unknown as RecordedEvent[];
}

function lastOfType(type: string): RecordedEvent {
  const matches = eventsOfType(type);
  expect(matches.length).toBeGreaterThan(0);
  return matches[matches.length - 1]!;
}

afterEach(() => {
  // Every test owns the components it registers. Unregistering also removes the
  // state setters; the clear guards against placeholders created by handleState.
  for (const component of runtime.getAllComponents()) runtime.unregisterComponent(component.id);
  runtime.getState().components.clear();
  runtime._registerStateStore.clear();
  // Leaving the page for good drops the recorded timeline
  // (packages/runtime/src/index.ts:692), so each test starts with no events.
  window.dispatchEvent(new Event('pagehide'));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('runtime.emit records the display value', () => {
  it('maps state events to the state:change timeline type', () => {
    runtime.emit({ type: 'state', timestamp: 1, value: 42 });
    const event = lastOfType('state:change');
    expect(event.timestamp).toBe(1);
    expect(event.data.value).toBe(42);
  });

  it('records primitives that JSON cannot represent', () => {
    runtime.emit({ type: 'state', timestamp: 1, value: 12n });
    expect(lastOfType('state:change').data.value).toBe('12n');

    runtime.emit({ type: 'state', timestamp: 1, value: Symbol('marker') });
    expect(lastOfType('state:change').data.value).toBe('[Symbol]');

    runtime.emit({ type: 'state', timestamp: 1, value: Infinity });
    expect(lastOfType('state:change').data.value).toBe('Infinity');

    runtime.emit({ type: 'state', timestamp: 1, value: -0 });
    expect(lastOfType('state:change').data.value).toBe('-0');
  });

  it('keeps undefined as undefined and converts functions and DOM nodes', () => {
    runtime.emit({ type: 'state', timestamp: 1, value: undefined });
    const undefinedEvent = lastOfType('state:change');
    expect(undefinedEvent.data).toHaveProperty('value');
    expect(undefinedEvent.data.value).toBeUndefined();

    runtime.emit({ type: 'state', timestamp: 1, value: () => 1 });
    expect(lastOfType('state:change').data.value).toBe('[Function]');

    runtime.emit({ type: 'state', timestamp: 1, value: document.createElement('div') });
    expect(lastOfType('state:change').data.value).toBe('[DOM Node]');
  });

  it('records arrays with their length and marks holes', () => {
    const sparse: unknown[] = [1];
    sparse[2] = 3;
    runtime.emit({ type: 'state', timestamp: 1, value: sparse });
    expect(lastOfType('state:change').data.value).toEqual([1, '[undefined]', 3]);
  });

  it('records Map and Set structure', () => {
    runtime.emit({ type: 'state', timestamp: 1, value: new Map<string, unknown>([['a', 1], ['fn', () => 1]]) });
    expect(lastOfType('state:change').data.value).toEqual({ type: 'Map', entries: [['a', 1], ['fn', '[Function]']] });

    // Map keys are inspected, not stringified, so a numeric key stays numeric.
    runtime.emit({ type: 'state', timestamp: 1, value: new Map<unknown, unknown>([[1, 'one']]) });
    expect(lastOfType('state:change').data.value).toEqual({ type: 'Map', entries: [[1, 'one']] });

    runtime.emit({ type: 'state', timestamp: 1, value: new Set<unknown>([1, () => 1]) });
    expect(lastOfType('state:change').data.value).toEqual({ type: 'Set', values: [1, '[Function]'] });
  });

  it('keeps function-valued properties and returns an empty object for a bare instance', () => {
    runtime.emit({ type: 'state', timestamp: 1, value: { name: 'test', method: () => 1 } });
    expect(lastOfType('state:change').data.value).toEqual({ name: 'test', method: '[Function]' });

    class Empty {}
    runtime.emit({ type: 'state', timestamp: 1, value: new Empty() });
    expect(lastOfType('state:change').data.value).toEqual({});
  });

  it('marks a getter property instead of invoking it, and marks circular references', () => {
    const getter = vi.fn(() => 42);
    const value: Record<string, unknown> = { plain: 'kept' };
    Object.defineProperty(value, 'computed', { get: getter, enumerable: true });
    runtime.emit({ type: 'state', timestamp: 1, value });
    expect(lastOfType('state:change').data.value).toEqual({ plain: 'kept', computed: '[Getter]' });
    expect(getter).not.toHaveBeenCalled();

    const circular: Record<string, unknown> = {};
    circular.self = circular;
    runtime.emit({ type: 'state', timestamp: 1, value: circular });
    expect(lastOfType('state:change').data.value).toEqual({ self: '[Circular]' });
  });

  it('sanitizes the data field as well as the value field', () => {
    runtime.emit({ type: 'trace:trigger', timestamp: 2, data: new Map<string, unknown>([['fn', () => 1]]) });
    const event = lastOfType('trace:trigger');
    expect(event.data.data).toEqual({ type: 'Map', entries: [['fn', '[Function]']] });
  });
});

describe('runtime.handleState', () => {
  it('creates a placeholder component and stores the raw value', () => {
    const raw = { fn: () => 1 };
    runtime.handleState('state:placeholder', 'value', 'init', raw);

    const component = runtime.getState().components.get('state:placeholder');
    expect(component).toBeDefined();
    expect(component!.name).toBe('Unknown');
    expect(component!.isPlaceholder).toBe(true);
    // The component keeps the live value; only the event is sanitized.
    expect(component!.state.get('value')).toBe(raw);

    const event = lastOfType('state:change');
    expect(event.data.componentId).toBe('state:placeholder');
    expect(event.data.value).toEqual({ fn: '[Function]' });
  });

  it('stores state for a registered component and reports its name', () => {
    runtime.registerComponent('state:counter', 'Counter', '/src/Counter.svelte');
    const raw = new Map<string, unknown>([['a', 1]]);
    runtime.handleState('state:counter', 'data', 'update', raw);

    const component = runtime.getState().components.get('state:counter')!;
    expect(component.state.get('data')).toBe(raw);

    const event = lastOfType('state:change');
    expect(event.data.componentId).toBe('state:counter');
    expect(event.data.componentName).toBe('Counter');
    expect(event.data.key).toBe('data');
    expect(event.data.value).toEqual({ type: 'Map', entries: [['a', 1]] });
  });

  it('tracks multiple keys independently', () => {
    runtime.registerComponent('state:form', 'Form', '/src/Form.svelte');
    runtime.handleState('state:form', 'username', 'update', 'alice');
    runtime.handleState('state:form', 'count', 'update', 3);

    const component = runtime.getState().components.get('state:form')!;
    expect(component.state.size).toBe(2);
    expect(component.state.get('username')).toBe('alice');
    expect(component.state.get('count')).toBe(3);
  });
});

describe('runtime.registerComponent', () => {
  it('registers synchronously and ignores a duplicate ID', () => {
    runtime.registerComponent('reg:one', 'Counter', '/src/Counter.svelte');
    expect(runtime.getState().components.has('reg:one')).toBe(true);

    runtime.registerComponent('reg:one', 'Renamed', '/src/Other.svelte');
    expect(runtime.getState().components.get('reg:one')!.name).toBe('Counter');
  });

  it('lists every registered component', () => {
    runtime.registerComponent('reg:a', 'A', 'A.svelte');
    runtime.registerComponent('reg:b', 'B', 'B.svelte');
    runtime.registerComponent('reg:c', 'C', 'C.svelte');
    expect(runtime.getAllComponents().map(component => component.id).sort()).toEqual(['reg:a', 'reg:b', 'reg:c']);
  });

  it('resolves the parent from the window registry on the deferred pass', async () => {
    vi.stubGlobal('__SVELTE_DEVTOOLS_REGISTRY__', new Map([
      ['reg:parent', { id: 'reg:parent', name: 'Layout', filename: 'Layout.svelte' }],
      ['reg:child', { id: 'reg:child', name: 'Page', filename: 'Page.svelte', parentId: 'reg:parent' }],
    ]));
    runtime.registerComponent('reg:parent', 'Layout', 'Layout.svelte');
    runtime.registerComponent('reg:child', 'Page', 'Page.svelte');

    await vi.waitFor(() => expect(runtime.getState().components.get('reg:child')!.parentId).toBe('reg:parent'));
  });

  it('removes the component and its state setters on unregister', () => {
    runtime.registerComponent('reg:gone', 'Gone', 'Gone.svelte');
    runtime._registerState('reg:gone', 'count', () => {});
    expect(runtime._registerStateStore.has('reg:gone')).toBe(true);

    runtime.unregisterComponent('reg:gone');
    expect(runtime.getState().components.has('reg:gone')).toBe(false);
    expect(runtime._registerStateStore.has('reg:gone')).toBe(false);
  });
});
