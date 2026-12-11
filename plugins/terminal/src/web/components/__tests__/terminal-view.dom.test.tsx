// @vitest-environment jsdom
import { createRef } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, expect, test, vi } from "vitest";
import { TerminalView, type TerminalViewProps } from "../TerminalView.js";
import { TerminalConfirmation } from "../TerminalConfirmation.js";
afterEach(cleanup);
function view(overrides: Partial<TerminalViewProps> = {}) {
  const props: TerminalViewProps = { sessionId: "one", connected: true, busy: false, ready: true, error: null, gap: false, stopped: false, mount: createRef(), onRetry: vi.fn(), onStart: vi.fn(), ...overrides };
  render(<MantineProvider><TerminalView {...props}/></MantineProvider>);
  return props;
}

test("shows a retryable failure without changing the terminal session", () => {
  const props = view({ error: "Could not start the host shell." });
  expect(screen.getByRole("alert").textContent).toContain("Could not start the host shell.");
  fireEvent.click(screen.getByRole("button", { name: "Retry connection" }));
  expect(props.onRetry).toHaveBeenCalledOnce();
  expect(screen.getByRole("region", { name: "Terminal" }).getAttribute("data-session-id")).toBe("one");
});

test("makes history loss and reconnect state explicit and disables offline start", () => {
  view({ connected: false, gap: true, stopped: true });
  expect(screen.getAllByRole("status").map(item => item.textContent).join(" ")).toContain("Earlier terminal output was truncated.");
  expect(screen.getAllByRole("status").map(item => item.textContent).join(" ")).toContain("Disconnected.");
  expect((screen.getByRole("button", { name: "Start terminal" }) as HTMLButtonElement).disabled).toBe(true);
});

test("exposes initializing or mutating state and starts only on an explicit action", () => {
  const props = view({ ready: false, stopped: true });
  expect(screen.getByRole("region", { name: "Terminal" }).getAttribute("aria-busy")).toBe("true");
  expect(props.onStart).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Start terminal" }));
  expect(props.onStart).toHaveBeenCalledOnce();
});

test("restart confirmation has only its question and two actions, without a close X", () => {
  const cancel = vi.fn();
  render(<MantineProvider><TerminalConfirmation opened action="restart" connected onClose={cancel} onConfirm={vi.fn()} onExited={vi.fn()}/></MantineProvider>);
  expect(screen.getByRole("dialog", { name: "Restart terminal?" })).toBeTruthy();
  expect(screen.getAllByRole("button").map(button => button.textContent)).toEqual(["Cancel", "Restart terminal"]);
  expect(screen.queryByText(/This ends/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(cancel).toHaveBeenCalledOnce();
});
