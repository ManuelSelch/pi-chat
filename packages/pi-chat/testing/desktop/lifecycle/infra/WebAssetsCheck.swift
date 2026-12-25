import Foundation

@main struct WebAssetsCheck {
    static func main() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let live = root.appending(path: "live")
        let staged = root.appending(path: "staged")
        try build(live, page: "old", chunk: "old.js")
        try build(staged, page: "new", chunk: "new.js")

        try WebAssets.publish(staged, to: live)

        try checkContents(live.appending(path: "index.html"), "new")
        try checkContents(live.appending(path: "assets/new.js"), "new")
        try checkContents(live.appending(path: "assets/old.js"), "old")
        try checkContents(staged.appending(path: "index.html"), "old")

        // A missing entry point must not replace the live build.
        try FileManager.default.removeItem(at: staged.appending(path: "index.html"))
        var rejected = false
        do { try WebAssets.publish(staged, to: live) } catch { rejected = true }
        precondition(rejected)
        try checkContents(live.appending(path: "index.html"), "new")
    }

    private static func build(_ directory: URL, page: String, chunk: String) throws {
        let assets = directory.appending(path: "assets")
        try FileManager.default.createDirectory(at: assets, withIntermediateDirectories: true)
        try Data(page.utf8).write(to: directory.appending(path: "index.html"))
        try Data(page.utf8).write(to: assets.appending(path: chunk))
    }

    private static func checkContents(_ url: URL, _ expected: String) throws {
        let contents = try String(contentsOf: url, encoding: .utf8)
        precondition(contents == expected, "Unexpected contents for \(url.path)")
    }
}
