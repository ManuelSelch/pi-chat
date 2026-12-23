import WebKit

@MainActor final class PluginSettingsBridge: NSObject, WKScriptMessageHandlerWithReply {
    private let origin: URL
    private let status: @MainActor () async throws -> [String: String]
    private let edit: @MainActor (String) async throws -> [String: String]

    init(origin: URL, status: @escaping @MainActor () async throws -> [String: String],
         edit: @escaping @MainActor (String) async throws -> [String: String]) {
        self.origin = origin
        self.status = status
        self.edit = edit
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        let sender = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, sender.protocol == origin.scheme,
              sender.host == origin.host, sender.port == origin.port else {
            return (nil, "Plugin settings are available only in the local workspace.")
        }
        do {
            if message.body is NSNull { return (try await status(), nil) }
            // Web content can request a sheet for a catalog entry, never send or read field values.
            if let id = message.body as? String, id.count <= 100 { return (try await edit(id), nil) }
            return (nil, "Invalid plugin settings request.")
        } catch { return (nil, "Could not open desktop plugin settings.") }
    }
}
