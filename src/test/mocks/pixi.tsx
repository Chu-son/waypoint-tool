/**
 * Shared PixiJS stand-ins for jsdom, where WebGL is unavailable.
 *
 * Usage (vi.mock factories are hoisted, so import lazily):
 *   vi.mock('@pixi/react', () => import('../../test/mocks/pixi').then((m) => m.pixiReactMock));
 *   vi.mock('pixi.js', () => import('../../test/mocks/pixi').then((m) => m.pixiJsMock));
 *
 * `<pixiContainer>` and friends render as inert custom DOM elements under jsdom, so layer
 * components can still be mounted. To assert what a `draw` callback paints, pass a
 * `createGraphicsRecorder()` to it and inspect `calls`.
 */
import { vi } from 'vitest';
import type { ReactNode } from 'react';

/** The ticker of the mocked application: whether the canvas is drawing frames (`started`). */
export const mockTicker = {
  started: true,
  start() {
    this.started = true;
  },
  stop() {
    this.started = false;
  },
};

const mockApp = { renderer: { resolution: 1 }, canvas: document.createElement('canvas'), ticker: mockTicker };

export const pixiReactMock = {
  Application: ({ children, background }: { children?: ReactNode; background?: unknown }) => (
    <div data-testid="pixi-app" data-background={background as string | undefined}>
      {children}
    </div>
  ),
  extend: vi.fn(),
  useApplication: () => ({ app: mockApp }),
  useTick: vi.fn(),
};

class MockFilter {
  destroy = vi.fn();
  resources: Record<string, unknown>;
  constructor(options?: { resources?: Record<string, unknown> }) {
    this.resources = options?.resources ?? {};
  }
}

class MockUniformGroup {
  uniforms: Record<string, unknown>;
  constructor(uniforms?: Record<string, unknown>) {
    this.uniforms = uniforms ?? {};
  }
}

/** Keeps what it was built from, so a test can check the pixels a texture was made of. */
class MockBufferImageSource {
  resource: unknown;
  width: number;
  height: number;
  format: unknown;
  constructor(options: { resource: unknown; width: number; height: number; format?: unknown }) {
    this.resource = options.resource;
    this.width = options.width;
    this.height = options.height;
    this.format = options.format;
  }
}

class MockTexture {
  static from = vi.fn(() => ({ destroy: vi.fn() }));
  static EMPTY = {};
  static WHITE = {};
  source: MockBufferImageSource | undefined;
  width: number;
  height: number;
  destroy = vi.fn();
  constructor(options?: { source?: MockBufferImageSource }) {
    this.source = options?.source;
    this.width = options?.source?.width ?? 0;
    this.height = options?.source?.height ?? 0;
  }
}

class MockRectangle {
  constructor(
    public x = 0,
    public y = 0,
    public width = 0,
    public height = 0,
  ) {}
}

export const pixiJsMock = {
  Container: vi.fn(() => ({ destroy: vi.fn() })),
  Sprite: vi.fn(() => ({ destroy: vi.fn() })),
  Graphics: vi.fn(() => createGraphicsRecorder()),
  Text: vi.fn(() => ({ destroy: vi.fn() })),
  TextStyle: vi.fn(),
  Texture: MockTexture,
  BufferImageSource: MockBufferImageSource,
  Rectangle: MockRectangle,
  CullerPlugin: {},
  extensions: { add: vi.fn() },
  Filter: MockFilter,
  GlProgram: { from: vi.fn(() => ({})) },
  UniformGroup: MockUniformGroup,
  CanvasTextMetrics: {
    measureText: (text: string) => {
      const lines = text.split('\n');
      return {
        width: Math.max(...lines.map((l) => l.length)) * 6,
        height: lines.length * 12,
        lines,
      };
    },
  },
};

export type GraphicsCall = { method: string; args: unknown[] };

/**
 * A chainable fake of `PIXI.Graphics` that records every drawing call, so tests can assert
 * what was painted (shapes, colors) without depending on how the layer builds it.
 */
export function createGraphicsRecorder() {
  const calls: GraphicsCall[] = [];
  const target = { calls } as Record<string | symbol, unknown> & { calls: GraphicsCall[] };
  const proxy: Record<string | symbol, unknown> & { calls: GraphicsCall[] } = new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop];
      return (...args: unknown[]) => {
        calls.push({ method: String(prop), args });
        return proxy;
      };
    },
  });
  return proxy;
}
