import AppKit
import WebKit

@MainActor final class FolderPickerBridge: NSObject, WKScriptMessageHandlerWithReply {
    private let origin: URL
    private let managedServerID: @MainActor () async -> String?
    private let isBusy: @MainActor () -> Bool
    private let choose: @MainActor (String?) async -> String?
    private var picking = false

    init(origin: URL, managedServerID: @escaping @MainActor () async -> String?, isBusy: @escaping @MainActor () -> Bool,
         choose: @escaping @MainActor (String?) async -> String?) {
        self.origin = origin
        self.managedServerID = managedServerID
        self.isBusy = isBusy
        self.choose = choose
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        let sender = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, sender.protocol == origin.scheme,
              sender.host == origin.host, sender.port == origin.port else {
            return (nil, "The folder picker is available only in the local workspace.")
        }
        if message.body is NSNull { return (await pick(nil), nil) }
        guard let path = message.body as? String, path.hasPrefix("/"), !path.utf8.contains(0), path.utf8.count <= 4096 else {
            return (nil, "Invalid initial folder path.")
        }
        return (await pick(path), nil)
    }

    func pick(_ initialPath: String?) async -> [String: String] {
        let cancelled = ["status": "cancelled"]
        guard !picking, !isBusy() else { return cancelled }
        picking = true
        defer { picking = false }

        guard let server = await managedServerID() else { return ["status": "unavailable"] }
        guard !isBusy(), let path = await choose(initialPath) else { return cancelled }
        guard await managedServerID() == server, !isBusy() else { return cancelled }
        return ["status": "selected", "path": path]
    }

    static func chooseFolder(in window: NSWindow, initialPath: String?) async -> String? {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.allowsMultipleSelection = false
        panel.canCreateDirectories = false
        panel.prompt = "Open"
        let initialDirectory = initialPath.map { URL(fileURLWithPath: $0, isDirectory: true) }
        if let directory = initialDirectory, (try? directory.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true {
            panel.directoryURL = directory
        } else {
            panel.directoryURL = FileManager.default.homeDirectoryForCurrentUser
        }
        return await withCheckedContinuation { continuation in
            panel.beginSheetModal(for: window) { response in
                continuation.resume(returning: response == .OK ? panel.url?.path : nil)
            }
        }
    }
}
