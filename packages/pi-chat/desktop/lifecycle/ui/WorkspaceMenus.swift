import AppKit

@MainActor func makeApplicationMenu(settingsItem: NSMenuItem) -> NSMenu {
    let menu = NSMenu(title: "Pi Chat")
    menu.autoenablesItems = false
    let about = menu.addItem(withTitle: "About Pi Chat", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
    about.target = NSApp
    menu.addItem(.separator())
    menu.addItem(settingsItem)
    menu.addItem(.separator())
    let hide = menu.addItem(withTitle: "Hide Pi Chat", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    hide.target = NSApp
    let hideOthers = menu.addItem(withTitle: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
    hideOthers.keyEquivalentModifierMask = [.command, .option]
    hideOthers.target = NSApp
    let showAll = menu.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
    showAll.target = NSApp
    menu.addItem(.separator())
    let quit = menu.addItem(withTitle: "Quit Pi Chat", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    quit.target = NSApp
    return menu
}

@MainActor func makeFileMenu() -> NSMenu {
    let menu = NSMenu(title: "File")
    menu.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    return menu
}

@MainActor func makeEditMenu() -> NSMenu {
    let menu = NSMenu(title: "Edit")
    menu.addItem(withTitle: "Undo", action: NSSelectorFromString("undo:"), keyEquivalent: "z")
    let redo = menu.addItem(withTitle: "Redo", action: NSSelectorFromString("redo:"), keyEquivalent: "z")
    redo.keyEquivalentModifierMask = [.command, .shift]
    menu.addItem(.separator())
    menu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
    menu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    menu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    menu.addItem(.separator())
    menu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    // Nil targets let AppKit send the commands to the currently focused responder.
    return menu
}
