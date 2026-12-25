// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { OverlayController, useOverlays } from "../OverlayController.js";

afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });

function Navigation() {
  const overlays = useOverlays();
  return <>
    <button onClick={() => overlays.open("quickOpen")}>Search</button>
    <button onClick={() => overlays.openSettings("quickOpen")}>Search settings</button>
    <button onClick={() => overlays.openSettings()}>Direct settings</button>
    <button onClick={overlays.backFromSettings}>Back</button>
    <button onClick={overlays.dismissSettings}>Close settings</button>
    <output>{JSON.stringify({ ...overlays.state, origin: overlays.settingsOrigin, resume: overlays.resumeQuickOpen })}</output>
  </>;
}

function start() { render(<MantineProvider><OverlayController><Navigation /></OverlayController></MantineProvider>); }

it("opens Settings on a dedicated route without changing the connection query", () => {
  window.history.replaceState(null, "", "/?invite=workspace");
  start();
  fireEvent.click(screen.getByText("Direct settings"));

  expect(window.location.pathname).toBe("/settings");
  expect(window.location.search).toBe("?invite=workspace");
});

it("opens a direct Settings URL without requiring an overlay trigger", () => {
  window.history.replaceState(null, "", "/settings");
  start();

  expect(screen.getByRole("status").textContent).toContain('"settings":true');
});

it("replaces the switcher with Settings and resumes it on Back", async () => {
  start();
  fireEvent.click(screen.getByText("Search"));
  fireEvent.click(screen.getByText("Search settings"));

  expect(screen.getByRole("status").textContent).toContain('"quickOpen":false');
  expect(screen.getByRole("status").textContent).toContain('"settings":true');
  expect(screen.getByRole("status").textContent).toContain('"origin":"quickOpen"');

  fireEvent.click(screen.getByText("Back"));

  await waitFor(() => expect(window.location.pathname).toBe("/"));
  expect(screen.getByRole("status").textContent).toContain('"quickOpen":true');
  expect(screen.getByRole("status").textContent).toContain('"settings":false');
  expect(screen.getByRole("status").textContent).toContain('"resume":true');
});

it("starts a fresh switcher after dismissing Settings, without a stale Back destination", async () => {
  start();
  fireEvent.click(screen.getByText("Search settings"));
  fireEvent.click(screen.getByText("Close settings"));
  await waitFor(() => expect(window.location.pathname).toBe("/"));
  fireEvent.click(screen.getByText("Search"));

  expect(screen.getByRole("status").textContent).toContain('"resume":false');

  fireEvent.click(screen.getByText("Direct settings"));

  expect(screen.getByRole("status").textContent).toContain('"quickOpen":false');
  expect(screen.getByRole("status").textContent).toContain('"origin":null');
});
