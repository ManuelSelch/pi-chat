import AppKit

@MainActor struct PluginSettingsSheet {
    let window: NSWindow
    let store: PluginSettingsStore

    static func form(_ schema: PluginSettingsSchema, saved: PluginSettingsSchema.Values?)
        -> (alert: NSAlert, edits: [(String, NSControl)], feedback: NSTextField) {
        let alert = NSAlert()
        alert.messageText = "\(schema.name) settings"
        alert.addButton(withTitle: "Save")
        alert.addButton(withTitle: "Cancel")
        if saved != nil { alert.addButton(withTitle: "Remove Configuration…") }
        var edits: [(String, NSControl)] = []
        let fields = NSStackView()
        fields.orientation = .vertical
        fields.alignment = .leading
        fields.spacing = 12
        fields.edgeInsets = NSEdgeInsets(top: 4, left: 0, bottom: 8, right: 0)
        let formWidth: CGFloat = 330
        for field in schema.settings {
            if field.type == .boolean {
                let checkbox = NSButton(checkboxWithTitle: field.label, target: nil, action: nil)
                checkbox.state = saved?[field.id]?.checked == true ? .on : .off
                fields.addArrangedSubview(checkbox)
                edits.append((field.id, checkbox))
                continue
            }
            let label = NSTextField(labelWithString: field.label)
            let input: NSTextField = field.type == .secret ? NSSecureTextField() : NSTextField()
            input.isEditable = true
            input.isSelectable = true
            input.isBezeled = true
            input.bezelStyle = .roundedBezel
            input.drawsBackground = true
            input.setAccessibilityLabel(field.label)
            if field.type == .secret, saved != nil { input.placeholderString = "Leave blank to keep saved value" }
            if field.type != .secret { input.stringValue = saved?[field.id]?.text ?? "" }
            fields.addArrangedSubview(label)
            fields.addArrangedSubview(input)
            fields.setCustomSpacing(4, after: label)
            input.widthAnchor.constraint(equalToConstant: formWidth).isActive = true
            edits.append((field.id, input))
        }
        if schema.settings.contains(where: { $0.type == .secret }) {
            let note = NSTextField(labelWithString: "Secrets are stored in macOS Keychain.")
            note.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
            note.textColor = .secondaryLabelColor
            fields.addArrangedSubview(note)
        }
        let feedback = NSTextField(wrappingLabelWithString: "")
        feedback.textColor = .systemRed
        feedback.preferredMaxLayoutWidth = formWidth
        feedback.isHidden = true
        fields.addArrangedSubview(feedback)
        feedback.widthAnchor.constraint(equalToConstant: formWidth).isActive = true
        alert.accessoryView = fields
        alert.window.initialFirstResponder = edits.first?.1
        return (alert, edits, feedback)
    }

    func edit(_ schema: PluginSettingsSchema) async {
        let saved = store.publicValues(schema.id)
        let (alert, edits, feedback) = Self.form(schema, saved: saved)
        while true {
            let response = await present(alert)
            do {
                switch response {
                case .alertFirstButtonReturn:
                    let input = Dictionary(uniqueKeysWithValues: edits.compactMap { id, control -> (String, PluginSettingValue)? in
                        if let text = control as? NSTextField { return (id, .text(text.stringValue)) }
                        if let checkbox = control as? NSButton { return (id, .boolean(checkbox.state == .on)) }
                        return nil
                    })
                    try store.save(schema, input: input)
                    return
                case .alertThirdButtonReturn where saved != nil:
                    let remove = NSAlert()
                    remove.messageText = "Remove \(schema.name) configuration?"
                    remove.informativeText = "This removes the saved settings and Keychain entry. The running server keeps its current settings until restart."
                    remove.addButton(withTitle: "Cancel")
                    remove.addButton(withTitle: "Remove Configuration")
                    if await present(remove) == .alertSecondButtonReturn {
                        try store.remove(schema)
                        return
                    }
                default: return
                }
            } catch let failure as PluginSettingsError {
                feedback.stringValue = failure.message
                feedback.isHidden = false
            } catch {
                feedback.stringValue = "Could not save plugin settings."
                feedback.isHidden = false
            }
        }
    }

    static func layout(_ alert: NSAlert) {
        if let fields = alert.accessoryView {
            // NSAlert reserves the accessory's frame, not its Auto Layout fitting size.
            fields.setFrameSize(fields.fittingSize)
        }
        alert.layout()
    }

    private func present(_ alert: NSAlert) async -> NSApplication.ModalResponse {
        Self.layout(alert)
        return await withCheckedContinuation { completed in
            alert.beginSheetModal(for: window) { response in completed.resume(returning: response) }
        }
    }
}
