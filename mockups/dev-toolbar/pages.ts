import { createMockupRegistry, type MockupManifest } from './registry';

const manifests = import.meta.glob<MockupManifest>('../*/*.mockup.json', { eager: true, import: 'default' });

export const { mockupPages, getPageLists, readSelection, previewUrl } = createMockupRegistry(manifests);
