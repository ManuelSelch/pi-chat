import type { AttachmentReference, MessageImage } from "../protocol/attachments.js";

/** Structural browser File input; no DOM, React or application-store dependency. */
export interface ComposerFile {
  readonly name: string;
  readonly type: string;
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}
export interface PluginComposerContext {
  readonly sessionId: string;
  readonly draftKey: string;
  readonly enabled: boolean;
}
export interface PluginComposerContribution<View> {
  readonly references: readonly AttachmentReference[];
  readonly hasParts: boolean;
  readonly blocked: boolean;
  /** Explicit composer.actions and composer.attachments outlets. */
  readonly actions: View;
  readonly attachments: View;
  /** Synchronously claim files; never claim an ordinary text paste. */
  acceptFiles(files: readonly ComposerFile[]): boolean;
  delivered(references: readonly AttachmentReference[]): void;
}
export interface PluginMessageImagesProps {
  readonly sessionId: string;
  readonly messageId: string;
  readonly images: readonly MessageImage[];
}
