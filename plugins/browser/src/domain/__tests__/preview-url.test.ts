import { expect, test } from "vitest";
import { previewUrl } from "../preview-url.js";

const origin = "http://localhost:8788";

test("normalizes explicit local and remote HTTP(S) previews", () => {
  expect(previewUrl("  http://localhost:5173  ", origin)).toBe("http://localhost:5173/");
  expect(previewUrl("https://example.test/mock?q=1#detail", origin)).toBe("https://example.test/mock?q=1#detail");
  expect(previewUrl("http://[::1]:5173", origin)).toBe("http://[::1]:5173/");
});

test.each(["", "localhost:5173", "/preview", "//example.test", "not a url", "javascript:alert(1)", "data:text/html,test", "file:///tmp/mock.html", "ftp://example.test"])(
  "rejects invalid or non-HTTP destinations: %s", input => {
    expect(() => previewUrl(input, origin)).toThrow("Enter a full http:// or https:// preview URL.");
  },
);

test("rejects credentials and the chat application's origin", () => {
  expect(() => previewUrl("https://user:secret@example.test", origin)).toThrow("credentials");
  expect(() => previewUrl(origin + "/settings", origin)).toThrow("different origin");
});
