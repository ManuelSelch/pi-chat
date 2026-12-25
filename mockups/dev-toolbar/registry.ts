export type Choice = { value: string; label: string };
export type Toggle = { id: string; label: string; defaultValue?: boolean };
export type MockupManifest = {
  label: string;
  revision: string;
  status: 'in-review' | 'approved' | 'superseded';
  archived?: boolean;
  pinned?: boolean;
  approvedVariant?: string;
  approvedVariants?: string[];
  approvedOptions?: Record<string, string>;
  variants: Choice[];
  states: Choice[];
  options?: { id: string; label: string; choices: Choice[] }[];
  toggles: Toggle[];
};
export type MockupPage = MockupManifest & { id: string; path: string };
export type Selection = { page: string; variant: string; state: string; options: Record<string, string>; toggles: Record<string, boolean> };

function choice(value: string | null, choices: Choice[]) {
  return choices.find(item => item.value === value)?.value ?? choices[0]!.value;
}

export function selectionParams(selection: Selection) {
  return new URLSearchParams({ page: selection.page, variant: selection.variant, state: selection.state, ...selection.options, ...Object.fromEntries(Object.entries(selection.toggles).map(([id, value]) => [id, value ? '1' : '0'])) });
}

export function createMockupRegistry(manifests: Readonly<Record<string, MockupManifest>>) {
  const byId = new Map<string, MockupPage>();
  for (const [file, manifest] of Object.entries(manifests)) {
    const match = /^\.\.\/([a-z0-9-]+)\/([a-z0-9-]+)\.mockup\.json$/.exec(file);
    if (!match) throw new Error(`Invalid mockup manifest path: ${file}`);
    const folder = match[1]!;
    const id = match[2]!;
    if (byId.has(id)) throw new Error(`Duplicate mockup ID '${id}' in /${folder}/ and ${byId.get(id)!.path}`);
    if (!manifest.variants?.length) throw new Error(`Mockup '${id}' needs variants`);
    if (!manifest.states?.length) throw new Error(`Mockup '${id}' needs states`);
    byId.set(id, { ...manifest, id, path: `/${folder}/` });
  }
  if (!byId.size) throw new Error('No *.mockup.json manifests found');

  const mockupPages = [...byId.values()].sort((a, b) => a.label.localeCompare(b.label, 'en') || a.id.localeCompare(b.id, 'en'));
  const pageLists = {
    visible: [...mockupPages.filter(page => page.pinned), ...mockupPages.filter(page => !page.pinned && !page.archived)],
    archived: mockupPages.filter(page => page.archived && !page.pinned),
  };
  const fallback = pageLists.visible[0] ?? mockupPages[0]!;

  function readSelection(search: string): Selection {
    const params = new URLSearchParams(search);
    const page = byId.get(params.get('page') ?? '') ?? fallback;
    return {
      page: page.id, variant: choice(params.get('variant'), page.variants), state: choice(params.get('state'), page.states),
      options: Object.fromEntries((page.options ?? []).map(option => [option.id, choice(params.get(option.id), option.choices)])),
      toggles: Object.fromEntries(page.toggles.map(toggle => [toggle.id, params.has(toggle.id) ? params.get(toggle.id) === '1' : !!toggle.defaultValue])),
    };
  }

  function previewUrl(selection: Selection) {
    const page = byId.get(selection.page)!;
    const params = selectionParams(selection);
    params.delete('page'); params.delete('variant');
    params.set('concept', selection.variant);
    params.set('embed', '1');
    return `${page.path}?${params}`;
  }

  return { mockupPages, getPageLists: () => pageLists, readSelection, previewUrl };
}
