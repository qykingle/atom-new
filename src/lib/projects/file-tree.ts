export interface FileTreeItem {
  name: string;
  path: string;
  type: "file" | "folder";
  children?: FileTreeItem[];
}

/** Build a stable folder-first tree from flat project file paths. */
export function buildFileTree(paths: string[]): FileTreeItem[] {
  const root: FileTreeItem[] = [];

  for (const path of paths) {
    const segments = path.split("/").filter(Boolean);
    let level = root;
    segments.forEach((segment, index) => {
      const currentPath = segments.slice(0, index + 1).join("/");
      const isLeaf = index === segments.length - 1;
      if (isLeaf) {
        if (!level.some((item) => item.type === "file" && item.path === currentPath)) {
          level.push({ name: segment, path: currentPath, type: "file" });
        }
        return;
      }
      let folder = level.find((item) => item.type === "folder" && item.path === currentPath);
      if (!folder) {
        folder = { name: segment, path: currentPath, type: "folder", children: [] };
        level.push(folder);
      }
      level = folder.children ?? [];
    });
  }

  sortTree(root);
  return root;
}

function sortTree(items: FileTreeItem[]): void {
  items.sort((a, b) => {
    if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const item of items) {
    if (item.type === "folder") sortTree(item.children ?? []);
  }
}
