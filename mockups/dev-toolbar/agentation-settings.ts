// Agentation reads this internal key when the toolbar first renders.
const settingsKey = 'feedback-toolbar-settings';

export function seedAgentationSettings() {
  try {
    const storage = window.localStorage;
    const settings = JSON.parse(storage.getItem(settingsKey) ?? '{}') ?? {};
    if (typeof settings !== 'object' || Array.isArray(settings)) return;
    if (settings.autoClearAfterCopy != null) return;

    storage.setItem(settingsKey, JSON.stringify({ ...settings, autoClearAfterCopy: true }));
  } catch {
    // Unavailable storage or unreadable settings should not block the preview.
  }
}
