import { expect, expectTypeOf, test, vi } from "vitest";
import { filePathSchema, fileOpenResultSchema } from "../../src/protocol/index.js";
import { definePlugin, defineRemoteContract, type Plugin, type RemoteContractClient, type PluginUI, type PluginUIContribution, type PluginUIHost } from "../../src/plugins/index.js";

const ui: PluginUI<string> = {
  Provider: ({ children }) => children,
  commands: [],
  Overlay: () => "folder-picker",
  useOverlayOpen: () => false,
};

const defineFiles = () => defineRemoteContract({
  id: "files.opening",
  version: 1,
  methods: { open: { input: filePathSchema, output: fileOpenResultSchema } },
});

test("infers remote method input and output from schemas", () => {
  const contract = defineFiles();

  expectTypeOf<RemoteContractClient<typeof contract>["open"]>().parameter(0).toEqualTypeOf<string>();
  expectTypeOf<RemoteContractClient<typeof contract>["open"]>().returns.resolves.toEqualTypeOf<ReturnType<typeof fileOpenResultSchema.parse>>();
  expect(contract.methods.open.input.parse("readme.md")).toBe("readme.md");
});

test.each(["", "has spaces", ".files", "files..open", "files/"])("rejects invalid contract identity %j", (id) => {
  expect(() => defineRemoteContract({ ...defineFiles(), id })).toThrow("Invalid contract id");
});

test.each([0, -1, 1.5, NaN, Infinity])("rejects invalid contract version %j", (version) => {
  expect(() => defineRemoteContract({ ...defineFiles(), version })).toThrow("positive safe integer");
});

test("rejects a contract without methods", () => {
  expect(() => defineRemoteContract({ id: "files", version: 1, methods: {} })).toThrow("at least one method");
});

test("rejects malformed method schemas", () => {
  const invalid = { input: {}, output: fileOpenResultSchema };

  // @ts-expect-error Runtime validation also protects JavaScript callers.
  expect(() => defineRemoteContract({ id: "files", version: 1, methods: { open: invalid } })).toThrow("parse");
});

test("copies and freezes declaration structure without freezing caller schemas", () => {
  const methods = { open: { input: filePathSchema, output: fileOpenResultSchema } };
  const contract = defineRemoteContract({ id: "files", version: 1, methods });

  expect(contract.methods).not.toBe(methods);
  expect(contract.methods.open).not.toBe(methods.open);
  expect(Object.isFrozen(contract)).toBe(true);
  expect(Object.isFrozen(contract.methods.open)).toBe(true);
  expect(Object.isFrozen(methods)).toBe(false);
});

test("defines a plugin without loading its entries", () => {
  const host = vi.fn(async () => ({ setup() {} }));
  const contract = defineFiles();
  const plugin = definePlugin({ id: "files", provides: [contract], host });

  expect(plugin.id).toBe("files");
  expect(plugin.provides[0]).toBe(contract);
  expect(host).not.toHaveBeenCalled();
  expect(Object.isFrozen(plugin)).toBe(true);
  expect(Object.isFrozen(plugin.provides)).toBe(true);
});

test("accepts synchronous entry loaders without invoking them during definition", async () => {
  const entry = { setup: vi.fn() };
  const host = vi.fn(() => entry);
  const web = vi.fn(() => ui);

  const plugin = definePlugin({ id: "folders", host, web });
  const declaration: Plugin<string> = plugin;

  expect(host).not.toHaveBeenCalled();
  expect(web).not.toHaveBeenCalled();
  expect(plugin.host()).toBe(entry);
  expect(plugin.web()).toBe(ui);
  expect(await declaration.host!()).toBe(entry);
  expect(await declaration.web!()).toBe(ui);
  expect(entry.setup).not.toHaveBeenCalled();
});

test("allows web-only plugins and contracts required from another plugin", () => {
  const plugin = definePlugin({ id: "viewer", requires: [defineFiles()], web: async () => ui });

  expect(plugin.requires[0]?.id).toBe("files.opening");
});

test("loads typed UI contributions without activating them during definition", async () => {
  const web = vi.fn(async () => ui);
  const plugin = definePlugin({ id: "folders", web });
  const declaration: Plugin<string> = plugin;

  expect(web).not.toHaveBeenCalled();

  const entry = await declaration.web!();

  expect(entry).toBe(ui);
  expectTypeOf(entry.Overlay!).returns.toEqualTypeOf<string>();
  expect(entry.Overlay!()).toBe("folder-picker");
  expect(entry.commands).toEqual([]);
});

test("accepts settings-only UI with host-defined placements and readonly session summaries", async () => {
  const contribution: PluginUIContribution<string> = { id: "settings.toggle", placement: "settings.feature-toggles", Component: () => "toggle" };
  const settings: PluginUI<string> = { Provider: ({ children }) => children, contributions: [contribution] };
  const plugin = definePlugin({ id: "settings", web: () => settings });

  const registered = (await plugin.web()).contributions?.[0];
  expect(registered?.placement === "settings.feature-toggles" && registered.Component()).toBe("toggle");
  expect(settings).not.toHaveProperty("commands");
  expect(settings).not.toHaveProperty("Overlay");
  // @ts-expect-error Placements are defined by the shell, not arbitrary plugin strings.
  const invalid: PluginUIContribution<string> = { ...contribution, placement: "feature-toggles" };
  void invalid;
  expectTypeOf<PluginUIHost["sessions"][number]["status"]>().toEqualTypeOf<"idle" | "running" | "blocked">();
});

test("side panels receive declarative toolbar controls without importing a UI library", () => {
  const panel: PluginUIContribution<string> = {
    id: "files.panel", placement: "side-panel", label: "Files", Icon: () => "icon",
    Component: ({ renderToolbar, RefreshAction }) => renderToolbar(RefreshAction({
      label: "Refresh files", state: "loading", onRefresh() {},
    })),
  };

  expect(panel.Component({
    renderToolbar: actions => `toolbar: ${actions}`,
    RefreshAction: props => `${props.label} (${props.state})`,
  })).toBe("toolbar: Refresh files (loading)");
});

test("accepts shell-defined session header placements", () => {
  const context: PluginUIContribution<string> = { id: "session.header", placement: "session.header-context", Component: () => "branch" };
  const action: PluginUIContribution<string> = { id: "session.action", placement: "session.header-actions", label: "New in worktree", Component: () => "+" };

  expect(context.Component()).toBe("branch");
  expect(action.Component()).toBe("+");
  // @ts-expect-error Header actions carry an accessible label.
  const unlabeled: PluginUIContribution<string> = { id: "session.action", placement: "session.header-actions", Component: () => "+" };
  void unlabeled;
});

test("UI contributions have no independent plugin identity", () => {
  expectTypeOf<PluginUI<string>>().not.toHaveProperty("id");

  expect(ui).not.toHaveProperty("id");
});

test("web entries require UI contributions rather than imperative setup", () => {
  // @ts-expect-error Web entries no longer accept an application-owned setup context.
  const plugin: Plugin = { id: "folders", web: async () => ({ setup() {} }) };

  expect(plugin.id).toBe("folders");
});

test("rejects plugins with no entries or invalid identities", () => {
  expect(() => definePlugin({ id: "files" })).toThrow("at least one entry");
  expect(() => definePlugin({ id: "bad id", host: async () => ({ setup() {} }) })).toThrow("Invalid plugin id");
});

test("rejects provided contracts outside the plugin namespace", () => {
  expect(() => definePlugin({ id: "viewer", provides: [defineFiles()], web: async () => ui })).toThrow("namespace");
});

test("rejects duplicate contract declarations", () => {
  const contract = defineFiles();

  expect(() => definePlugin({ id: "files", provides: [contract, contract], host: async () => ({ setup() {} }) })).toThrow("Duplicate");
});
