/** Jest stand-in for expo-file-system: remembers which files exist, by path. */
export const files = new Set<string>();

const join = (parts: unknown[]) => parts.map((part) => (typeof part === 'string' ? part : (part as { uri: string }).uri)).join('/');

export const Paths = { document: 'file:///document', cache: 'file:///cache' };

export class Directory {
  uri: string;
  constructor(...parts: unknown[]) {
    this.uri = join(parts);
  }
  create() {}
}

export class File {
  uri: string;
  constructor(...parts: unknown[]) {
    this.uri = join(parts);
  }
  get exists() {
    return files.has(this.uri);
  }
  async copy(target: File) {
    files.add(target.uri);
  }
  delete() {
    files.delete(this.uri);
  }
}
