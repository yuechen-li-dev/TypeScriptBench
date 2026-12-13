// Copeland port of binary trees. The nullable child pair becomes two Option fields; Copeland
// records may recurse through Option, and production JavaScript stores None as null.

record TreeNode {
  left: Option<TreeNode>;
  right: Option<TreeNode>;
}

function bottomUp(depth: int): TreeNode {
  if (depth == 0) {
    return { left: None, right: None };
  }
  return { left: Some(bottomUp(depth - 1)), right: Some(bottomUp(depth - 1)) };
}

function check(node: TreeNode): int {
  return match node.left {
    None => 1,
    Some(left) => match node.right {
      None => 1,
      Some(right) => 1 + check(left) + check(right),
    },
  };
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
