// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { VersionsPanel } from "../versions/components/VersionsPanel.js";
import { VersionsContainer } from "../versions/components/VersionsContainer.js";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each(["dev", "v0.3.0"])("renders only the Pi Chat %s build as a small muted footer", chat => {
  render(<MantineProvider><VersionsPanel chat={chat} /></MantineProvider>);

  const footer = screen.getByText(`Pi Chat ${chat}`, { exact: true });
  expect(footer.tagName).toBe("FOOTER");
  expect(footer.getAttribute("data-size")).toBe("xs");
  expect(footer.style.color).toBe("var(--mantine-color-dimmed)");
  expect(screen.queryByText(/Pi Server|Pi SDK|Unavailable/)).toBeNull();
  expect(screen.queryByRole("group", { name: "Versions" })).toBeNull();
});

it("renders the bundled Chat identity without fetching runtime versions", () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);

  const { unmount } = render(<MantineProvider><VersionsContainer /></MantineProvider>);

  expect(screen.getByText("Pi Chat dev", { exact: true })).toBeTruthy();
  expect(screen.queryByText(/Pi Server|Pi SDK|Unavailable/)).toBeNull();
  unmount();
  expect(fetcher).not.toHaveBeenCalled();
});
