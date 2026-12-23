import AppKit

@main @MainActor final class DesktopApp: NSObject, NSApplicationDelegate {
    private let runtime: Runtime
    private let workspace: WorkspaceWindow
    private var runningOperation = false
    private var rebuildItem: NSMenuItem!
    private var retryItem: NSMenuItem!

    init(config: DesktopConfig) {
        runtime = Runtime(config: config)
        workspace = WorkspaceWindow(origin: config.origin)
    }

    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        guard let config = DesktopConfig() else {
            let alert = NSAlert()
            alert.messageText = "Pi Chat installation is incomplete"
            alert.informativeText = "Run the desktop installer again."
            alert.runModal()
            return
        }
        let delegate = DesktopApp(config: config)
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let bar = NSMenu()
        let root = NSMenuItem()
        let menu = NSMenu(title: "Pi Chat")
        menu.autoenablesItems = false
        let about = menu.addItem(withTitle: "About Pi Chat", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        about.target = NSApp
        menu.addItem(.separator())
        retryItem = menu.addItem(withTitle: "Retry Connection", action: #selector(launch), keyEquivalent: "")
        retryItem.target = self
        rebuildItem = menu.addItem(withTitle: "Rebuild & Restart", action: #selector(rebuild), keyEquivalent: "")
        rebuildItem.target = self
        menu.addItem(.separator())
        let quit = menu.addItem(withTitle: "Quit Pi Chat", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        quit.target = NSApp
        bar.addItem(root)
        bar.setSubmenu(menu, for: root)
        for submenu in [makeFileMenu(), makeEditMenu()] {
            let item = NSMenuItem()
            bar.addItem(item)
            bar.setSubmenu(submenu, for: item)
        }
        NSApp.mainMenu = bar
        workspace.show()
        launch()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        workspace.show()
        return true
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if runningOperation { return .terminateCancel }
        guard runtime.ownsServer else { return .terminateNow }
        setBusy(true)
        Task {
            let session = await workspace.session()
            if session.busy {
                workspace.show()
                guard await workspace.ask("Quit Pi Chat?", "Quitting stops active runs. Saved conversations are kept.",
                                          accept: "Quit", cancel: "Cancel") else {
                    setBusy(false)
                    sender.reply(toApplicationShouldTerminate: false)
                    return
                }
            }
            do {
                try await runtime.stop()
                sender.reply(toApplicationShouldTerminate: true)
            } catch {
                workspace.show()
                workspace.status(error.localizedDescription)
                setBusy(false)
                sender.reply(toApplicationShouldTerminate: false)
            }
        }
        return .terminateLater
    }

    private func setBusy(_ busy: Bool) {
        runningOperation = busy
        retryItem.isEnabled = !busy
        rebuildItem.isEnabled = !busy && runtime.ownsServer
    }

    @objc private func launch() {
        guard !runningOperation else { return }
        workspace.show()
        setBusy(true)
        Task {
            defer { setBusy(false) }
            repeat {
                workspace.status("Starting Pi Chat…")
                do {
                    if try await !runtime.reuse() { try await runtime.start(runtime.config.savedVersion()) }
                    workspace.open()
                    workspace.status(nil)
                    return
                } catch {
                    workspace.status(error.localizedDescription)
                    if await !workspace.startupFailure(error, log: runtime.config.serverLog) { return }
                }
            } while true
        }
    }

    @objc private func rebuild() {
        guard !runningOperation, runtime.ownsServer else { return }
        workspace.show()
        setBusy(true)
        workspace.status("Building Pi Chat…")
        Task {
            let candidate = UUID()
            var keepCandidate = false
            defer {
                if !keepCandidate { runtime.discard(candidate) }
                setBusy(false)
            }
            do { try await runtime.build(candidate) }
            catch { showBuildError(error); return }

            let session = await workspace.session()
            if session.busy {
                guard await workspace.ask("Restart Pi Chat?",
                    "Restarting stops active runs, but keeps saved conversations.", accept: "Restart", cancel: "Not Now") else {
                    workspace.status(nil)
                    return
                }
            }
            do {
                let previous = try runtime.config.savedVersion()
                try await workspace.saveForReload((await workspace.session()).path)
                workspace.status("Restarting Pi Chat…")
                try await runtime.stop()
                do {
                    try await runtime.start(candidate)
                    try Data(candidate.uuidString.utf8).write(to: runtime.config.currentFile, options: .atomic)
                    keepCandidate = true
                    workspace.open()
                    workspace.status("Pi Chat updated")
                    runtime.discard(previous)
                } catch {
                    keepCandidate = runtime.ownsServer
                    do {
                        try await runtime.stop()
                        keepCandidate = false
                        try await runtime.start(previous)
                        workspace.open()
                        workspace.status("New build couldn’t start. Restored the previous build.", log: openStartupLog)
                    } catch {
                        workspace.status("Could not restore the previous build. Choose Retry Connection.", log: openStartupLog)
                    }
                }
            } catch { showBuildError(error) }
        }
    }

    private func showBuildError(_ error: Error) {
        workspace.status(error.localizedDescription) { NSWorkspace.shared.open(self.runtime.config.buildLog) }
    }

    private func openStartupLog() { NSWorkspace.shared.open(runtime.config.serverLog) }
}
