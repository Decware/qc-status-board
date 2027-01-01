import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { accessCookieValue, codesMatch, cookieUnlocks } from "../src/lib/access.ts";

describe("board access cookie", () => {
  it("accepts only the cookie minted from the shop code", () => {
    const code = "shop-code-example";
    const cookie = accessCookieValue(code);
    assert.equal(cookieUnlocks(cookie, code), true);
    assert.equal(cookieUnlocks(cookie, "other-code"), false);
    assert.equal(cookieUnlocks("nope", code), false);
    assert.equal(cookieUnlocks(undefined, code), false);
  });

  it("rejects codes of different lengths", () => {
    assert.equal(codesMatch("abc", "abcd"), false);
    assert.equal(codesMatch("same", "same"), true);
  });
});
