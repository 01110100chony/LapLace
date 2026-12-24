import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewExcerpt } from "../src/sourceReview.ts";
test("Sinais de revisão não promovem um hash a conflito", () => {
  for (const [path, before, after, kind] of [
    ["api.ts", 'unit="centavos"', 'unit="reais"', "possible"],
    ["api.ts", 'unit="centavos"', '// revisão\nunit="centavos"', "editorial"],
    ["api.ts", 'url="https://a"', 'url="https://b"', "possible"],
    ["api.py", "# old\nx=1", "# new\nx=1", "editorial"],
    ["a.md", "# heading", "# changed", "possible"],
    ["api.ts", "a\nb", "a\nb", "outside"],
    ["api.ts", "a\r\nb", "a\nb", "editorial"],
    ["api.ts", "one\ntwo", "one", "possible"],
  ] as const)
    assert.equal(reviewExcerpt(path, before, after).kind, kind);
  assert.equal(reviewExcerpt("x", "a\nb", "a\nc").index, 1);
});
