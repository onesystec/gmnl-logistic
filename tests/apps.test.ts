import test from "node:test";
import assert from "node:assert/strict";
import { APPS } from "../lib/apps";

test("hay cinco aplicaciones con enlace https y sin repetir", () => {
  assert.equal(APPS.length, 5);
  assert.equal(new Set(APPS.map((a) => a.id)).size, 5);
  for (const a of APPS) {
    assert.match(a.url, /^https:\/\//);
    assert.match(a.logo, /^\/apps\/[a-z]+\.png$/);
  }
});
