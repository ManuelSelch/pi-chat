# Rebuild and reload plugin

- Revision 3, Plugins settings variant: user approved for implementation after removing the extra explanation and Cancel button.
- Keep the existing reload icon and **Reload** action. In its confirmation, add **Rebuild & reload** for enabled host plugins with a buildable source checkout.
- Run the selected plugin's build on the host before reloading. On build failure, keep the active plugin running. Browser-only plugins and installed plugins without buildable sources do not get the option.
- Keep the existing server-wide confirmation text without an extra rebuild explanation. Dismiss with the close X; no separate Cancel button. Chat sessions stay open. Bundled browser assets are not replaced.
- The mockup simulates build progress and success or failure; it runs no commands.
