import assert from "node:assert/strict";
import { test } from "node:test";
import { createNativeCanvasPresenter } from "../src/native-overlay.js";

test("the desktop presenter keeps up when the native view is ready", async (t) => {
  const pixels = new Uint8ClampedArray([24, 21, 26, 255, 0, 0, 0, 0]);
  const context = {
    canvas: { width: 2, height: 1 },
    getImageData: t.mock.fn(() => ({ data: pixels })),
  };
  const invoke = t.mock.fn(async () => {});
  const present = createNativeCanvasPresenter(context, invoke);

  for (let frame = 0; frame < 120; frame++) {
    await present();
  }

  assert.equal(invoke.mock.callCount(), 120);
  assert.deepEqual(context.getImageData.mock.calls[0].arguments, [0, 0, 2, 1]);
  const [command, payload, options] = invoke.mock.calls[0].arguments;
  assert.equal(command, "present_native_canvas");
  assert.equal(payload, pixels.buffer);
  assert.deepEqual(options.headers, { "x-catz-frame-width": "2", "x-catz-frame-height": "1" });
});

test("a busy native view skips stale frames before reading their pixels", async (t) => {
  const context = {
    canvas: { width: 1, height: 1 },
    getImageData: t.mock.fn(() => ({ data: new Uint8ClampedArray(4) })),
  };
  let acknowledge;
  const invoke = t.mock.fn(() => new Promise((resolve) => { acknowledge = resolve; }));
  const present = createNativeCanvasPresenter(context, invoke);

  const first = present();
  await present();
  assert.equal(invoke.mock.callCount(), 1);
  assert.equal(context.getImageData.mock.callCount(), 1);
  acknowledge();
  await first;

  const next = present();
  assert.equal(invoke.mock.callCount(), 2);
  acknowledge();
  await next;
});
