import Darwin
import Foundation

struct DesktopConfig {
    let checkout: URL
    let node: URL
    let npm: String
    let state: URL
    let builder: URL
    let controller: URL
    let origin: URL

    init?() {
        let bundle = Bundle.main
        guard let checkout = bundle.object(forInfoDictionaryKey: "Checkout") as? String,
              let node = bundle.object(forInfoDictionaryKey: "NodePath") as? String,
              let npm = bundle.object(forInfoDictionaryKey: "NpmPath") as? String,
              let state = bundle.object(forInfoDictionaryKey: "StatePath") as? String,
              let port = bundle.object(forInfoDictionaryKey: "Port") as? Int,
              let origin = URL(string: "http://127.0.0.1:\(port)/"),
              let builder = bundle.url(forResource: "build", withExtension: "mjs"),
              let controller = bundle.url(forResource: "control", withExtension: "mjs") else { return nil }
        self.checkout = URL(fileURLWithPath: checkout, isDirectory: true)
        self.node = URL(fileURLWithPath: node)
        self.npm = npm
        self.state = URL(fileURLWithPath: state, isDirectory: true)
        self.builder = builder
        self.controller = controller
        self.origin = origin
    }

    var currentFile: URL { state.appending(path: "current") }
    var buildLog: URL { state.appending(path: "build.log") }
    var webBuildLog: URL { state.appending(path: "web-build.log") }
    var lifecycle: URL { state.appending(path: "lifecycle", directoryHint: .isDirectory) }
    var serverLog: URL { lifecycle.appending(path: "server.log") }
    var stoppedFile: URL { lifecycle.appending(path: "stopped.json") }
    var controlLog: URL { state.appending(path: "control.log") }

    func savedVersion() throws -> UUID {
        let text = try String(contentsOf: currentFile, encoding: .utf8)
        guard let version = UUID(uuidString: text) else { throw DesktopFailure("The saved build identifier is invalid.") }
        return version
    }
}

struct DesktopFailure: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

enum ServerConnection: String { case stopped, managed, external }

@MainActor final class Runtime {
    private struct Health: Decodable { let ok: Bool }
    private struct Instance: Decodable, Equatable { let id: String?; let pid: Int32 }

    let config: DesktopConfig
    let pluginSettings: PluginSettingsStore
    var lifecycleBusy = false
    private let http: URLSession
    var explicitlyStopped: Bool { FileManager.default.fileExists(atPath: config.stoppedFile.path) }

    init(config: DesktopConfig) {
        self.config = config
        pluginSettings = PluginSettingsStore(defaults: .standard, namespace: config.state.path,
            keychain: PluginSettingsKeychain(service: "com.manuelselch.pi-chat.desktop.plugin-settings:" + config.state.path))
        let options = URLSessionConfiguration.ephemeral
        options.timeoutIntervalForRequest = 0.6
        options.timeoutIntervalForResource = 1
        options.connectionProxyDictionary = [:]
        http = URLSession(configuration: options, delegate: NoRedirect(), delegateQueue: nil)
    }

    func connection() async throws -> ServerConnection {
        try await connectionIdentity().kind
    }

    func managedServerID() async -> String? {
        try? await connectionIdentity().managedID
    }

    private func connectionIdentity() async throws -> (kind: ServerConnection, managedID: String?) {
        let result: (Data, URLResponse)
        do { result = try await http.data(from: config.origin.appending(path: "api/pi-chat/instance")) }
        catch let error as URLError where error.code == .cannotConnectToHost { return (.stopped, nil) }
        catch { throw DesktopFailure("Could not check the local listener: \(error.localizedDescription)") }

        guard (result.1 as? HTTPURLResponse)?.statusCode == 200,
              let instance = try? JSONDecoder().decode(Instance.self, from: result.0), instance.pid > 0,
              await ready() else { throw DesktopFailure("The local port is in use, but it does not serve a ready Pi Make workspace.") }
        let managed = (try? Data(contentsOf: config.lifecycle.appending(path: "running.json")))
            .flatMap { try? JSONDecoder().decode(Instance.self, from: $0) }
        guard let id = instance.id, instance == managed else { return (.external, nil) }
        return (.managed, id)
    }

    func start() async throws {
        try await control("start", version: config.savedVersion())
    }

    func replace(with version: UUID) async throws { try await control("replace", version: version) }

    func stop() async throws {
        try await control("stop", version: config.savedVersion())
    }

    private func control(_ action: String, version: UUID) async throws {
        let home = config.state.appending(path: version.uuidString).appending(path: "packages/pi-chat")
        var arguments = [config.controller.path, action, config.lifecycle.path, home.path,
                         config.checkout.path, String(config.origin.port!), config.npm]
        var input: Data?
        if action != "stop" {
            let settings = pluginSettings.payload(try settingsCatalog(version))
            if !settings.isEmpty {
                arguments.append("--desktop-plugin-settings")
                input = try JSONEncoder().encode(settings)
            }
        }
        let process = try launch(arguments, cwd: config.state, log: config.controlLog, input: input)
        while process.isRunning { try await Task.sleep(for: .milliseconds(150)) }
        guard process.terminationStatus == 0 else {
            throw DesktopFailure(readTail(config.controlLog) ?? "The server operation failed.")
        }
    }

    func settingsCatalog(_ version: UUID) throws -> [PluginSettingsSchema] {
        let path = config.state.appending(path: version.uuidString)
            .appending(path: "packages/pi-chat/src/generated/plugin-settings.json")
        do { return try JSONDecoder().decode([PluginSettingsSchema].self, from: Data(contentsOf: path)) }
        catch let error as CocoaError where error.code == .fileReadNoSuchFile { return [] }
        catch { throw DesktopFailure("Could not read the desktop plugin settings catalog. Rebuild Pi Make and retry.") }
    }

    func settingsStatus() async throws -> [String: String] {
        let schemas = try settingsCatalog(config.savedVersion())
        guard !schemas.isEmpty else { return [:] }
        let connection = try await connection()
        let receipt = managedID().flatMap { id in
            try? JSONDecoder().decode(DesktopPluginSettingsReceipt.self,
                from: Data(contentsOf: URL(fileURLWithPath: "/tmp/pi-chat-\(id)/receipt.json")))
        }
        return Dictionary(uniqueKeysWithValues: schemas.map { schema in
            (schema.id, connection == .managed ? pluginSettings.status(schema, applied: receipt) : "external")
        })
    }

    private func managedID() -> String? {
        guard let data = try? Data(contentsOf: config.lifecycle.appending(path: "running.json")),
              let id = (try? JSONDecoder().decode(Instance.self, from: data))?.id,
              UUID(uuidString: id) != nil else { return nil }
        return id
    }

    func reloadSettings(_ schema: PluginSettingsSchema, rebuild: Bool) async throws {
        let payload = pluginSettings.payload([schema])
        if payload.unavailable[schema.id] != nil {
            throw PluginSettingsError("Could not read the saved key. Unlock macOS Keychain or enter the key again, then retry.")
        }
        guard let id = managedID(), payload.revisions[schema.id] != nil else {
            throw PluginSettingsError("No saved plugin settings to apply.")
        }
        var request = payload
        request.rebuild = rebuild
        let process = try launch([config.controller.path, "reload-plugin", id], cwd: config.state, log: config.controlLog,
            input: JSONEncoder().encode(request))
        while process.isRunning { try await Task.sleep(for: .milliseconds(150)) }
        if process.terminationStatus != 0 {
            throw PluginSettingsError("Could not apply plugin settings. Check the plugin status and retry.")
        }
    }

    func diagnostics() async -> [String: String] {
        let status = try? await connection()
        guard status == .managed else { return ["status": status == .external ? "external" : "unavailable"] }
        let log = config.lifecycle.appending(path: "logs/pi-chat.log")
        return ["status": "managed", "log": readTail(log) ?? readTail(config.serverLog) ?? "No server logs yet."]
    }

    private func readTail(_ url: URL) -> String? {
        guard let input = try? FileHandle(forReadingFrom: url) else { return nil }
        defer { try? input.close() }
        do {
            let end = try input.seekToEnd()
            let length = min(end, 32_768)
            try input.seek(toOffset: end - length)
            let text = String(decoding: try input.read(upToCount: Int(length)) ?? Data(), as: UTF8.self)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            return text.isEmpty ? nil : text
        } catch { return nil }
    }

    func build(_ version: UUID) async throws {
        let success = try await buildSnapshot(version, from: config.savedVersion(), webOnly: false)
        guard success else { throw DesktopFailure("Build failed. The previous build is still running.") }
    }

    func rebuildFrontend() async throws {
        let version = try config.savedVersion()
        guard let id = managedID(), try await connection() == .managed, managedID() == id else {
            throw DesktopFailure("Reload UI requires the desktop-managed server.")
        }
        let candidate = UUID()
        defer { discard(candidate) }
        guard try await buildSnapshot(candidate, from: version, webOnly: true) else {
            throw DesktopFailure("Frontend build failed. Still using the previous UI.")
        }
        guard try await connection() == .managed, managedID() == id, try config.savedVersion() == version else {
            throw DesktopFailure("The server changed during the frontend build. Reload UI again.")
        }

        let web = "packages/pi-chat/dist/web"
        let staged = config.state.appending(path: candidate.uuidString).appending(path: web)
        let live = config.state.appending(path: version.uuidString).appending(path: web)
        do { try WebAssets.publish(staged, to: live) }
        catch { throw DesktopFailure("Could not publish the frontend. Still using the previous UI. \(error.localizedDescription)") }
    }

    private func buildSnapshot(_ version: UUID, from previous: UUID, webOnly: Bool) async throws -> Bool {
        let dest = config.state.appending(path: version.uuidString)
        let base = config.state.appending(path: previous.uuidString)
        var arguments = [config.builder.path, config.checkout.path, dest.path, config.npm, base.path]
        if webOnly { arguments.append("--web-only") }
        let process = try launch(arguments, cwd: config.checkout, log: webOnly ? config.webBuildLog : config.buildLog)
        while process.isRunning { try await Task.sleep(for: .milliseconds(150)) }
        return process.terminationStatus == 0
    }

    func discard(_ version: UUID) {
        try? FileManager.default.removeItem(at: config.state.appending(path: version.uuidString))
    }

    private func ready() async -> Bool {
        guard let health: Health = await json("health"), health.ok,
              let (_, response) = try? await http.data(from: config.origin),
              let status = response as? HTTPURLResponse else { return false }
        return status.statusCode == 200 && status.mimeType == "text/html"
    }

    private func json<Value: Decodable>(_ path: String) async -> Value? {
        guard let (data, response) = try? await http.data(from: config.origin.appending(path: path)),
              (response as? HTTPURLResponse)?.statusCode == 200 else { return nil }
        return try? JSONDecoder().decode(Value.self, from: data)
    }

    private func launch(_ arguments: [String], cwd: URL, log: URL, input: Data? = nil) throws -> Process {
        try Data().write(to: log, options: .atomic)
        let output = try FileHandle(forWritingTo: log)
        defer { try? output.close() }
        let process = Process()
        process.executableURL = config.node
        process.arguments = arguments
        process.currentDirectoryURL = cwd
        process.standardOutput = output
        process.standardError = output
        let pipe = input == nil ? nil : Pipe()
        process.standardInput = pipe.map { $0 as Any } ?? FileHandle.nullDevice
        var environment = ProcessInfo.processInfo.environment
        environment["PATH"] = config.node.deletingLastPathComponent().path + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        process.environment = environment
        try process.run()
        if let pipe, let input {
            let writer = pipe.fileHandleForWriting
            defer { try? writer.close() }
            guard fcntl(writer.fileDescriptor, F_SETNOSIGPIPE, 1) != -1 else {
                throw DesktopFailure("Could not open the private settings pipe.")
            }
            do { try writer.write(contentsOf: input) }
            catch { throw DesktopFailure("Could not send private desktop plugin settings.") }
        }
        return process
    }
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
