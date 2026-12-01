/**
 * Wires a WebGL "context lost" handler onto a canvas element. Kept in its
 * own dependency-free module so tests can exercise the real wiring on a
 * mock canvas without importing three/@react-three/fiber.
 */
export function attachContextLossHandler(
  domElement: HTMLCanvasElement,
  onContextLost: () => void,
): void {
  domElement.addEventListener("webglcontextlost", (event) => {
    // Per the WebGL spec, calling preventDefault() declares the context
    // lost to the browser (it stops treating the loss as recoverable) —
    // the listener's host then degrades instead of waiting for a restore.
    event.preventDefault();
    onContextLost();
  });
}
