// The classic binary-trees allocation benchmark: many short-lived trees next to one long-lived tree.

class TreeNode {
  constructor(readonly left: TreeNode | null, readonly right: TreeNode | null) {}
}

function bottomUp(depth: number): TreeNode {
  if (depth === 0) {
    return new TreeNode(null, null);
  }
  return new TreeNode(bottomUp(depth - 1), bottomUp(depth - 1));
}

function check(node: TreeNode): number {
  if (node.left === null || node.right === null) {
    return 1;
  }
  return 1 + check(node.left) + check(node.right);
}

function Run(size: number, seed: number): number {
  const maxDepth: number = size;
  const longLived: TreeNode = bottomUp(maxDepth);
  let digest: number = seed % 1000003;
  for (let depth: number = 4; depth <= maxDepth; depth = depth + 2) {
    const iterations: number = 1 << (maxDepth - depth + 4);
    let total: number = 0;
    for (let iteration: number = 0; iteration < iterations; iteration = iteration + 1) {
      total = total + check(bottomUp(depth));
    }
    digest = (digest * 31 + total) % 1000003;
  }
  return (digest * 31 + check(longLived)) % 1000003;
}
