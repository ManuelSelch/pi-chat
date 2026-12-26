import AppKit

class WorkspaceNativeWindow: NSWindow {
    override func keyDown(with event: NSEvent) {
        // WebKit gets Escape first; only silence the plain key it leaves unhandled.
        if event.charactersIgnoringModifiers == "\u{1B}",
           event.modifierFlags.intersection([.command, .control, .option, .shift]).isEmpty {
            return
        }
        super.keyDown(with: event)
    }
}
