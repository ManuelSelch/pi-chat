import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ActionIcon, Alert, Box, Button, Center, Group, Loader, Modal, Stack, Text, TextInput } from "@mantine/core";
import { IconArrowRight, IconArrowUp, IconChevronRight, IconEye, IconEyeOff, IconFolder, IconFolderOff, IconHome, IconRefresh } from "@tabler/icons-react";
import type { FolderPickerProps } from "../types.js";
import type { useFolderPicker } from "../hooks/use-folder-picker.js";

type FolderPickerViewProps = FolderPickerProps & ReturnType<typeof useFolderPicker>;

/** Browsing state and requests live in the hook; the view observes the visible end of the list. */
export function FolderPickerView({ opened, connected, initialPath, onClose, returnFocus, onExitTransitionEnd,
  listing, input, setInput, hidden, loading, starting, error, invalidate, navigate, start, browse, changeHidden }: FolderPickerViewProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const [endOfList, setEndOfList] = useState<HTMLLIElement | null>(null);
  const disabled = !connected || starting;
  const canBrowsePath = !disabled && Boolean(input.trim());
  const path = listing?.path;
  const parent = listing?.parentPath;
  const cursor = listing?.nextCursor;

  useLayoutEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [path, hidden]);

  useEffect(() => {
    if (!opened || disabled || loading || error || !path || !cursor || !endOfList || !viewport.current) return;
    let observing = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!observing || !entry?.isIntersecting) return;
      observing = false;
      observer.disconnect();
      void navigate(path, hidden, cursor);
    }, { root: viewport.current, rootMargin: "0px 0px 40px" });
    observer.observe(endOfList);
    return () => { observing = false; observer.disconnect(); };
  }, [opened, disabled, loading, error, path, cursor, endOfList, hidden, navigate]);

  return (
    <Modal returnFocus={returnFocus} onExitTransitionEnd={onExitTransitionEnd} opened={opened}
      onClose={() => { if (!starting) { invalidate(); onClose(); } }} title="Open server folder" size={584} radius="lg" centered
      closeOnEscape={!starting} closeOnClickOutside={!starting} withCloseButton={!starting}
      closeButtonProps={{ "aria-label": "Close" }} styles={{ title: { fontWeight: 650 }, header: { paddingBottom: 8 } }}>
      <Stack gap={10}>
        <Group component="nav" aria-label="Folder navigation" gap={8}>
          <Group gap={2} pr={8} style={{ borderInlineEnd: "1px solid var(--mantine-color-default-border)" }}>
            <ActionIcon size={34} variant="subtle" color="gray" aria-label="Parent folder" disabled={disabled || !parent}
              onClick={() => { if (parent) browse(parent); }}><IconArrowUp size={17} /></ActionIcon>
            <ActionIcon size={34} variant="subtle" color="gray" aria-label="Home folder" disabled={disabled}
              onClick={() => browse("~")}><IconHome size={17} /></ActionIcon>
            <ActionIcon size={34} variant="subtle" color="gray" aria-label="Refresh folders" disabled={disabled}
              onClick={() => {
                if (viewport.current) viewport.current.scrollTop = 0;
                browse(path ?? initialPath ?? "~");
              }}><IconRefresh size={17} /></ActionIcon>
          </Group>
          <Group component="ol" aria-label="Current folder" gap={1} m={0} p={0} style={{ flex: "1 1 124px", minWidth: 0, listStyle: "none" }}>
            {connected && listing?.breadcrumbs.map((crumb, index) => (
              <Group component="li" key={crumb.path} gap={1} wrap="nowrap" maw="100%">
                {index > 0 && <IconChevronRight size={13} color="var(--mantine-color-dimmed)" aria-hidden="true" style={{ flexShrink: 0 }} />}
                {crumb.path === path
                  ? <Text size="sm" fw={650} px={5} aria-current="location" style={{ overflowWrap: "anywhere" }}>{crumb.name}</Text>
                  : <Button size="compact-sm" variant="subtle" color="gray" px={5} disabled={disabled}
                      onClick={() => browse(crumb.path)} styles={{ label: { whiteSpace: "normal", overflowWrap: "anywhere" } }}>{crumb.name}</Button>}
              </Group>
            ))}
          </Group>
          <ActionIcon size={34} variant={hidden ? "light" : "subtle"} color={hidden ? undefined : "gray"}
            aria-label="Show hidden folders" aria-pressed={hidden} disabled={disabled} onClick={() => changeHidden(!hidden)}>
            {hidden ? <IconEye size={17} /> : <IconEyeOff size={17} />}
          </ActionIcon>
        </Group>
        <TextInput aria-label="Server folder path" value={input} onChange={(event) => setInput(event.currentTarget.value)}
          placeholder="~/projects" disabled={disabled} spellCheck={false} autoComplete="off" rightSectionWidth={38}
          styles={{ input: { fontFamily: "var(--mantine-font-family-monospace)", fontSize: "var(--mantine-font-size-xs)" } }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing || !canBrowsePath) return;
            event.preventDefault();
            browse(input);
          }}
          rightSection={<ActionIcon size={28} variant="subtle" aria-label="Go to path" disabled={!canBrowsePath}
            onClick={() => browse(input)}><IconArrowRight size={17} /></ActionIcon>} />
        {error && <Alert color="red" variant="light" role="alert" py={8} style={{ overflowWrap: "anywhere" }}>{error}</Alert>}
        <Box ref={viewport} role="group" aria-label="Server subfolders" aria-busy={loading}
          bg="var(--mantine-color-default-hover)" style={{ height: "clamp(148px, 42dvh, 296px)", overflowY: "auto", scrollbarGutter: "stable",
            border: "1px solid var(--mantine-color-default-border)", borderRadius: "var(--mantine-radius-md)" }}>
          {!connected ? <Center h="100%"><Text size="sm" c="dimmed" role="status">Reconnect to browse server folders.</Text></Center>
            : !listing?.entries.length && !loading && listing ? <Center h="100%">
                <Stack align="center" gap={6} c="dimmed"><IconFolderOff size={21} /><Text size="sm">No subfolders</Text></Stack>
              </Center> : <>
                {listing && <Box component="ul" m={0} p={4} style={{ listStyle: "none" }}>
                  {listing.entries.map((entry) => <li key={entry.path}>
                    <Button fullWidth size="sm" variant="subtle" color="gray" justify="space-between" h={39} px={10}
                      leftSection={<IconFolder size={18} color="var(--mantine-color-dimmed)" />}
                      rightSection={<IconChevronRight size={15} color="var(--mantine-color-dimmed)" />}
                      styles={{ label: { flex: 1, whiteSpace: "normal", overflowWrap: "anywhere", textAlign: "start", fontWeight: 500 } }}
                      disabled={disabled || loading} onClick={() => browse(entry.path)}>{entry.name}</Button>
                  </li>)}
                  {cursor && <li ref={setEndOfList} aria-hidden="true" style={{ height: 1 }} />}
                </Box>}
                {loading && <Center h={listing?.entries.length ? 40 : "100%"}>
                  <Group gap="xs"><Loader size="xs" /><Text size="sm" c="dimmed" role="status">Loading folders…</Text></Group>
                </Center>}
              </>}
        </Box>
        <Group justify="flex-end" pt={4}>
          <Button miw={74} disabled={disabled || !listing || !canBrowsePath || loading} loading={starting} onClick={() => void start()}>Open</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
