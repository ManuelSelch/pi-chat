import { ActionIcon, Menu } from "@mantine/core";
import { IconSettings } from "@tabler/icons-react";

export function ViewOptions({ wrap, onToggleWrap, previewing }: {
  wrap: boolean; onToggleWrap(): void; previewing: boolean;
}) {
  return <Menu position="bottom-end" offset={5} shadow="md" width={170}>
    <Menu.Target>
      <ActionIcon size={28} variant="subtle" color="gray" aria-label="View options">
        <IconSettings size={16}/>
      </ActionIcon>
    </Menu.Target>
    <Menu.Dropdown>
      <Menu.CheckboxItem checked={wrap} disabled={previewing} closeMenuOnClick fz="xs" onChange={onToggleWrap}>
        Wrap long lines
      </Menu.CheckboxItem>
    </Menu.Dropdown>
  </Menu>;
}
