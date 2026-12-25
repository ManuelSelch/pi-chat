import AppKit

@main @MainActor struct WorkspaceMenusCheck {
    static func main() {
        let app = NSApplication.shared
        let appMenu = makeApplicationMenu(settingsItem: NSMenuItem())
        guard appMenu.title == "Pi Make",
              ["About Pi Make", "Hide Pi Make", "Quit Pi Make"].allSatisfy({ appMenu.item(withTitle: $0) != nil }) else {
            FileHandle.standardError.write(Data("Missing Pi Make application menu branding\n".utf8))
            exit(1)
        }
        checkShortcut(in: appMenu, key: "h", modifiers: .command, action: "hide:", target: app)
        checkShortcut(in: appMenu, key: "h", modifiers: [.command, .option], action: "hideOtherApplications:", target: app)
        checkShortcut(in: appMenu, key: "q", modifiers: .command, action: "terminate:", target: app)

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

    private static func checkShortcut(in menu: NSMenu, key: String, modifiers: NSEvent.ModifierFlags, action: String, target: AnyObject? = nil) {
        guard let item = menu.items.first(where: { $0.keyEquivalent == key && $0.keyEquivalentModifierMask == modifiers }),
              item.action == NSSelectorFromString(action), item.target === target, target == nil || item.isEnabled else {
            FileHandle.standardError.write(Data("Missing shortcut \(action) in \(menu.title)\n".utf8))
            exit(1)
        }
    }
}
