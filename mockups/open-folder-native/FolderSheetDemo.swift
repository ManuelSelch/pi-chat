import AppKit

@MainActor final class FolderSheetDemo: NSObject, NSApplicationDelegate {
    private var window: NSWindow!
    private let result = NSTextField(labelWithString: "No folder selected")

    func applicationDidFinishLaunching(_ notification: Notification) {
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 900, height: 640),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Pi Chat — Open folder mockup"
        window.minSize = NSSize(width: 520, height: 400)
        let title = NSTextField(labelWithString: "Pi Chat")
        title.font = .systemFont(ofSize: 20, weight: .semibold)
        let open = NSButton(title: "Open folder…", target: self, action: #selector(openFolder))
        let stack = NSStackView(views: [title, open, result])
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        let content = NSView()
        content.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: content.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: content.centerYAnchor),
        ])
        window.contentView = content
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        openFolder()
    }

    @objc private func openFolder() {
        guard window.attachedSheet == nil else { return }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.allowsMultipleSelection = false
        panel.canCreateDirectories = false
        panel.directoryURL = FileManager.default.homeDirectoryForCurrentUser
        panel.prompt = "Open"
        panel.beginSheetModal(for: window) { [weak self] response in
            guard response == .OK, let url = panel.url else { return }
            self?.result.stringValue = "Selected \(url.lastPathComponent)"
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    let demo = FolderSheetDemo()
    app.delegate = demo
    app.setActivationPolicy(.regular)
    withExtendedLifetime(demo) { app.run() }
}
