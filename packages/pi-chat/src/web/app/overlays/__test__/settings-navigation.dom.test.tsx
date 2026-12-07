// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { OverlayController, useOverlays } from "../OverlayController.js";

afterEach(cleanup);

function Navigation() {
  const overlays = useOverlays();
  return <>
    <button onClick={() => overlays.open("quickOpen")}>Search</button>
    <button onClick={() => overlays.openSettings("quickOpen")}>Search settings</button>
    <button onClick={() => overlays.open("settings")}>Direct settings</button>
    <button onClick={overlays.backFromSettings}>Back</button>
    <button onClick={() => overlays.close("settings")}>Close settings</button>
    <output>{JSON.stringify({ ...overlays.state, origin: overlays.settingsOrigin, resume: overlays.resumeQuickOpen })}</output>
  </>;
}

function start() { render(<MantineProvider><OverlayController><Navigation /></OverlayController></MantineProvider>); }

it("replaces the switcher with Settings and resumes it on Back", () => {
  start();
  fireEvent.click(screen.getByText("Search"));
  fireEvent.click(screen.getByText("Search settings"));

  expect(screen.getByRole("status").textContent).toContain('"quickOpen":false');
  expect(screen.getByRole("status").textContent).toContain('"settings":true');
  expect(screen.getByRole("status").textContent).toContain('"origin":"quickOpen"');

  fireEvent.click(screen.getByText("Back"));

  expect(screen.getByRole("status").textContent).toContain('"quickOpen":true');
  expect(screen.getByRole("status").textContent).toContain('"settings":false');
  expect(screen.getByRole("status").textContent).toContain('"resume":true');
});

it("starts a fresh switcher after dismissing Settings, without a stale Back destination", () => {
  start();
  fireEvent.click(screen.getByText("Search settings"));
  fireEvent.click(screen.getByText("Close settings"));
  fireEvent.click(screen.getByText("Search"));

  expect(screen.getByRole("status").textContent).toContain('"resume":false');

  fireEvent.click(screen.getByText("Direct settings"));

  expect(screen.getByRole("status").textContent).toContain('"quickOpen":false');
  expect(screen.getByRole("status").textContent).toContain('"origin":null');
});
