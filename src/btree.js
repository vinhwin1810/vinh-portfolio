// The rule from mini-db-go: a page takes keys until it holds FULL of them, then
// splits in half. A parent keeps a copy of the first key of each of its pages.
export const FULL = 4;

let ids = 0;
const page = (leaf, keys = [], kids = []) => ({ id: ++ids, leaf, keys, kids });
export const isFull = (n) => (n.leaf ? n.keys : n.kids).length >= FULL;
const first = (n) => (n.leaf ? n.keys[0] : first(n.kids[0]));

export function makeTree(keys) {
  const tree = { root: page(false, [], [page(true)]) };
  for (const k of keys) { put(tree, k); while (split(tree)); }
  return tree;
}

function label(n) { if (!n.leaf) { n.kids.forEach(label); n.keys = n.kids.map(first); } }

// The pages a key passes on its way down, top to bottom.
export function pathTo(tree, key) {
  const path = [tree.root];
  for (let n = tree.root; !n.leaf;) {
    let i = 0; while (i + 1 < n.kids.length && first(n.kids[i + 1]) <= key) i++;
    path.push(n = n.kids[i]);
  }
  return path;
}

// Files the key where it belongs. The page may be too full afterwards.
export function put(tree, key) {
  const leaf = pathTo(tree, key).at(-1);
  if (leaf.keys.includes(key)) return false;
  leaf.keys.push(key); leaf.keys.sort((a, b) => a - b); label(tree.root);
  return true;
}

// Splits one page that is too full, deepest first. Says which page became two.
export function split(tree) {
  const find = (n, up) => { for (const c of n.kids) { const hit = find(c, n); if (hit) return hit; } return isFull(n) ? [n, up] : null; };
  const hit = find(tree.root, null); if (!hit) return null;
  const [n, up] = hit, half = FULL / 2, twin = page(n.leaf, n.leaf ? n.keys.splice(half) : [], n.kids.splice(half));
  if (up) up.kids.splice(up.kids.indexOf(n) + 1, 0, twin);
  else tree.root = page(false, [], [n, twin]);
  label(tree.root);
  return { from: n.id, to: twin.id };
}

// Every page by level: levels[0] is the root, the last one is the leaves.
export function levels(tree) {
  const out = [[tree.root]];
  while (!out.at(-1)[0].leaf) out.push(out.at(-1).flatMap((n) => n.kids));
  return out;
}
