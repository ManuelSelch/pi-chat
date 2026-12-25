import Foundation
import Security

@MainActor protocol PluginSettingsSecrets {
    func read(_ id: String) throws -> Data?
    func put(_ id: String, data: Data) throws
    func remove(_ id: String) throws
}

struct PluginSettingsKeychain: PluginSettingsSecrets {
    let service: String

    private func query(_ id: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: id]
    }

    func read(_ id: String) throws -> Data? {
        var request = query(id)
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &item)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = item as? Data else { throw failure() }
        return data
    }

    func put(_ id: String, data: Data) throws {
        let request = query(id)
        let attributes = [kSecValueData as String: data]
        let inserted = SecItemAdd(request.merging(attributes) { _, value in value } as CFDictionary, nil)
        if inserted == errSecSuccess { return }
        guard inserted == errSecDuplicateItem,
              SecItemUpdate(request as CFDictionary, attributes as CFDictionary) == errSecSuccess else { throw failure() }
    }

    func remove(_ id: String) throws {
        let status = SecItemDelete(query(id) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw failure() }
    }

    private func failure() -> PluginSettingsError {
        PluginSettingsError("Could not access macOS Keychain. Unlock the login keychain and try again.")
    }
}

@MainActor struct PluginSettingsStore {
    private struct Record: Codable {
        let revision: String
        let values: PluginSettingsSchema.Values?
    }

    private struct Secrets: Codable {
        let revision: String
        let values: PluginSettingsSchema.Values
    }

    let defaults: UserDefaults
    let namespace: String
    let keychain: any PluginSettingsSecrets

    private func preference(_ id: String) -> String { "desktop-plugin-settings:\(namespace):\(id)" }

    private func record(_ id: String) -> Record? {
        guard let data = defaults.data(forKey: preference(id)) else { return nil }
        return try? JSONDecoder().decode(Record.self, from: data)
    }

    func publicValues(_ id: String) -> PluginSettingsSchema.Values? { record(id)?.values }

    private func savedSecrets(_ id: String, revision: String) throws -> PluginSettingsSchema.Values {
        guard let data = try keychain.read(id),
              let stored = try? JSONDecoder().decode(Secrets.self, from: data),
              stored.revision == revision else { return [:] }
        return stored.values
    }

    func save(_ schema: PluginSettingsSchema, input: PluginSettingsSchema.Values) throws {
        let previous = record(schema.id)
        let settings = try schema.resolve(input, previous: previous?.values) {
            guard let revision = previous?.revision else { return [:] }
            return try savedSecrets(schema.id, revision: revision)
        }
        let revision = UUID().uuidString
        let publicData = try JSONEncoder().encode(Record(revision: revision, values: settings.publicValues))
        if !settings.secrets.isEmpty {
            try keychain.put(schema.id, data: JSONEncoder().encode(Secrets(revision: revision, values: settings.secrets)))
        } else {
            try keychain.remove(schema.id)
        }
        defaults.set(publicData, forKey: preference(schema.id))
    }

    func remove(_ schema: PluginSettingsSchema) throws {
        let removed = try JSONEncoder().encode(Record(revision: UUID().uuidString, values: nil))
        try keychain.remove(schema.id)
        defaults.set(removed, forKey: preference(schema.id))
    }

    func payload(_ schemas: [PluginSettingsSchema]) -> DesktopPluginSettingsPayload {
        var payload = DesktopPluginSettingsPayload()
        for schema in schemas {
            guard let record = record(schema.id) else { continue }
            if let values = record.values {
                do {
                    let settings = try schema.resolve(values, previous: values) {
                        try savedSecrets(schema.id, revision: record.revision)
                    }
                    payload.values[schema.id] = settings.publicValues.merging(settings.secrets) { _, secret in secret }
                } catch {
                    // A missing/locked keychain must not prevent the workspace from opening.
                    payload.unavailable[schema.id] = record.revision
                    continue
                }
            }
            payload.revisions[schema.id] = record.revision
        }
        return payload
    }

    func status(_ schema: PluginSettingsSchema, applied: DesktopPluginSettingsReceipt?) -> String {
        guard let saved = record(schema.id) else { return "unconfigured" }
        if applied?.pluginSettingsRevisions?[schema.id] == saved.revision {
            return saved.values == nil ? "unconfigured" : "saved"
        }
        if saved.values != nil, applied?.pluginSettingsUnavailable?[schema.id] == saved.revision { return "unavailable" }
        return "pending"
    }
}
