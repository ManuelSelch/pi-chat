import Foundation

struct DesktopConfig {
    let checkout: URL
    let node: URL
    let npm: String
    let state: URL
    let builder: URL
    let origin: URL

    init?() {
        let bundle = Bundle.main
        guard let checkout = bundle.object(forInfoDictionaryKey: "Checkout") as? String,
              let node = bundle.object(forInfoDictionaryKey: "NodePath") as? String,
              let npm = bundle.object(forInfoDictionaryKey: "NpmPath") as? String,
              let state = bundle.object(forInfoDictionaryKey: "StatePath") as? String,
              let port = bundle.object(forInfoDictionaryKey: "Port") as? Int,
              let origin = URL(string: "http://127.0.0.1:\(port)/"),
              let builder = bundle.url(forResource: "build", withExtension: "mjs") else { return nil }
        self.checkout = URL(fileURLWithPath: checkout, isDirectory: true)
        self.node = URL(fileURLWithPath: node)
        self.npm = npm
        self.state = URL(fileURLWithPath: state, isDirectory: true)
        self.builder = builder
        self.origin = origin
    }

    var currentFile: URL { state.appending(path: "current") }
    var buildLog: URL { state.appending(path: "build.log") }
    var serverLog: URL { state.appending(path: "server.log") }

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

@MainActor final class Runtime {
    private struct Health: Decodable { let ok: Bool }
    private struct Instance: Decodable { let id: String?; let pid: Int32 }

    let config: DesktopConfig
    private let http: URLSession
    private var child: Process?
    var ownsServer: Bool { child?.isRunning == true }

    init(config: DesktopConfig) {
        self.config = config
        let options = URLSessionConfiguration.ephemeral
        options.timeoutIntervalForRequest = 0.6
        options.timeoutIntervalForResource = 1
        options.connectionProxyDictionary = [:]
        http = URLSession(configuration: options, delegate: NoRedirect(), delegateQueue: nil)
    }

    func reuse() async throws -> Bool {
        let result: (Data, URLResponse)
        do { result = try await http.data(from: config.origin.appending(path: "api/pi-chat/instance")) }
        catch let error as URLError where error.code == .cannotConnectToHost { return false }
        catch { throw DesktopFailure("Could not check the local listener: \(error.localizedDescription)") }

        guard (result.1 as? HTTPURLResponse)?.statusCode == 200,
              let instance = try? JSONDecoder().decode(Instance.self, from: result.0), instance.pid > 0,
              await ready() else { throw DesktopFailure("The local port is in use, but it does not serve a ready Pi Chat workspace.") }
        return true
    }

    func start(_ version: UUID) async throws {
        guard !ownsServer else { throw DesktopFailure("The previous server is still running.") }
        let home = config.state.appending(path: version.uuidString).appending(path: "packages/pi-chat")
        let id = UUID().uuidString
        let process = try launch([home.appending(path: "dist/host/index.js").path], cwd: home, log: config.serverLog, overrides: [
            "PI_CHAT_HOST": "127.0.0.1", "PI_CHAT_PORT": String(config.origin.port!), "PI_CHAT_CWD": config.checkout.path,
            "PI_CHAT_INSTANCE_ID": id, "PI_CHAT_DEV": "0",
        ])
        child = process
        let clock = ContinuousClock()
        let deadline = clock.now + .seconds(25)
        while process.isRunning && clock.now < deadline {
            if let instance: Instance = await json("api/pi-chat/instance"), instance.pid == process.processIdentifier,
               instance.id == id, await ready() { return }
            try await Task.sleep(for: .milliseconds(150))
        }
        try await stop()
        throw DesktopFailure("The local server did not become ready. See the startup log.")
    }

    func stop() async throws {
        guard let child, child.isRunning else { self.child = nil; return }
        child.terminate()
        let clock = ContinuousClock()
        let deadline = clock.now + .seconds(8)
        while child.isRunning && clock.now < deadline { try await Task.sleep(for: .milliseconds(100)) }
        guard !child.isRunning else { throw DesktopFailure("The local server did not stop. No replacement was started.") }
        self.child = nil
    }

    func build(_ version: UUID) async throws {
        let dest = config.state.appending(path: version.uuidString)
        let previous = config.state.appending(path: try config.savedVersion().uuidString)
        let process = try launch([config.builder.path, config.checkout.path, dest.path, config.npm, previous.path], cwd: config.checkout, log: config.buildLog)
        while process.isRunning { try await Task.sleep(for: .milliseconds(150)) }
        guard process.terminationStatus == 0 else { throw DesktopFailure("Build failed. The previous build is still running.") }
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

    private func launch(_ arguments: [String], cwd: URL, log: URL, overrides: [String: String] = [:]) throws -> Process {
        try Data().write(to: log, options: .atomic)
        let output = try FileHandle(forWritingTo: log)
        defer { try? output.close() }
        let process = Process()
        process.executableURL = config.node
        process.arguments = arguments
        process.currentDirectoryURL = cwd
        process.standardOutput = output
        process.standardError = output
        process.standardInput = FileHandle.nullDevice
        var environment = ProcessInfo.processInfo.environment
        environment["PATH"] = config.node.deletingLastPathComponent().path + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        process.environment = environment.merging(overrides) { _, value in value }
        try process.run()
        return process
    }
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
