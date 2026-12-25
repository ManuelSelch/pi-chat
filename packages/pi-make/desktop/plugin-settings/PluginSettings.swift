import Foundation

struct PluginSettingsError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

enum PluginSettingValue: Codable, Equatable {
    case text(String), boolean(Bool)

    init(from decoder: Decoder) throws {
        let value = try decoder.singleValueContainer()
        if let flag = try? value.decode(Bool.self) { self = .boolean(flag) }
        else { self = .text(try value.decode(String.self)) }
    }

    func encode(to encoder: Encoder) throws {
        var value = encoder.singleValueContainer()
        switch self {
        case .text(let text): try value.encode(text)
        case .boolean(let flag): try value.encode(flag)
        }
    }

    var text: String { if case .text(let text) = self { return text }; return "" }
    var checked: Bool { self == .boolean(true) }
}

struct PluginSettingsSchema: Decodable {
    struct Field: Decodable {
        enum Kind: String, Decodable { case url, text, secret, boolean }
        let id: String
        let label: String
        let type: Kind
    }

    let id: String
    let name: String
    let settings: [Field]
    typealias Values = [String: PluginSettingValue]

    // Require a freshly entered secret when the remote destination changes.
    func resolve(_ input: Values, previous: Values?, secrets: () throws -> Values) throws -> (publicValues: Values, secrets: Values) {
        var publicValues: Values = [:]
        for field in settings where field.type != .secret {
            if field.type == .boolean {
                publicValues[field.id] = .boolean(input[field.id]?.checked ?? false)
                continue
            }
            let value = input[field.id, default: .text("")].text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !value.isEmpty, value.utf8.count <= 4096 else {
                throw PluginSettingsError("Enter a value for \(field.label) (up to 4 KB).")
            }
            if field.type == .url {
                guard let url = URLComponents(string: value),
                      ["http", "https"].contains(url.scheme?.lowercased() ?? ""),
                      let host = url.host, !host.isEmpty, url.user == nil, url.password == nil, url.query == nil, url.fragment == nil,
                      let normalized = url.url?.absoluteString else {
                    throw PluginSettingsError("Enter an HTTP(S) URL without credentials, a query, or a fragment.")
                }
                publicValues[field.id] = .text(normalized.replacingOccurrences(of: "/+$", with: "", options: .regularExpression))
            } else { publicValues[field.id] = .text(value) }
        }
        let changedURL = settings.contains { $0.type == .url && publicValues[$0.id] != previous?[$0.id] }
        var previousSecrets: Values?
        var privateValues: Values = [:]
        for field in settings where field.type == .secret {
            var value = input[field.id]?.text ?? ""
            if value.isEmpty, previous != nil, !changedURL {
                if previousSecrets == nil { previousSecrets = try secrets() }
                value = previousSecrets?[field.id]?.text ?? ""
            }
            guard !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  value.utf8.count <= 4096, value.rangeOfCharacter(from: .controlCharacters) == nil else {
                throw PluginSettingsError(changedURL && previous != nil
                    ? "Enter \(field.label) again when changing the server URL."
                    : "Enter a valid value for \(field.label) (up to 4 KB).")
            }
            privateValues[field.id] = .text(value)
        }
        return (publicValues, privateValues)
    }
}

struct DesktopPluginSettingsPayload: Encodable {
    var revisions: [String: String] = [:]
    var values: [String: PluginSettingsSchema.Values] = [:]
    var unavailable: [String: String] = [:]
    var rebuild: Bool?
    var isEmpty: Bool { revisions.isEmpty && unavailable.isEmpty }
}

struct DesktopPluginSettingsReceipt: Decodable {
    var pluginSettingsRevisions: [String: String]?
    var pluginSettingsUnavailable: [String: String]?
}
