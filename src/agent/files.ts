import { kindOfFile } from "@/lib/file-routes";
import { mimeFromName } from "@/lib/files";

export type FileSource = "user" | "tool";

/** The metadata the model sees for a file handle. Blobs never leave the shelf. */
export interface FileHandle {
  id: string;
  name: string;
  type: string;
  size: number;
  kind: string;
}

export interface StoredFile extends FileHandle {
  blob: Blob;
  source: FileSource;
  producedBy?: string;
}

export interface ResolvedFiles {
  files: StoredFile[];
  problems: string[];
}

function quoted(value: string): string {
  return JSON.stringify(value) ?? '""';
}

function handleOf(entry: StoredFile): FileHandle {
  return {
    id: entry.id,
    name: entry.name,
    type: entry.type,
    size: entry.size,
    kind: entry.kind,
  };
}

/**
 * In-memory, conversation-scoped file handles: user attachments and tool outputs are kept as
 * blobs here and referenced by short ids (`f1`, `f2`, …). Nothing is persisted or serialised to
 * the model; `list()` and `summary()` expose metadata only.
 */
export class FileShelf {
  private readonly files = new Map<string, StoredFile>();
  private nextId = 1;

  add(file: Blob & { name: string }, source: FileSource, producedBy?: string): FileHandle {
    const id = `f${this.nextId}`;
    this.nextId += 1;
    const type = file.type || mimeFromName(file.name);
    const kind = kindOfFile({ name: file.name, type })?.id ?? "application/octet-stream";
    const entry: StoredFile = {
      id,
      name: file.name,
      type,
      size: file.size,
      kind,
      blob: file,
      source,
      producedBy,
    };
    this.files.set(id, entry);
    return handleOf(entry);
  }

  get(id: string): StoredFile | undefined {
    return this.files.get(id);
  }

  resolve(ids: readonly string[]): ResolvedFiles {
    const files: StoredFile[] = [];
    const problems: string[] = [];
    const known = [...this.files.keys()];
    for (const id of ids) {
      const entry = this.files.get(id);
      if (entry) {
        files.push(entry);
        continue;
      }
      const suffix =
        known.length > 0 ? ` Known files: ${known.join(", ")}.` : " No files are attached.";
      problems.push(`Unknown file id ${quoted(id)}.${suffix}`);
    }
    return { files, problems };
  }

  list(): FileHandle[] {
    const handles: FileHandle[] = [];
    for (const entry of this.files.values()) handles.push(handleOf(entry));
    return handles;
  }

  summary(): string {
    const handles = this.list();
    if (handles.length === 0) return "No files attached.";
    const lines = ["Attached files (metadata only; file bytes stay local):"];
    for (const handle of handles) {
      lines.push(
        `${handle.id} | name=${quoted(handle.name)} | type=${quoted(handle.type)} | size=${handle.size} | kind=${quoted(handle.kind)}`,
      );
    }
    return lines.join("\n");
  }

  remove(id: string): boolean {
    return this.files.delete(id);
  }

  clear(): void {
    this.files.clear();
  }
}
