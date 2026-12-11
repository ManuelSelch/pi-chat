/** Independent request lanes within one mounted session provider. No polling or retries. */
export class RequestScope {
  private versions = new Map<string, number>();
  private disposed = false;

  begin(lane: string): () => boolean {
    const version = (this.versions.get(lane) ?? 0) + 1;
    this.versions.set(lane, version);
    return () => !this.disposed && this.versions.get(lane) === version;
  }

  dispose(): void {
    this.disposed = true;
    this.versions.clear();
  }
}
