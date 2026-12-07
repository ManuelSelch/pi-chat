import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ActionIcon, Group, Modal, Text } from "@mantine/core";
import { IconArrowLeft, IconX } from "@tabler/icons-react";
import { useComposerFocusReturn } from "../hooks/composer-focus.js";
import classes from "./WorkspaceModal.module.css";

interface WorkspaceModalProps {
  opened: boolean;
  onClose: () => void;
  title: string;
  header?: boolean;
  instantExit?: boolean;
  icon?: ReactNode;
  onBack?: () => void;
  returnFocusTarget?: () => HTMLElement | null;
  children: ReactNode;
}

/** Shared, non-stacking presentation for workspace search and preferences. */
export function WorkspaceModal({ opened, onClose, title, header = false, instantExit = false, icon, onBack, returnFocusTarget, children }: WorkspaceModalProps) {
  const focusReturn = useComposerFocusReturn(opened, returnFocusTarget);
  const contentRef = useRef<HTMLDivElement>(null);
  const previousTitle = useRef(title);
  useLayoutEffect(() => {
    const changed = previousTitle.current !== title;
    previousTitle.current = title;
    if (!opened || !changed) return;
    // Mantine only autofocuses on opening. Inline navigation keeps it open.
    const content = contentRef.current;
    content?.querySelector<HTMLElement>(header ? "[data-workspace-close]" : "input[data-autofocus]")?.focus({ preventScroll: true });
    if (content) content.scrollTop = 0;
  }, [opened, title, header]);

  return <Modal ref={contentRef} {...focusReturn} opened={opened} onClose={onClose} size="lg" padding={0}
    title={title} withCloseButton={false} transitionProps={{ duration: instantExit ? 0 : 200 }}
    overlayProps={{ backgroundOpacity: 0.3 }}
    classNames={{ content: classes.content, body: classes.body }}
    styles={{ header: { display: "none" } }}>
    {header && <Group className={classes.header} gap="xs" wrap="nowrap">
      {onBack ? <ActionIcon aria-label="Back to quick switcher" variant="subtle" color="gray" onClick={onBack}><IconArrowLeft size={17} /></ActionIcon> : icon}
      <Text size="sm" fw={500} flex={1}>{title}</Text>
      <ActionIcon data-autofocus data-workspace-close aria-label={`Close ${title.toLowerCase()}`} variant="subtle" color="gray" onClick={onClose}><IconX size={17} /></ActionIcon>
    </Group>}
    {children}
  </Modal>;
}
