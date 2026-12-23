import AppKit

@main @MainActor struct EditMenuCheck {
    static func main() {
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
            guard let item = menu.items.first(where: { $0.keyEquivalent == shortcut.key && $0.keyEquivalentModifierMask == shortcut.modifiers }),
                  item.action == NSSelectorFromString(shortcut.action), item.target == nil else {
                FileHandle.standardError.write(Data("Missing responder-chain shortcut \(shortcut.action)\n".utf8))
                exit(1)
            }
        }
    }
}
