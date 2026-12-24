import AppKit

@MainActor private final class FakeKeychain: PluginSettingsSecrets {
    var items: [String: Data] = [:]
    var locked = false

    func read(_ id: String) throws -> Data? {
        if locked { throw PluginSettingsError("Keychain locked") }
        return items[id]
    }

    func put(_ id: String, data: Data) throws {
        if locked { throw PluginSettingsError("Keychain locked") }
        items[id] = data
    }

    func remove(_ id: String) throws {
        if locked { throw PluginSettingsError("Keychain locked") }
        items.removeValue(forKey: id)
    }
}

@main @MainActor struct PluginSettingsCheck {
    static func main() throws {
        let suite = "PiChatPluginSettingsTest." + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let keychain = FakeKeychain()
        let store = PluginSettingsStore(defaults: defaults, namespace: suite, keychain: keychain)
        let settings = PluginSettingsSchema(id: "example", name: "Example", settings: [
            .init(id: "server", label: "Server URL", type: .url),
            .init(id: "key", label: "API key", type: .secret),
            .init(id: "enabled", label: "Enabled", type: .boolean),
        ])
        checkForm(settings)

        let existing: PluginSettingsSchema.Values = [
            "server": .text("https://example.test/"), "key": .text("test-secret"), "enabled": .boolean(true),
        ]

        try store.save(settings, input: existing)
        let reopened = PluginSettingsStore(defaults: defaults, namespace: suite, keychain: keychain)
        precondition(reopened.publicValues("example") == ["server": .text("https://example.test"), "enabled": .boolean(true)])
        precondition(!String(describing: defaults.persistentDomain(forName: suite)).contains("test-secret"))
        let publicBytes = defaults.data(forKey: "desktop-plugin-settings:\(suite):example")!
        precondition(!String(decoding: publicBytes, as: UTF8.self).contains("test-secret"))
        precondition(reopened.status(settings, applied: nil) == "pending")

        let launch = reopened.payload([settings])
        precondition(launch.values["example"]?["key"] == .text("test-secret"))
        let receipt = DesktopPluginSettingsReceipt(pluginSettingsRevisions: launch.revisions)
        precondition(reopened.status(settings, applied: receipt) == "saved")

        try reopened.save(settings, input: ["server": .text("https://example.test"), "enabled": .boolean(false)])
        precondition(reopened.payload([settings]).values["example"]?["key"] == .text("test-secret"))
        do {
            try reopened.save(settings, input: ["server": .text("https://other.example.test")])
            preconditionFailure("Changing the server URL must require entering the API key again.")
        } catch is PluginSettingsError {}
        precondition(reopened.publicValues("example")?["server"] == .text("https://example.test"))

        keychain.locked = true
        let unavailable = reopened.payload([settings])
        precondition(unavailable.values.isEmpty)
        let unavailableReceipt = DesktopPluginSettingsReceipt(pluginSettingsUnavailable: unavailable.unavailable)
        precondition(reopened.status(settings, applied: unavailableReceipt) == "unavailable")
        keychain.locked = false
        try reopened.save(settings, input: ["server": .text("https://other.example.test"), "key": .text("replacement")])
        precondition(reopened.status(settings, applied: unavailableReceipt) == "pending")
        precondition(reopened.payload([settings]).values["example"]?["key"] == .text("replacement"))

        try reopened.remove(settings)
        let removed = reopened.payload([settings])
        precondition(keychain.items.isEmpty && removed.values.isEmpty)
        precondition(reopened.status(settings, applied: receipt) == "pending")
        precondition(reopened.status(settings, applied: .init(pluginSettingsRevisions: removed.revisions)) == "unconfigured")
    }

    private static func checkForm(_ schema: PluginSettingsSchema) {
        let (alert, edits, feedback) = PluginSettingsSheet.form(schema, saved: ["server": .text("https://example.test")])
        PluginSettingsSheet.layout(alert)
        let accessory = alert.accessoryView!
        accessory.layoutSubtreeIfNeeded()

        precondition(edits.map(\.0) == ["server", "key", "enabled"])
        for (_, control) in edits {
            precondition(!control.frame.isEmpty && accessory.bounds.contains(control.frame), "Settings fields must fit inside the alert accessory.")
        }
        precondition((edits[0].1 as? NSTextField)?.stringValue == "https://example.test")
        precondition((edits[1].1 as? NSSecureTextField)?.stringValue == "")

        let originalHeight = accessory.bounds.height
        feedback.stringValue = "Enter an HTTP(S) URL without credentials, a query, or a fragment."
        feedback.isHidden = false
        PluginSettingsSheet.layout(alert)
        accessory.layoutSubtreeIfNeeded()

        precondition(accessory.bounds.height > originalHeight)
        let feedbackRect = feedback.alignmentRect(forFrame: feedback.frame)
        precondition(!feedbackRect.isEmpty && accessory.bounds.contains(feedbackRect))
    }
}
