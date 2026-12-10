import { ActionIcon, Box, Container, Group, Paper, Text, Textarea, Tooltip } from "@mantine/core";
import { PendingPrompt } from "../../../extensions/prompts/components/PendingPrompt.js";
import { THEME } from "../../../../config/theme.js";
import { Notice } from "../../../../components/Notice.js";
import { useRef, useState, type ReactNode, type RefObject, type FormEvent, type KeyboardEvent } from "react";
import type { ComposerFile } from "@manuelselch/pi-sdk/plugins";
import { IconArrowUp, IconPhoto } from "@tabler/icons-react";
import { CommandMenu } from "./CommandMenu.js";
import type { MenuItem } from "../utils/command-menu.js";
import { RuntimeFooter } from "../../../extensions/footer/components/RuntimeFooter.js";
import { WidgetPanel } from "../../../extensions/widgets/components/WidgetPanel.js";
import type { FooterItem, Widget } from "../../../../types/view-types.js";

export interface ComposerViewModel {
  attachmentActions?: ReactNode;
  attachmentPreviews?: ReactNode;
  submitting?: boolean;
  sendDisabled?: boolean;
  home: boolean;
  connecting: boolean;
  loading: boolean;
  promptPending?: boolean;
  pendingPrompt?: { title: string; reopen(): void; stop(): void; stopDisabled: boolean };
  error?: string;
  busy: boolean;
  steering: boolean;
  steeringMessages: readonly string[];
  input: string;
  activeCommand: number;
  matches: MenuItem[];
  footerItems: FooterItem[];
  widgetsAbove: readonly Widget[];
  widgetsBelow: readonly Widget[];
}

export interface ComposerViewActions {
  acceptFiles(files: readonly ComposerFile[]): boolean;
  dismissError(): void;
  changeInput(value: string, start?: number, end?: number): void;
  selectionChanged(): void;
  compositionChanged(composing: boolean): void;
  keyDown(event: KeyboardEvent<HTMLTextAreaElement>): void;
  submit(event?: FormEvent): void;
  setActiveCommand(index: number): void;
  runMenuItem(item: MenuItem): void;
}

interface ComposerViewProps {
  model: ComposerViewModel;
  actions: ComposerViewActions;
  footerRef: RefObject<HTMLElement | null>;
  composerRef: RefObject<HTMLTextAreaElement | null>;
}

export function ComposerView({ model, actions, footerRef, composerRef }: ComposerViewProps) {
  const { home, connecting, loading, error, busy, steering, steeringMessages, input, activeCommand, matches, footerItems, widgetsAbove, widgetsBelow } = model;
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const menuOpen = matches.length > 0;
  const bashInput = input.trimStart().startsWith("!");

  if (home) return null;

  return (
    <Box
      component="footer"
      ref={footerRef}
      pos="fixed"
      bottom={0}
      left="var(--pi-workspace-left, 0px)"
      right="var(--pi-workspace-right, 0px)"
      pb="md"
      style={{ background: `linear-gradient(transparent, ${THEME.surface.page} 30%)`, pointerEvents: "none" }}
    >
      <Container size="sm" style={{ pointerEvents: "auto" }}>
        {connecting ? (
          <Text size="sm" c="dimmed" mb="xs">Connecting to the Pi Chat server… the runtime takes a few seconds to start.</Text>
        ) : null}

        {error ? (
          <Notice
            tone="danger"
            mb="xs"
            role="alert"
            withCloseButton
            closeButtonLabel="Dismiss error"
            onClose={() => actions.dismissError()}
            styles={{ message: { whiteSpace: "pre-wrap", wordBreak: "break-word" } }}
          >
            {error}
          </Notice>
        ) : null}

        {steeringMessages.length > 0 ? (
          <Paper component="section" role="region" aria-label="Queued steering" aria-live="polite" withBorder radius="md" p="sm" mb="xs">
            <Text size="xs" c="dimmed">Queued steering</Text>
            {/* Leave room for fractional line heights when Chromium rounds the scroll extent. */}
            <Box
              component="ul" mt={6} mb={0} pl="md" pb={1}
              onWheel={event => event.stopPropagation()}
              onTouchStart={event => event.stopPropagation()}
              onTouchMove={event => event.stopPropagation()}
              style={{ overflowWrap: "anywhere", maxHeight: "min(160px, 25dvh)", overflowY: "auto", overscrollBehaviorY: "contain" }}
            >
              {steeringMessages.map((message, index) => (
                <Text component="li" key={index} size="sm" style={{ whiteSpace: "pre-wrap" }}>{message}</Text>
              ))}
            </Box>
          </Paper>
        ) : null}
        <WidgetPanel widgets={widgetsAbove} grid />
        {model.pendingPrompt ? <PendingPrompt title={model.pendingPrompt.title} onReopen={model.pendingPrompt.reopen} onStop={model.pendingPrompt.stop} stopDisabled={model.pendingPrompt.stopDisabled} /> : null}
        {menuOpen ? (
          <div data-command-menu>
            <CommandMenu
              commands={matches}
              activeIndex={activeCommand}
              onHover={actions.setActiveCommand}
              onSelect={actions.runMenuItem}
            />
          </div>
        ) : null}

        <Paper
          component="form"
          onSubmit={actions.submit}
          onDragEnter={event => { if (!event.dataTransfer.types.includes("Files")) return; event.preventDefault(); dragDepth.current++; setDragging(true); }}
          onDragOver={event => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
          onDragLeave={() => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
          onDrop={event => { if (!event.dataTransfer.files.length) return; event.preventDefault(); dragDepth.current = 0; setDragging(false); actions.acceptFiles(Array.from(event.dataTransfer.files)); }}
          withBorder
          radius="lg"
          p="xs"
          shadow="md"
          className={busy ? "composer-working" : undefined}
          style={{ position: "relative", ...(bashInput ? { borderColor: THEME.accent.primary } : {}) }}
          aria-busy={busy || undefined}
        >
          {dragging ? <Box style={{ position: "absolute", inset: 0, zIndex: 2, background: THEME.surface.panel, border: `2px dashed ${THEME.accent.primary}`, borderRadius: 16, display: "flex", gap: 10, alignItems: "center", justifyContent: "center", pointerEvents: "none" }}><IconPhoto size={22} />Drop images to attach</Box> : null}
          {model.attachmentPreviews}
          <Group gap="xs" align="flex-end" wrap="nowrap">
            <Textarea
              ref={composerRef}
              aria-label="Message Pi"
              data-pi-composer
              autosize
              minRows={2}
              maxRows={8}
              onChange={(event) => actions.changeInput(event.currentTarget.value, event.currentTarget.selectionStart, event.currentTarget.selectionEnd)}
              onPaste={event => {
                const files = Array.from(event.clipboardData.files);
                if (!files.length || !actions.acceptFiles(files)) return;
                event.preventDefault();
                const text = event.clipboardData.getData("text/plain");
                if (!text) return;
                const start = event.currentTarget.selectionStart, end = event.currentTarget.selectionEnd;
                actions.changeInput(input.slice(0, start) + text + input.slice(end), start + text.length);
              }}
              onSelect={actions.selectionChanged}
              onKeyUp={actions.selectionChanged}
              onClick={actions.selectionChanged}
              onCompositionStart={() => actions.compositionChanged(true)}
              onCompositionEnd={() => actions.compositionChanged(false)}
              onKeyDown={actions.keyDown}
              disabled={loading || model.promptPending || model.submitting}
              placeholder={loading ? "Loading session…" : model.promptPending ? "Pi is waiting for your answer…" : steering ? "Steer Pi…" : "Ask Pi anything…"}
              value={input}
              variant="unstyled"
              flex={1}
              styles={{ input: { padding: "8px 10px" } }}
            />
          </Group>
          <Group justify="space-between" px={5} pb={3}>
            <Group gap={8}>{model.attachmentActions}</Group>
            <Tooltip label="Send message"><ActionIcon type="submit" aria-label="Send message" radius="xl" variant="filled" disabled={model.sendDisabled} loading={model.submitting}><IconArrowUp size={17} /></ActionIcon></Tooltip>
          </Group>
        </Paper>
        {widgetsBelow.length > 0 ? <Box mt="xs"><WidgetPanel widgets={widgetsBelow} /></Box> : null}
        <Box mt={6} pl={12}>
        </Box>
        <RuntimeFooter items={footerItems} />
      </Container>
    </Box>
  );
}
