import WebKit

@MainActor final class PluginSettingsBridge: NSObject, WKScriptMessageHandlerWithReply {
    private let origin: URL
    private let status: @MainActor () async throws -> [String: String]
    private let edit: @MainActor (String) async throws -> [String: String]
    private let reload: @MainActor (String, Bool) async throws -> [String: String]

    init(origin: URL, status: @escaping @MainActor () async throws -> [String: String],
         edit: @escaping @MainActor (String) async throws -> [String: String],
         reload: @escaping @MainActor (String, Bool) async throws -> [String: String]) {
        self.origin = origin
        self.status = status
        self.edit = edit
        self.reload = reload
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        let sender = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, sender.protocol == origin.scheme,
              sender.host == origin.host, sender.port == origin.port else {
            return (nil, "Plugin settings are available only in the local workspace.")
        }
        do {
            if message.body is NSNull { return (try await status(), nil) }
            // Web content can open or reload a catalog entry, never send or read field values.
            if let id = message.body as? String, id.count <= 100 { return (try await edit(id), nil) }
            if let command = message.body as? [String: Any], command.count == 2,
               let id = command["reload"] as? String, id.count <= 100,
               let rebuild = command["rebuild"] as? Bool {
                return (try await reload(id, rebuild), nil)
            }
            return (nil, "Invalid plugin settings request.")
        } catch let error as PluginSettingsError {
            return (nil, error.message)
        } catch { return (nil, "Desktop plugin settings operation failed.") }
    }
}
