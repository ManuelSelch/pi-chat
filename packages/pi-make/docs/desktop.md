# Pi Make for macOS

## Install or upgrade

- From a trusted checkout with Node/npm and Apple Command Line Tools, run `npm run desktop:install`. Open `/Applications/Pi Make.app` or add it to the Dock. Keep the checkout: the app uses it for rebuilds.
- To install without `sudo` if `/Applications` isn’t writable, run `PI_CHAT_APPLICATIONS_DIR="$HOME/Applications" npm run desktop:install`.
- **Upgrading:** Stop the managed server, quit the app, and rerun the installer from the same checkout path and port. It rebuilds if the saved build still uses the old package path. Check your sessions before removing any older app bundle; leave the session and state directories in place.

## Run and update

- Closing the window or quitting leaves the server and active runs going. Use **Pi → Stop Server** to stop the managed server.
- Escape still reaches popups and editors. The workspace window silently ignores plain Escape if it goes unhandled; macOS sound settings are unchanged.
- Use **Pi → Reload UI** for frontend changes without stopping active runs, or **Pi → Rebuild & Restart** for server changes. For native shell changes, quit and rerun the installer.
- If a rebuild fails, use **View Build Log**. For startup errors, choose **Open Log File**, or see **Settings → Server** while the app is open.
- For an isolated test install, run `bash packages/pi-make/desktop/install.sh 18788` and open the printed bundle.
- See [desktop plugin settings](desktop-plugin-settings.md) for plugin configuration and [plugin development](../../../docs/plugin-development.md#rebuild-a-bundled-plugin-while-chat-is-running) for rebuilding one plugin.
