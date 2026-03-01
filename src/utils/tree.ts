import type { SessionFile } from "../types/session.types";

export interface FileTreeNode extends SessionFile {
  children: FileTreeNode[];
  depth: number;
}

/**
 * Transforms a flat list of session files into a recursive tree structure
 * based on parent_asset_id metadata.
 */
export function buildFileTree(files: SessionFile[]): FileTreeNode[] {
  const fileMap = new Map<string, FileTreeNode>();
  const roots: FileTreeNode[] = [];

  // 1. Initialize nodes
  files.forEach(file => {
    fileMap.set(file.asset_id, { ...file, children: [], depth: 0 });
  });

  // 2. Build relationships
  files.forEach(file => {
    const node = fileMap.get(file.asset_id)!;
    const parentId = file.metadata?.parent_asset_id;

    if (parentId && fileMap.has(parentId)) {
      const parent = fileMap.get(parentId)!;
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  });

  // 3. Calculate depths recursively
  const setDepth = (node: FileTreeNode, depth: number) => {
    node.depth = depth;
    node.children.forEach(child => setDepth(child, depth + 1));
  };

  roots.forEach(root => setDepth(root, 0));

  return roots;
}
