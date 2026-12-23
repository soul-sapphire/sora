"use client";

export interface ExtractedDropFile {
  file: File;
  relativePath: string | null;
  folderBatchId: string | null;
  folderRootName: string | null;
}

function readAllDirectoryEntries(
  reader: FileSystemDirectoryReader
): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const entries: FileSystemEntry[] = [];
    const readBatch = () => {
      reader.readEntries(
        (batch) => {
          if (batch.length === 0) {
            resolve(entries);
          } else {
            entries.push(...batch);
            readBatch();
          }
        },
        (err) => reject(err)
      );
    };
    readBatch();
  });
}

function entryToFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => {
    entry.file(resolve, reject);
  });
}

async function traverseEntry(
  entry: FileSystemEntry,
  prefixPath: string,
  folderBatchId: string,
  folderRootName: string,
  out: ExtractedDropFile[]
): Promise<void> {
  if (entry.isFile) {
    const file = await entryToFile(entry as FileSystemFileEntry);
    const rel = prefixPath ? `${prefixPath}/${file.name}` : file.name;
    out.push({
      file,
      relativePath: rel,
      folderBatchId,
      folderRootName,
    });
  } else if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const reader = dirEntry.createReader();
    const children = await readAllDirectoryEntries(reader);
    const nextPrefix = prefixPath ? `${prefixPath}/${entry.name}` : entry.name;
    for (const child of children) {
      await traverseEntry(child, nextPrefix, folderBatchId, folderRootName, out);
    }
  }
}

export async function extractDroppedItems(
  dataTransfer: DataTransfer
): Promise<ExtractedDropFile[]> {
  const results: ExtractedDropFile[] = [];
  const items = Array.from(dataTransfer.items || []);

  if (items.length > 0 && typeof items[0]?.webkitGetAsEntry === "function") {
    for (const item of items) {
      if (item.kind !== "file") continue;
      const entry = item.webkitGetAsEntry();
      if (!entry) continue;

      if (entry.isDirectory) {
        const batchId = `dir-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await traverseEntry(entry, "", batchId, entry.name, results);
      } else if (entry.isFile) {
        const file = await entryToFile(entry as FileSystemFileEntry);
        results.push({
          file,
          relativePath: null,
          folderBatchId: null,
          folderRootName: null,
        });
      }
    }
    if (results.length > 0) return results;
  }

  for (const file of Array.from(dataTransfer.files || [])) {
    results.push({
      file,
      relativePath: null,
      folderBatchId: null,
      folderRootName: null,
    });
  }
  return results;
}

export function extractFromFolderInput(files: FileList): ExtractedDropFile[] {
  const arr = Array.from(files);
  if (arr.length === 0) return [];
  const batchId = `dir-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const firstRel = (arr[0] as File & { webkitRelativePath?: string }).webkitRelativePath || "";
  const rootName = firstRel.split("/")[0] || "Folder";

  return arr.map((file) => {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    return {
      file,
      relativePath: rel,
      folderBatchId: batchId,
      folderRootName: rootName,
    };
  });
}
