import Darwin
import Foundation

enum WebAssets {
    static func publish(_ staged: URL, to live: URL) throws {
        let files = FileManager.default
        let liveChunks = live.appending(path: "assets")
        let stagedChunks = staged.appending(path: "assets")
        guard files.isReadableFile(atPath: staged.appending(path: "index.html").path),
              files.fileExists(atPath: stagedChunks.path) else {
            throw CocoaError(.fileReadNoSuchFile)
        }

        // Other open windows can still request lazy chunks from the previous page.
        // Vite names these by content; hard-link missing chunks without rewriting the live directory.
        for chunk in try files.contentsOfDirectory(atPath: liveChunks.path) {
            let target = stagedChunks.appendingPathComponent(chunk)
            if !files.fileExists(atPath: target.path) {
                try files.linkItem(at: liveChunks.appendingPathComponent(chunk), to: target)
            }
        }

        // The server resolves dist/web per request. Swap the directories on the same volume
        // so the old entry point stays in place until the complete new bundle is ready.
        guard renameatx_np(AT_FDCWD, staged.path, AT_FDCWD, live.path, UInt32(RENAME_SWAP)) == 0 else {
            throw NSError(domain: NSPOSIXErrorDomain, code: Int(errno))
        }
    }
}
