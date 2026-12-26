import AppKit
import WebKit

private final class ObservedWindow: WorkspaceNativeWindow {
    var onFallback: (() -> Void)?

    override func keyDown(with event: NSEvent) {
        super.keyDown(with: event)
        onFallback?()
    }

    override func noResponder(for eventSelector: Selector) {
        if eventSelector == #selector(keyDown(with:)) {
            fail("Escape reached AppKit's unhandled-key fallback")
        }
        super.noResponder(for: eventSelector)
    }
}

@main @MainActor private final class WorkspaceNativeWindowCheck: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    private let window = ObservedWindow(contentRect: NSRect(x: 0, y: 0, width: 320, height: 200),
                                        styleMask: [.titled], backing: .buffered, defer: false)
    private let web = WKWebView()
    private var fallbackCount = 0
    private var webTargets: [String] = []

    static func main() {
        let app = NSApplication.shared
        let delegate = WorkspaceNativeWindowCheck()
        app.delegate = delegate
        app.setActivationPolicy(.accessory)
        app.run()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        window.contentView = web
        window.orderFront(nil)
        guard window.makeFirstResponder(web) else { fail("Could not focus WebKit") }
        window.onFallback = { [weak self] in self?.didHandleFallback() }
        web.navigationDelegate = self
        web.configuration.userContentController.add(self, name: "receivedEscape")
        web.loadHTMLString("""
            <button id="popup">Close popup</button>
            <script>
              const popup = document.querySelector('#popup');
              popup.focus();
              addEventListener('keydown', event => {
                if (event.key !== 'Escape') return;
                const target = event.target === popup ? 'popup' : 'page';
                if (target === 'popup') popup.remove();
                webkit.messageHandlers.receivedEscape.postMessage(target);
              });
            </script>
            """, baseURL: nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { fail("Timed out waiting for WebKit and the native Escape fallback") }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        postEscape()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let target = message.body as? String else { fail("Missing WebKit Escape target") }
        webTargets.append(target)
        finishIfReady()
    }

    private func didHandleFallback() {
        fallbackCount += 1
        if fallbackCount == 1 { postEscape() }
        finishIfReady()
    }

    private func finishIfReady() {
        guard fallbackCount == 2, webTargets.count == 2 else { return }
        guard webTargets == ["popup", "page"] else { fail("Escape did not dismiss the web popup") }
        exit(0)
    }

    private func postEscape() {
        let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [],
                                     timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                                     context: nil, characters: "\u{1B}", charactersIgnoringModifiers: "\u{1B}",
                                     isARepeat: false, keyCode: 53)!
        NSApp.postEvent(event, atStart: false)
    }
}

private func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data("\(message)\n".utf8))
    exit(1)
}
