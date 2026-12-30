/**
 * Where closet photos live. Behind an interface so the backend (Supabase Storage today) can
 * change without touching the UI (CLAUDE.md: external services sit behind interfaces).
 */
export interface PhotoStore {
  /** Fails if the path already exists: paths are never reused (see paths.ts). */
  upload(path: string, blob: Blob): Promise<void>;
  remove(paths: readonly string[]): Promise<void>;
  /** Every file directly inside a folder, as full paths (deleting an account deletes them all). */
  listFolder(folder: string): Promise<string[]>;
  /** Short-lived URLs for private files, one request for many paths. Missing paths are omitted. */
  signUrls(paths: readonly string[], expiresInSeconds: number): Promise<Map<string, string>>;
}
