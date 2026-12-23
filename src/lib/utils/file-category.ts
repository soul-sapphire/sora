import type { FileCategory } from "@/lib/types/sora";

const CODE_EXTENSIONS = new Set([
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "py",
  "rs",
  "go",
  "java",
  "kt",
  "swift",
  "c",
  "cpp",
  "h",
  "hpp",
  "cs",
  "rb",
  "php",
  "sh",
  "ps1",
  "sql",
  "json",
  "yaml",
  "yml",
  "toml",
  "xml",
  "css",
  "scss",
  "html",
  "md",
  "mdx",
  "env",
  "txt",
  "log",
]);

const ARCHIVE_EXTENSIONS = new Set([
  "zip",
  "tar",
  "gz",
  "tgz",
  "bz2",
  "xz",
  "7z",
  "rar",
]);

const DOC_EXTENSIONS = new Set([
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "odt",
  "ods",
  "odp",
  "csv",
  "rtf",
]);

export function detectFileCategory(
  fileName: string,
  mimeType: string
): FileCategory {
  const mime = mimeType.toLowerCase();
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";

  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (ARCHIVE_EXTENSIONS.has(ext) || mime.includes("zip") || mime.includes("tar")) {
    return "archive";
  }
  if (CODE_EXTENSIONS.has(ext) || mime.startsWith("text/")) return "code";
  if (DOC_EXTENSIONS.has(ext)) return "document";
  return "other";
}

export function getCodeLanguage(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    ts: "typescript",
    tsx: "tsx",
    js: "javascript",
    jsx: "jsx",
    py: "python",
    rs: "rust",
    go: "go",
    json: "json",
    yaml: "yaml",
    yml: "yaml",
    md: "markdown",
    mdx: "markdown",
    css: "css",
    scss: "scss",
    html: "markup",
    xml: "markup",
    sh: "bash",
    sql: "sql",
    cpp: "cpp",
    c: "c",
    java: "java",
  };
  return map[ext] ?? "typescript";
}
