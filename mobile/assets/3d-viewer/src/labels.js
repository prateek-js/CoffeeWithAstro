import * as THREE from "three";

/**
 * Vanilla stand-in for drei's `<Billboard><Text/></Billboard>` (TASK-031a) —
 * a `THREE.Sprite` always faces the camera, which is exactly Billboard's
 * job, and a canvas-texture gives us the same outlined-text look web gets
 * from `<Text outlineWidth outlineColor>`.
 */
export function makeTextSprite(text, { fontSize = 32, color = "#ffffff", outlineColor = "#090d16", outlineWidth = 2 } = {}) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = `600 ${fontSize}px sans-serif`;
  ctx.font = font;
  const metrics = ctx.measureText(text);
  const padding = fontSize * 0.6;
  canvas.width = Math.ceil(metrics.width + padding * 2);
  canvas.height = Math.ceil(fontSize * 1.6 + padding);

  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = outlineWidth * 2;
  ctx.strokeStyle = outlineColor;
  ctx.fillStyle = color;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  ctx.strokeText(text, cx, cy);
  ctx.fillText(text, cx, cy);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);

  const worldHeight = fontSize / 22;
  const aspect = canvas.width / canvas.height;
  sprite.scale.set(worldHeight * aspect, worldHeight, 1);
  return sprite;
}

export function setSpriteText(sprite, text, opts) {
  const fresh = makeTextSprite(text, opts);
  sprite.material.map.dispose();
  sprite.material.map = fresh.material.map;
  sprite.material.needsUpdate = true;
  sprite.scale.copy(fresh.scale);
}
