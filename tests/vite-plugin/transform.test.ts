import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import { getStableId } from '../../packages/vite-plugin/src/stable-id.js';
import { svelteDevTools } from '../../packages/vite-plugin/src/index.js';

// Vite types the `transform` hook as an object hook, so narrow it to the plain
// method this plugin actually returns (packages/vite-plugin/src/index.ts:530).
type Transform = (code: string, id: string) => { code: string; map: unknown } | null;
const transform = svelteDevTools().transform as Transform;

const ROOT = process.cwd();

function transformComponent(code: string, id: string): string {
  const result = transform(code, id);
  expect(result).not.toBeNull();
  return result!.code;
}

describe('getStableId', () => {
  it('returns the same ID for the same file path', () => {
    expect(getStableId('/project/src/lib/Counter.svelte', '/project'))
      .toBe(getStableId('/project/src/lib/Counter.svelte', '/project'));
  });

  it('returns different IDs for different file paths', () => {
    expect(getStableId('/project/src/lib/Counter.svelte', '/project'))
      .not.toBe(getStableId('/project/src/lib/Timer.svelte', '/project'));
  });

  it('prefixes IDs with svt-', () => {
    expect(getStableId('/project/src/App.svelte', '/project')).toMatch(/^svt-/);
  });

  it('hashes characters that are unsafe in a URL-safe form', () => {
    expect(getStableId('/project/src/lib/My$Component.svelte', '/project')).toMatch(/^svt-[a-z0-9]+$/);
  });

  it('hashes the path relative to root, so root changes the ID', () => {
    const id = resolve('/project/src/App.svelte');
    expect(getStableId(id, resolve('/project'))).toBe(getStableId('src/App.svelte', ''));
    expect(getStableId(id, resolve('/project'))).not.toBe(getStableId(id, resolve('/project/src')));
  });
});

describe('plugin transform filtering', () => {
  it('returns null for a file that does not match the include filter', () => {
    expect(transform('<script>let x = 0;</script>', '/project/src/app.ts')).toBeNull();
  });

  it('returns null for a path under node_modules', () => {
    expect(transform('<script>let x = 0;</script><div></div>', '/project/node_modules/pkg/index.svelte')).toBeNull();
  });

  it('returns null for a path under .svelte-kit/generated', () => {
    expect(transform('<script>let x = 0;</script><div></div>', '/project/.svelte-kit/generated/root.svelte')).toBeNull();
  });
});

describe('component metadata injection', () => {
  const id = '/project/src/lib/Counter.svelte';
  const componentId = getStableId(id, ROOT);

  it('tags every real element with the component identity', () => {
    const output = transformComponent(
      `<script>\n  let count = $state(0);\n</script>\n<div class="app"><span>hello</span></div>`,
      id
    );

    expect(output).toContain('<div data-svelte-devtools-id={');
    expect(output).toContain('data-svelte-component="Counter"');
    expect(output).toMatch(/<span data-svelte-devtools-id=\{[^}]+\}/);
    expect(output).not.toMatch(/<script[^>]*data-svelte-devtools-id/);
    expect(output).not.toMatch(/<style[^>]*data-svelte-devtools-id/);
  });

  it('registers the component in the window registry and the runtime', () => {
    const output = transformComponent(`<script>let count = $state(0);</script>\n<div></div>`, id);

    expect(output).toContain('window.__SVELTE_DEVTOOLS_REGISTRY__||=new Map()');
    expect(output).toContain('window.__SVELTE_DEVTOOLS_REGISTRY__.set(');
    // The registry key is built from getStableId(id, root) plus the instance suffix.
    expect(output).toContain(JSON.stringify(componentId + ':'));
    expect(output).toContain('name:"Counter"');
    expect(output).toContain(`filename:"${id}"`);
    expect(output).toContain('registerComponent(');
    expect(output).toContain(`"Counter","${id}")`);
  });

  it('injects a $inspect hook for a $state declaration', () => {
    const output = transformComponent(`<script>let count = $state(0);</script>\n<div></div>`, id);

    expect(output).toContain('$inspect(count).with(');
    expect(output).toContain("'count',t,v[0]");
    expect(output).toContain('handleState(');
    expect(output).not.toContain('$effect');
  });

  it('injects $effect tracking for Spring and Tween declarations', () => {
    const output = transformComponent(
      `<script>\n  import { Spring, Tween } from 'svelte/motion';\n  const spring = new Spring(0);\n  const tween = new Tween(0);\n</script>\n<div></div>`,
      id
    );

    expect(output.match(/\$effect\(\(\)=>\{const s=spring;/g)).toHaveLength(1);
    expect(output.match(/\$effect\(\(\)=>\{const s=tween;/g)).toHaveLength(1);
    expect(output.match(/'update',\{current:s\?\.current,target:s\?\.target,stiffness:s\?\.stiffness,damping:s\?\.damping\}/g)).toHaveLength(2);
  });
});
