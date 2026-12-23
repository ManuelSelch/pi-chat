import AppKit

@main @MainActor struct WorkspaceMenusCheck {
    static func main() {
        checkShortcut(in: makeFileMenu(), key: "w", modifiers: .command, action: "performClose:")

        let menu = makeEditMenu()
        let shortcuts: [(key: String, modifiers: NSEvent.ModifierFlags, action: String)] = [
            ("z", .command, "undo:"),
            ("z", [.command, .shift], "redo:"),
            ("x", .command, "cut:"),
            ("c", .command, "copy:"),
            ("v", .command, "paste:"),
            ("a", .command, "selectAll:"),
        ]

        for shortcut in shortcuts {
            checkShortcut(in: menu, key: shortcut.key, modifiers: shortcut.modifiers, action: shortcut.action)
        }
    }

    private static func checkShortcut(in menu: NSMenu, key: String, modifiers: NSEvent.ModifierFlags, action: String) {
        guard let item = menu.items.first(where: { $0.keyEquivalent == key && $0.keyEquivalentModifierMask == modifiers }),
              item.action == NSSelectorFromString(action), item.target == nil else {
            FileHandle.standardError.write(Data("Missing responder-chain shortcut \(action) in \(menu.title)\n".utf8))
            exit(1)
        }
    }
}
