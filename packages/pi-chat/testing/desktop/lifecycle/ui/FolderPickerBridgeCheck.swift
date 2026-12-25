import Foundation

@MainActor private final class PickerFixture {
    var server: String? = "managed"
    var selection: String? = "/Users/demo/project"
    var busy = false
    var switchServer = false
    var picks = 0
    var initialPath: String?
    lazy var bridge = FolderPickerBridge(origin: URL(string: "http://127.0.0.1:8788")!,
        managedServerID: { self.server }, isBusy: { self.busy },
        choose: { initial in
            self.picks += 1
            self.initialPath = initial
            if self.switchServer { self.server = "replacement" }
            return self.selection
        })
}

@main @MainActor struct FolderPickerBridgeCheck {
    static func main() async {
        let managed = PickerFixture()
        let picked = await managed.bridge.pick("/Users/demo")
        precondition(picked == ["status": "selected", "path": "/Users/demo/project"] && managed.initialPath == "/Users/demo")

        let external = PickerFixture()
        external.server = nil
        let unavailable = await external.bridge.pick(nil)
        precondition(unavailable == ["status": "unavailable"] && external.picks == 0)

        let cancelled = PickerFixture()
        cancelled.selection = nil
        let dismissed = await cancelled.bridge.pick(nil)
        precondition(dismissed == ["status": "cancelled"] && cancelled.picks == 1)

        let replaced = PickerFixture()
        replaced.switchServer = true
        let discarded = await replaced.bridge.pick(nil)
        precondition(discarded == ["status": "cancelled"] && replaced.picks == 1)

        let busy = PickerFixture()
        busy.busy = true
        let suppressed = await busy.bridge.pick(nil)
        precondition(suppressed == ["status": "cancelled"] && busy.picks == 0)
    }
}
