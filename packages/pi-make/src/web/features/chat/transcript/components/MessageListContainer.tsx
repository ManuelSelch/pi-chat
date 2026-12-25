import { selectTranscript } from "../../../../app/stores/chat-selectors.js";
import type { MessageImage } from "@manuelselch/pi-sdk";
import { PluginMessageImages } from "../../../../app/plugins/PluginProvider.js";
import { Container } from "@mantine/core";
import { useCallback } from "react";
import { useAppController } from "../../../../app/AppControllerContext.js";
import { useAutoScroll } from "../hooks/use-auto-scroll.js";
import { useStreamingTranscript } from "../hooks/use-streaming-transcript.js";
import { useTranscriptSelection } from "../hooks/use-transcript-selection.js";
import { MessageList } from "./MessageList.js";
import { useFileAction } from "../../markdown/stores/FileActions.js";
import { useTranscriptDensity } from "../../../settings/preferences/hooks/use-transcript-density.js";

interface MessageListContainerProps {
  footerHeight: number;
}

export function MessageListContainer({ footerHeight }: MessageListContainerProps) {
  const { state, connected } = useAppController(selectTranscript);
  const { transcriptRef, paused } = useTranscriptSelection(state.sessionId, connected);
  const { messages, draft } = useStreamingTranscript(state, paused);
  const { density } = useTranscriptDensity();
  const openFile = useFileAction();
  const onLocalLink = useCallback((path: string, ...target: [line?: number, endLine?: number]) => openFile(state.sessionId, path, ...target), [openFile, state.sessionId]);
  const renderImages = useCallback((messageId: string, images: readonly MessageImage[]) => <PluginMessageImages sessionId={state.sessionId} messageId={messageId} images={images} />, [state.sessionId]);
  const followKey = `${messages.length}:${messages.at(-1)?.id ?? ""}:${draft?.text.length ?? 0}:${draft?.thinking.length ?? 0}:${state.status}`;
  const bottomRef = useAutoScroll({ sessionId: state.sessionId, followKey, footerHeight, paused });

  return (
    <Container ref={transcriptRef} size="sm" py="xl">
      <MessageList
        key={state.sessionId}
        messages={messages}
        draft={draft}
        onLocalLink={onLocalLink}
        compact={density === "compact"}
        renderImages={renderImages}
      />
      <div ref={bottomRef} aria-hidden="true" />
    </Container>
  );
}
