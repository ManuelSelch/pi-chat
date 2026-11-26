import { useEffect, useState } from "react";
import { Button, Group, Loader } from "@mantine/core";
import type { PluginMessageImagesProps } from "@manuelselch/pi-sdk/plugins";
import { attachmentsContract } from "../../contract.js";
import { useAttachments } from "../stores/AttachmentsProvider.js";

function MessageImage({ sessionId, messageId, index }: { sessionId: string; messageId: string; index: number }) {
  const { host } = useAttachments();
  const [source, setSource] = useState("");
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setSource(""); setError(false);
    void host.request(client => client.plugin(attachmentsContract).read({ sessionId, messageId, index })).then(result => {
      if (!active) return;
      if (result.ok) setSource(`data:${result.value.mimeType};base64,${result.value.data}`);
      else setError(true);
    }, () => { if (active) setError(true); });
    return () => { active = false; };
  }, [host.request, sessionId, messageId, index, attempt]);
  if (error) return <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setAttempt(value => value + 1)}>Retry image</Button>;
  if (!source) return <Loader size="xs" aria-label="Loading attached image" />;
  return <img src={source} alt={`Attached image ${index + 1}`} loading="lazy" style={{ maxWidth: "min(240px, 100%)", maxHeight: 180, objectFit: "contain", borderRadius: 8 }} />;
}

export function MessageImages({ sessionId, messageId, images }: PluginMessageImagesProps) {
  return <Group gap="xs" mb="xs" align="flex-start">{images.map(image => <MessageImage key={image.index} sessionId={sessionId} messageId={messageId} index={image.index} />)}</Group>;
}
