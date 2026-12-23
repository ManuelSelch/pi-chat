// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { DesktopServerSettings } from "../DesktopServerSettings.js";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("reads and displays managed logs only when the Server section is shown", async () => {
  const postMessage = vi.fn().mockResolvedValue({ status: "managed", log: "Pi Chat server: http://127.0.0.1:8788" });
  vi.stubGlobal("webkit", { messageHandlers: { piChatDiagnostics: { postMessage } } });
  const view = (visible: boolean) => <MantineProvider><DesktopServerSettings visible={visible} /></MantineProvider>;
  const page = render(view(false));

  expect(postMessage).not.toHaveBeenCalled();
  page.rerender(view(true));

  expect(await screen.findByText("Pi Chat server: http://127.0.0.1:8788")).toBeTruthy();
  expect(postMessage).toHaveBeenCalledExactlyOnceWith(null);
});

test("does not display managed logs for an external server", async () => {
  vi.stubGlobal("webkit", { messageHandlers: { piChatDiagnostics: {
    postMessage: vi.fn().mockResolvedValue({ status: "external" }),
  } } });
  render(<MantineProvider><DesktopServerSettings visible /></MantineProvider>);

  expect(await screen.findByText(/logs are managed by its original launcher/i)).toBeTruthy();
  expect(screen.queryByLabelText("Server logs")).toBeNull();
});
