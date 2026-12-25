import { useRef, useState } from "react";
import { Button, Group, Modal, TextInput } from "@mantine/core";
import { useBrowser } from "../stores/BrowserProvider.js";

export function OpenPreviewDialog() {
  const browser = useBrowser();
  return <SessionDialog key={browser.sessionId} browser={browser}/>;
}

function SessionDialog({ browser }: { browser: ReturnType<typeof useBrowser> }) {
  const { host, sessionId, dialogOpen, closeDialog, openUrl } = browser;
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string>();
  const submitted = useRef(false);
  const focus = host.useOverlayFocus(dialogOpen);
  function close(success = false) {
    submitted.current = success;
    closeDialog();
    setAddress("");
    setError(undefined);
  }
  return <Modal title="Open URL" opened={dialogOpen} onClose={() => close()} returnFocus={focus.returnFocus}
    onExitTransitionEnd={() => { if (!submitted.current) focus.onExitTransitionEnd(); }}>
    <form onSubmit={event => {
      event.preventDefault();
      try { if (sessionId && openUrl(sessionId, address, window.location.origin)) close(true); }
      catch (failure) { setError((failure as Error).message); }
    }}>
      <TextInput label="Preview URL" data-autofocus value={address} error={error} autoComplete="off" spellCheck={false}
        placeholder="http://localhost:5173" onChange={event => { setAddress(event.currentTarget.value); setError(undefined); }}/>
      <Group justify="flex-end" mt="sm" gap="xs">
        <Button size="compact-sm" variant="default" onClick={() => close()}>Cancel</Button>
        <Button size="compact-sm" type="submit">Open</Button>
      </Group>
    </form>
  </Modal>;
}
