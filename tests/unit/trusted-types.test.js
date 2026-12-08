import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SOURCE = fs.readFileSync(path.join(process.cwd(), 'public', 'js', 'app.js'), 'utf8');
const ORIGIN = 'https://qampus.test';

function loadApp() {
  const window = {
    location: { origin: ORIGIN, href: `${ORIGIN}/queue` },
    URL,
    trustedTypes: {
      createPolicy(name, options) {
        return {
          name,
          createHTML: options.createHTML,
          createScriptURL: options.createScriptURL,
        };
      },
    },
    addEventListener() {},
  };
  const document = {
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    documentElement: { classList: { add() {} }, clientHeight: 800 },
  };

  vm.runInNewContext(SOURCE, {
    window,
    document,
    URL,
    console,
    setTimeout,
    clearTimeout,
  });
  return window;
}

describe('trusted types policy', () => {
  it('turns the service worker path into a trusted script URL', () => {
    const window = loadApp();

    expect(window.qampusTrustedScriptUrl('/sw.js')).toBe('/sw.js');
  });

  it('refuses a cross-origin script URL', () => {
    const window = loadApp();

    expect(() => window.qampusTrustedScriptUrl('https://evil.example/worker.js')).toThrow(
      'Blocked cross-origin script URL.',
    );
  });

  it('returns the raw value when trusted types are unavailable', () => {
    const window = loadApp();
    delete window.trustedTypes;

    expect(window.qampusTrustedScriptUrl('/sw.js')).toBe('/sw.js');
  });
});
