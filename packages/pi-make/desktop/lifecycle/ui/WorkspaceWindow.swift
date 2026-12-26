import AppKit
import WebKit

@MainActor final class WorkspaceWindow: NSObject, WKNavigationDelegate, WKUIDelegate {
    let window: NSWindow
    private let origin: URL
    private let web: WKWebView
    private let stack = NSStackView()
    private let banner = NSStackView()
    private let stopped = NSView()
    private var startServer: (() -> Void)?
    private let message = NSTextField(labelWithString: "")
    private var alertLog: (() -> Void)?

    private var editingPlugin = false
    var hasSheet: Bool { editingPlugin || window.attachedSheet != nil }

    init(origin: URL, runtime: Runtime) {
        self.origin = origin
        let config = WKWebViewConfiguration()
        config.userContentController.addScriptMessageHandler(DiagnosticsBridge(origin: origin, read: { await runtime.diagnostics() }),
                                                             contentWorld: .page, name: "piChatDiagnostics")
        web = WKWebView(frame: .zero, configuration: config)
        window = WorkspaceNativeWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 760),
                                       styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        super.init()
        web.configuration.userContentController.addScriptMessageHandler(FolderPickerBridge(origin: origin,
            managedServerID: { await runtime.managedServerID() },
            isBusy: { [weak self] in self?.hasSheet != false || runtime.lifecycleBusy },
            choose: { [weak self] initialPath in
                guard let self else { return nil }
                return await FolderPickerBridge.chooseFolder(in: self.window, initialPath: initialPath)
            }), contentWorld: .page, name: "piChatFolderPicker")
        web.configuration.userContentController.addScriptMessageHandler(PluginSettingsBridge(origin: origin,
            status: { try await runtime.settingsStatus() },
            edit: { [weak self] id in
                guard let self, !self.hasSheet, !runtime.lifecycleBusy, try await runtime.connection() == .managed,
                      !self.hasSheet, !runtime.lifecycleBusy else {
                    throw PluginSettingsError("Settings are available only for an idle desktop-managed server.")
                }
                guard let schema = try runtime.settingsCatalog(runtime.config.savedVersion()).first(where: { $0.id == id }) else {
                    throw PluginSettingsError("This plugin does not declare desktop settings.")
                }
                self.editingPlugin = true
                defer { self.editingPlugin = false }
                await PluginSettingsSheet(window: self.window, store: runtime.pluginSettings).edit(schema)
                return try await runtime.settingsStatus()
            }, reload: { [weak self] id, rebuild in
                guard let self, !self.hasSheet, !runtime.lifecycleBusy, try await runtime.connection() == .managed,
                      !self.hasSheet, !runtime.lifecycleBusy else {
                    throw PluginSettingsError("Settings can be applied only to an idle desktop-managed server.")
                }
                guard let schema = try runtime.settingsCatalog(runtime.config.savedVersion()).first(where: { $0.id == id }) else {
                    throw PluginSettingsError("This plugin does not declare desktop settings.")
                }
                self.editingPlugin = true
                defer { self.editingPlugin = false }
                try await runtime.reloadSettings(schema, rebuild: rebuild)
                return try await runtime.settingsStatus()
            }), contentWorld: .page, name: "piChatPluginSettings")
        window.title = "Pi Make"
        window.titleVisibility = .hidden
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 520, height: 400)
        window.center()
        window.setFrameAutosaveName("PiChatDesktop-\(origin.port ?? 0)")
        web.navigationDelegate = self
        web.uiDelegate = self
        stack.orientation = .vertical
        stack.alignment = .width
        stack.spacing = 0
        banner.orientation = .horizontal
        banner.edgeInsets = NSEdgeInsets(top: 7, left: 12, bottom: 7, right: 12)
        banner.addArrangedSubview(message)
        banner.isHidden = true
        stack.addArrangedSubview(web)
        let stopContent = NSStackView(views: [NSTextField(labelWithString: "Server stopped"),
            NSButton(title: "Start Server", target: self, action: #selector(startFromWindow))])
        stopContent.orientation = .vertical
        stopContent.spacing = 12
        stopContent.translatesAutoresizingMaskIntoConstraints = false
        stopped.addSubview(stopContent)
        NSLayoutConstraint.activate([stopContent.centerXAnchor.constraint(equalTo: stopped.centerXAnchor),
                                     stopContent.centerYAnchor.constraint(equalTo: stopped.centerYAnchor)])
        stopped.isHidden = true
        stack.addArrangedSubview(stopped)
        stack.addArrangedSubview(banner)
        window.contentView = stack
        installScripts()
    }

    func show() {
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    func open(resuming path: String? = nil) {
        installScripts(resuming: path)
        stopped.isHidden = true
        web.isHidden = false
        web.load(URLRequest(url: origin, cachePolicy: .reloadIgnoringLocalCacheData))
    }

    func showStopped(start: @escaping () -> Void) {
        startServer = start
        web.isHidden = true
        stopped.isHidden = false
        status(nil)
    }

    @objc private func startFromWindow() { startServer?() }

    func openSettings() {
        guard let url = web.url, isLocal(url) else { return }
        web.evaluateJavaScript("window.dispatchEvent(new Event('pi-chat:open-settings'));")
    }

    private func installScripts(resuming path: String? = nil) {
        let controller = web.configuration.userContentController
        controller.removeAllUserScripts()
        var source = "window.__piChatDesktop = true;"
        if let path, let data = try? JSONEncoder().encode(path), let literal = String(data: data, encoding: .utf8) {
            source += "try { sessionStorage.setItem('pi-chat:desktopResume', \(literal)); } catch {}"
        }
        controller.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) { installScripts() }

    func status(_ text: String?, log: (() -> Void)? = nil) {
        banner.isHidden = text == nil
        message.stringValue = text ?? ""
        for view in banner.arrangedSubviews.dropFirst() { view.removeFromSuperview() }
        alertLog = log
        if log != nil {
            let button = NSButton(title: "View Build Log", target: self, action: #selector(openLog))
            banner.addArrangedSubview(button)
        }
    }

    @objc private func openLog() { alertLog?() }

    func ask(_ title: String, _ detail: String, accept: String, cancel: String) async -> Bool {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = detail
        alert.addButton(withTitle: accept)
        alert.addButton(withTitle: cancel)
        return await present(alert) == .alertFirstButtonReturn
    }

    func startupFailure(_ error: Error, log: URL) async -> Bool {
        let alert = NSAlert(error: error)
        alert.messageText = "Pi Make couldn’t start"
        alert.informativeText = error.localizedDescription
        alert.buttons.first?.title = "Retry"
        alert.addButton(withTitle: "Open Log File")
        alert.addButton(withTitle: "Close")
        switch await present(alert) {
        case .alertFirstButtonReturn: return true
        case .alertSecondButtonReturn: NSWorkspace.shared.open(log); return await startupFailure(error, log: log)
        default: return false
        }
    }

    private func present(_ alert: NSAlert) async -> NSApplication.ModalResponse {
        await withCheckedContinuation { continuation in
            alert.beginSheetModal(for: window) { response in continuation.resume(returning: response) }
        }
    }

    func session() async -> (path: String?, busy: Bool) {
        guard let url = web.url, isLocal(url),
              let result = try? await web.evaluateJavaScript("window.__piChatDesktopSession ?? null") as? [String: Any]
        else { return (nil, true) }
        return (result["path"] as? String, result["busy"] as? Bool ?? true)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if isLocal(url) || action.targetFrame?.isMainFrame == false { return .allow }
        if action.navigationType == .linkActivated,
           ["https", "http"].contains(url.scheme ?? "") { NSWorkspace.shared.open(url) }
        return .cancel
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard action.targetFrame == nil, let url = action.request.url else { return nil }
        if isLocal(url) { webView.load(action.request) }
        return nil
    }

    private func isLocal(_ url: URL) -> Bool {
        url.scheme == origin.scheme && url.host == origin.host && url.port == origin.port && url.user == nil
    }
}

@MainActor private final class DiagnosticsBridge: NSObject, WKScriptMessageHandlerWithReply {
    let origin: URL
    let read: @MainActor () async -> [String: String]

    init(origin: URL, read: @escaping @MainActor () async -> [String: String]) {
        self.origin = origin
        self.read = read
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        let sender = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, sender.protocol == origin.scheme,
              sender.host == origin.host, sender.port == origin.port else {
            return (nil, "Server logs are available only in the local workspace.")
        }
        return (await read(), nil)
    }
}
