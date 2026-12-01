/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { buildLiveSky } from "@/lib/live-sky";
import { SkyOrrery } from "./SkyOrrery";

// The scene module is replaced wholesale (the ThreeDChartViewer.test.tsx
// approach) so R3F/three never load in jsdom; the mock echoes the orbs it
// received so data flow through the dynamic boundary is observable.
// next/dynamic resolves the module's `default` export, so the mock must
// provide one (convertModule falls back to the whole module object, and a
// bare function module shape would render as an invalid element otherwise).
// The mock wires the REAL production context-loss handler
// (lib/webgl-context-loss) onto a canvas with the callback SkyOrrery
// passed down, so the webglcontextlost wiring is testable without three.
jest.mock("./SkyOrreryScene", () => {
  const { attachContextLossHandler } = jest.requireActual("@/lib/webgl-context-loss");

  function MockSkyOrreryScene({
    orbs,
    onContextLost,
  }: {
    orbs: { name: string }[];
    onContextLost: () => void;
  }) {
    return (
      <div data-testid="mock-sky-scene">
        <canvas
          data-testid="mock-scene-canvas"
          ref={(canvas) => {
            if (canvas && !canvas.dataset.contextLossWired) {
              canvas.dataset.contextLossWired = "true";
              attachContextLossHandler(canvas, onContextLost);
            }
          }}
        />
        {orbs.map((orb) => (
          <span key={orb.name} data-testid="mock-scene-orb" data-orb={orb.name} />
        ))}
      </div>
    );
  }

  return {
    __esModule: true,
    SkyOrreryScene: MockSkyOrreryScene,
    default: MockSkyOrreryScene,
  };
});

const FIXED_NOW = new Date(2026, 11, 1, 9, 15, 0);
const VIEW = buildLiveSky(FIXED_NOW);

/**
 * Stands in for jsdom's missing IntersectionObserver: instances are
 * recorded, and tests fire the callback manually via `trigger`.
 */
class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  static observed: Element[] = [];

  private callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    MockIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void {
    MockIntersectionObserver.observed.push(target);
  }

  unobserve(): void {}

  disconnect(): void {}

  trigger(isIntersecting: boolean): void {
    this.callback(
      [{ isIntersecting } as unknown as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
}

function mockMatchMedia(matches: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  });
}

function installIntersectionObserver(): void {
  Object.defineProperty(window, "IntersectionObserver", {
    configurable: true,
    writable: true,
    value: MockIntersectionObserver,
  });
}

function allowWebGL(): void {
  Object.defineProperty(window, "WebGLRenderingContext", {
    configurable: true,
    writable: true,
    value: class MockWebGLRenderingContext {},
  });
  jest
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue({} as CanvasRenderingContext2D);
}

beforeEach(() => {
  MockIntersectionObserver.instances = [];
  MockIntersectionObserver.observed = [];
});

afterEach(() => {
  jest.restoreAllMocks();
  Reflect.deleteProperty(window, "matchMedia");
  Reflect.deleteProperty(window, "IntersectionObserver");
  Reflect.deleteProperty(window, "WebGLRenderingContext");
});

describe("SkyOrrery", () => {
  it("renders the static fallback when the visitor prefers reduced motion", () => {
    mockMatchMedia(true);
    allowWebGL();
    installIntersectionObserver();

    render(<SkyOrrery orbs={VIEW.orbs} />);

    expect(screen.getByTestId("sky-orrery-fallback")).toBeInTheDocument();
    expect(screen.queryByTestId("mock-sky-scene")).not.toBeInTheDocument();
    // No scene machinery at all: no observer was ever created.
    expect(MockIntersectionObserver.instances).toHaveLength(0);
  });

  it("renders the static fallback when WebGL is unavailable", () => {
    mockMatchMedia(false);
    // The plan's scenario: context creation returns null.
    Object.defineProperty(window, "WebGLRenderingContext", {
      configurable: true,
      writable: true,
      value: class MockWebGLRenderingContext {},
    });
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    installIntersectionObserver();

    render(<SkyOrrery orbs={VIEW.orbs} />);

    expect(screen.getByTestId("sky-orrery-fallback")).toBeInTheDocument();
    expect(screen.queryByTestId("mock-sky-scene")).not.toBeInTheDocument();
    expect(MockIntersectionObserver.instances).toHaveLength(0);
  });

  it("waits for the container to intersect before dynamically loading the scene", async () => {
    mockMatchMedia(false);
    allowWebGL();
    installIntersectionObserver();

    render(<SkyOrrery orbs={VIEW.orbs} />);

    // Before any intersection: the fallback stands in, the scene is absent,
    // and an observer watches the component's container.
    expect(screen.getByTestId("sky-orrery-fallback")).toBeInTheDocument();
    expect(screen.queryByTestId("mock-sky-scene")).not.toBeInTheDocument();
    expect(MockIntersectionObserver.instances).toHaveLength(1);
    expect(MockIntersectionObserver.observed[0]).toBe(screen.getByTestId("sky-orrery"));

    // A non-intersecting callback must not start the scene.
    MockIntersectionObserver.instances[0].trigger(false);
    expect(screen.queryByTestId("mock-sky-scene")).not.toBeInTheDocument();

    // The section scrolls into view: now the scene loads.
    MockIntersectionObserver.instances[0].trigger(true);
    expect(await screen.findByTestId("mock-sky-scene")).toBeInTheDocument();
    expect(screen.queryByTestId("sky-orrery-fallback")).not.toBeInTheDocument();

    // The orbs the section computed reached the scene intact.
    const sceneOrbs = screen.getAllByTestId("mock-scene-orb");
    expect(sceneOrbs).toHaveLength(VIEW.orbs.length);
    expect(sceneOrbs.map((orb) => orb.getAttribute("data-orb"))).toEqual(
      VIEW.orbs.map((orb) => orb.name),
    );
  });

  it("degrades to the static fallback when the scene's WebGL context is lost", async () => {
    mockMatchMedia(false);
    allowWebGL();
    installIntersectionObserver();

    render(<SkyOrrery orbs={VIEW.orbs} />);

    // Scene active: context-loss wiring reached the canvas via onCreated.
    act(() => {
      MockIntersectionObserver.instances[0].trigger(true);
    });
    const canvas = await screen.findByTestId("mock-scene-canvas");

    // Simulate the browser's context-lost event, with preventDefault
    // spyable — the production handler must call it (WebGL spec: without
    // it the loss is treated as recoverable) before degrading.
    const event = new Event("webglcontextlost", { cancelable: true });
    const preventDefault = jest.spyOn(event, "preventDefault");
    fireEvent(canvas, event);
    expect(preventDefault).toHaveBeenCalled();

    expect(screen.getByTestId("sky-orrery-fallback")).toBeInTheDocument();
    expect(screen.queryByTestId("mock-sky-scene")).not.toBeInTheDocument();
  });
});
