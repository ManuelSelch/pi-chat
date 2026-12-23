import AppKit
import WebKit

@MainActor final class WorkspaceWindow: NSObject, WKNavigationDelegate, WKUIDelegate {
    let window: NSWindow
    private let origin: URL
    private let web: WKWebView
    private let stack = NSStackView()
    private let banner = NSStackView()
    private let message = NSTextField(labelWithString: "")
    private var alertLog: (() -> Void)?

    init(origin: URL) {
        self.origin = origin
        let config = WKWebViewConfiguration()
        config.userContentController.addUserScript(WKUserScript(
            source: "window.__piChatDesktop = true;", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: config)
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 760),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        super.init()
        window.title = "Pi Chat"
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
        stack.addArrangedSubview(banner)
        window.contentView = stack
    }

    func show() {
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    func open() {
        web.load(URLRequest(url: origin, cachePolicy: .reloadIgnoringLocalCacheData))
    }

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
        alert.messageText = "Pi Chat couldn’t start"
        alert.informativeText = error.localizedDescription
        alert.buttons.first?.title = "Retry"
        alert.addButton(withTitle: "Show Logs")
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

    func saveForReload(_ path: String?) async throws {
        guard let path else { return }
        guard let url = web.url, isLocal(url) else { throw DesktopFailure("The workspace is unavailable.") }
        _ = try await web.callAsyncJavaScript("sessionStorage.setItem('pi-chat:desktopResume', path);",
                                               arguments: ["path": path], in: nil, contentWorld: .page)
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
