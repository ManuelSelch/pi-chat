// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { GlobalKeyboardController } from "../GlobalKeyboardController.js";

const context = vi.hoisted(()=>({
  abort:vi.fn(), restore:vi.fn(), close:vi.fn(), expanded:true, overlayOpen:false,
}));
vi.mock("../../AppControllerContext.js",()=>({useAppController:()=>({abort:context.abort,state:{prompts:[],status:"running"},promptPresentation:{minimized:false}})}));
vi.mock("../../overlays/OverlayController.js",()=>({useOverlays:()=>({anyOpen:context.overlayOpen,state:{projects:false},close:context.close})}));
vi.mock("../../plugins/SidePanelProvider.js",()=>({useSidePanel:()=>({expanded:context.expanded,restore:context.restore})}));

beforeEach(()=>{vi.clearAllMocks();context.expanded=true;context.overlayOpen=false;});
afterEach(cleanup);
it("restores expanded workspace instead of aborting a running agent",()=>{
  render(<GlobalKeyboardController/>);

  fireEvent.keyDown(document.body,{key:"Escape"});

  expect(context.restore).toHaveBeenCalledOnce();
  expect(context.abort).not.toHaveBeenCalled();
});
it("retains agent abort outside expanded mode",()=>{
  context.expanded=false;
  render(<GlobalKeyboardController/>);

  fireEvent.keyDown(document.body,{key:"Escape"});

  expect(context.abort).toHaveBeenCalledOnce();
  expect(context.restore).not.toHaveBeenCalled();
});
it("leaves Escape to an editor and ignores composition",()=>{
  render(<><GlobalKeyboardController/><textarea aria-label="Review comment"/></>);

  fireEvent.keyDown(screen.getByRole("textbox"),{key:"Escape"});
  fireEvent.keyDown(document.body,{key:"Escape",isComposing:true});

  expect(context.restore).not.toHaveBeenCalled();
  expect(context.abort).not.toHaveBeenCalled();
});
it("respects prevented Escape",()=>{
  render(<><GlobalKeyboardController/><button onKeyDown={event=>event.preventDefault()}>Owned Escape</button></>);

  fireEvent.keyDown(screen.getByRole("button"),{key:"Escape"});

  expect(context.restore).not.toHaveBeenCalled();
});
it.each(["dialog","menu","listbox"])("leaves Escape to a %s",role=>{
  render(<><GlobalKeyboardController/><div role={role}/></>);
  Object.defineProperty(screen.getByRole(role),"getClientRects",{value:()=>[{}]});

  fireEvent.keyDown(document.body,{key:"Escape"});

  expect(context.restore).not.toHaveBeenCalled();
  expect(context.abort).not.toHaveBeenCalled();
});
it("does not also restore when the same Escape dismisses a popup",()=>{
  let visible = true;
  render(<><GlobalKeyboardController/><div role="listbox"/><button onKeyDown={()=>{visible=false;}}>Picker</button></>);
  Object.defineProperty(screen.getByRole("listbox"),"getClientRects",{value:()=>visible ? [{}] : []});

  fireEvent.keyDown(screen.getByRole("button"),{key:"Escape"});

  expect(visible).toBe(false);
  expect(context.restore).not.toHaveBeenCalled();
  expect(context.abort).not.toHaveBeenCalled();
});
it("ignores retained hidden popup elements",()=>{
  render(<><GlobalKeyboardController/><div role="listbox" style={{display:"none"}}/></>);

  fireEvent.keyDown(document.body,{key:"Escape"});

  expect(context.restore).toHaveBeenCalledOnce();
});
it.each([true, false])("leaves plugin-owned keyboard input alone (expanded=%s)", expanded => {
  context.expanded = expanded;
  render(<><GlobalKeyboardController/><div data-keyboard-owner><textarea aria-label="Interactive tool"/></div></>);

  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });

  expect(context.abort).not.toHaveBeenCalled();
  expect(context.restore).not.toHaveBeenCalled();
});

it("respects shell overlay ownership even without a dialog element",()=>{
  context.overlayOpen=true;
  render(<GlobalKeyboardController/>);

  fireEvent.keyDown(document.body,{key:"Escape"});

  expect(context.restore).not.toHaveBeenCalled();
});
