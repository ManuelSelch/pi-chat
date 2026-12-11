import type { Page } from "@playwright/test";
import type { TestWorld } from "../pi-chat/test-world.js";

/**
 * Draft mechanics, not behavioral evidence. After approval, use the actual terminal
 * widget, real host PTYs, isolated fixture files/services and bounded assertions.
 * Session navigation, panel layout, settings and page reload remain in their
 * existing drivers. No fake terminal renderer or production test-only endpoints.
 */
export class BrowserTerminalDriver {
  constructor(_page: Page, _world: TestWorld) {}

  private missing(operation: string): never {
    throw new Error(`Scaffolded terminal driver: ${operation}; scenario approval required before implementing mechanics.`);
  }

  open(): Promise<void> { return this.missing("open terminal tab"); }
  start(): Promise<void> { return this.missing("start stopped terminal"); }
  run(_command: string): Promise<void> { return this.missing("type and execute shell command"); }
  pasteAndRun(_command: string): Promise<void> { return this.missing("paste through browser clipboard and execute"); }
  shouldCopyOutputLine(_text: string): Promise<void> { return this.missing("select rendered output, copy and read clipboard"); }
  shouldShowOutputLine(_text: string): Promise<void> { return this.missing("assert rendered output, not echoed input"); }
  shouldHaveCompactPrompt(): Promise<void> { return this.missing("assert bare $ prompt and no shell/path metadata"); }
  shouldRunInSessionProject(): Promise<void> { return this.missing("compare real pwd output with the active runtime project"); }
  startService(_name: string): Promise<void> { return this.missing("launch real background HTTP fixture via terminal and record PID/port"); }
  startForegroundService(_name: string): Promise<void> { return this.missing("launch real foreground HTTP fixture via terminal"); }
  shouldServe(_name: string): Promise<void> { return this.missing("request fixture URL and verify original service PID"); }
  shouldHaveReleasedService(_name: string): Promise<void> { return this.missing("assert fixture PID exited and its port is released"); }
  rememberShellIdentity(): Promise<void> { return this.missing("capture real shell PID and terminal generation"); }
  shouldKeepShellIdentity(): Promise<void> { return this.missing("assert same live shell PID and terminal generation"); }
  shouldHaveNewShellIdentity(): Promise<void> { return this.missing("assert old shell exited and one new generation is live"); }
  setSessionEnvironment(_value: string): Promise<void> { return this.missing("export fixture variable in the current shell"); }
  shouldKeepSessionEnvironment(_value: string): Promise<void> { return this.missing("read fixture variable through the shell"); }
  shouldHaveFreshSessionEnvironment(): Promise<void> { return this.missing("assert other session variable and output are absent"); }
  openNano(_path: string): Promise<void> { return this.missing("launch installed nano in the real PTY; missing nano is a prerequisite failure, not a skip"); }
  typeInEditor(_text: string): Promise<void> { return this.missing("type through terminal keyboard into nano"); }
  pressInEditor(_key: string): Promise<void> { return this.missing("send key to terminal-owned editor"); }
  shouldKeepEditorOpenAndPanelExpanded(): Promise<void> { return this.missing("assert editor content survives Escape without restoring panel"); }
  shouldFitPanel(): Promise<void> { return this.missing("compare terminal viewport geometry and real stty rows/columns after resize"); }
  saveAndExitNano(): Promise<void> { return this.missing("send nano save/confirm/exit keys"); }
  shouldHaveSavedFile(_path: string, _contents: string): Promise<void> { return this.missing("read fixture file from host filesystem"); }
  requestRestart(): Promise<void> { return this.missing("open restart confirmation without executing it"); }
  requestStop(): Promise<void> { return this.missing("open stop confirmation without executing it"); }
  shouldHaveCompactRestartConfirmation(): Promise<void> { return this.missing("assert only question and Cancel/Restart actions, with no X or paragraph"); }
  cancelConfirmation(): Promise<void> { return this.missing("cancel stop/restart dialog"); }
  dismissConfirmationOutside(): Promise<void> { return this.missing("dismiss restart dialog by outside click"); }
  confirmRestart(): Promise<void> { return this.missing("confirm restart and wait for reconciled generation"); }
  confirmStop(): Promise<void> { return this.missing("confirm stop and wait for process cleanup"); }
  shouldBeStopped(): Promise<void> { return this.missing("assert stopped state, disabled input and explicit Start action"); }
  interrupt(): Promise<void> { return this.missing("focus terminal and send actual Ctrl+C"); }
  shouldAcceptCommands(): Promise<void> { return this.missing("execute a probe after foreground interrupt"); }
}
