// Copeland port of binary trees. Copeland rejects recursive records, so the nullable child
// pair becomes a recursive payload enum: a tree is either Empty or a Node with two subtrees.

enum TreeNode {
  Empty,
  Node(left: TreeNode, right: TreeNode),
}

function bottomUp(depth: int): TreeNode {
  if (depth == 0) {
    return TreeNode.Node(TreeNode.Empty, TreeNode.Empty);
  }
  return TreeNode.Node(bottomUp(depth - 1), bottomUp(depth - 1));
}

function isEmpty(node: TreeNode): boolean {
  return match node {
    Empty => true,
    Node(left, right) => false,
  };
}

// Mirrors the TypeScript null test: a node with an empty child counts as one leaf.
function check(node: TreeNode): int {
  return match node {
    Empty => 1,
    Node(left, right) => checkChildren(left, right),
  };
}

function checkChildren(left: TreeNode, right: TreeNode): int {
  if (isEmpty(left) || isEmpty(right)) {
    return 1;
  }
  return 1 + check(left) + check(right);
}

export function Run(size: int, seed: int): int {
  const maxDepth: int = size;
  const longLived: TreeNode = bottomUp(maxDepth);
  let digest: int = seed % 1000003;
  for (let depth: int = 4; depth <= maxDepth; depth = depth + 2) {
    const iterations: int = 1 << (maxDepth - depth + 4);
    let total: int = 0;
    for (let iteration: int = 0; iteration < iterations; iteration = iteration + 1) {
      total = total + check(bottomUp(depth));
    }
    digest = (digest * 31 + total) % 1000003;
  }
  return (digest * 31 + check(longLived)) % 1000003;
}
