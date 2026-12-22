import { strict as assert } from "node:assert";
import { test } from "node:test";
import jsQR from "jsqr";
import { drawPass, entryCode } from "../src/lib/entry";

test("phone and PDF pass images decode to the same single-use credential", () => {
  const code = "c6aa30cc-9887-41d7-8986-ca430a733e12";
  for (const scale of [8, 12]) {
    let pixels: Uint8ClampedArray;
    const context = {
      fillStyle: "",
      fillRect(x: number, y: number, w: number, h: number) {
        if (this.fillStyle === "#fff") {
          pixels = new Uint8ClampedArray(w * h * 4).fill(255);
          return;
        }
        for (let row = y; row < y + h; row++) {
          for (let col = x; col < x + w; col++) {
            const i = 4 * (row * canvas.width + col);
            pixels.fill(0, i, i + 3);
          }
        }
      },
    };
    const canvas = {width: 0, height: 0, getContext: () => context};
    drawPass(canvas as unknown as HTMLCanvasElement, code, scale);
    const decoded = jsQR(pixels!, canvas.width, canvas.height);
    assert.equal(entryCode(decoded!.data), code);
  }
  assert.equal(entryCode(code), null);
  assert.equal(entryCode("https://example.org"), null);
  assert.equal(entryCode("bookit:entry:1:1234"), null);
});
