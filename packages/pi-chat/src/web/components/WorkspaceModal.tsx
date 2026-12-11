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
  focusContent?: boolean;
  hideScrollbar?: boolean;
  instantExit?: boolean;
  icon?: ReactNode;
  onBack?: () => void;
  returnFocusTarget?: () => HTMLElement | null;
  children: ReactNode;
}

/** Shared, non-stacking presentation for workspace search and preferences. */
export function WorkspaceModal({ opened, onClose, title, header = false, focusContent = false, hideScrollbar = false, instantExit = false, icon, onBack, returnFocusTarget, children }: WorkspaceModalProps) {
  const focusReturn = useComposerFocusReturn(opened, returnFocusTarget);
  const contentRef = useRef<HTMLDivElement>(null);
  const previousTitle = useRef(title);
  useLayoutEffect(() => {
    const changed = previousTitle.current !== title;
    previousTitle.current = title;
    if (!opened || !changed) return;
    // Mantine only autofocuses on opening. Inline navigation keeps it open.
    const content = contentRef.current;
    if (!content) return;
    content.scrollTop = 0;
    const focus = () => {
      const input = [...content.querySelectorAll<HTMLElement>("input[data-autofocus]")].find(node => !node.closest("[hidden]"));
      const target = focusContent || !header ? input : content.querySelector<HTMLElement>("[data-workspace-close]");
      target?.focus({ preventScroll: true });
      return Boolean(target && document.activeElement === target);
    };
    if (focus()) return;
    // Provider-bound content can arrive after this shell commits the title change.
    const observer = new MutationObserver(() => { if (focus()) observer.disconnect(); });
    observer.observe(content, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    return () => observer.disconnect();
  }, [opened, title, header, focusContent]);

  return <Modal ref={contentRef} {...focusReturn} opened={opened} onClose={onClose} size="lg" padding={0}
    title={title} withCloseButton={false} transitionProps={{ duration: instantExit ? 0 : 200 }}
    overlayProps={{ backgroundOpacity: 0.3 }}
    classNames={{ content: hideScrollbar ? `${classes.content} scrollbar-none` : classes.content, body: classes.body }}
    styles={{ header: { display: "none" } }}>
    {header && <Group className={classes.header} gap="xs" wrap="nowrap">
      {onBack ? <ActionIcon aria-label="Back to quick switcher" variant="subtle" color="gray" onClick={onBack}><IconArrowLeft size={17} /></ActionIcon> : icon}
      <Text size="sm" fw={500} flex={1}>{title}</Text>
      <ActionIcon data-autofocus={!focusContent || undefined} data-workspace-close aria-label={`Close ${title.toLowerCase()}`} variant="subtle" color="gray" onClick={onClose}><IconX size={17} /></ActionIcon>
    </Group>}
    {children}
  </Modal>;
}
