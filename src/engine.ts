export interface Dimensions {
  readonly widthMm: number;
  readonly heightMm: number;
}

export interface BookshelfDimensions extends Dimensions {
  readonly depthMm: number;
  readonly thicknessMm: number;
  readonly interiorShelves: number;
}

export interface Part extends Dimensions {
  readonly id: string;
  readonly label: string;
}

export type CutDirection = 'horizontal' | 'vertical';

// Paper §3. A sheet is a cut tree with finished parts and offcuts at its
// leaves. Binary splits and a blade-width gap are Shelf by Sheet choices.
export type CutTree =
  | { readonly type: 'part'; readonly part: Part }
  | { readonly type: 'offcut' }
  | {
      readonly type: 'cut';
      readonly direction: CutDirection;
      readonly offsetMm: number;
      readonly near: CutTree;
      readonly far: CutTree | null;
    };

interface Bounds extends Dimensions {
  readonly xMm: number;
  readonly yMm: number;
}

export interface Rectangle extends Bounds {
  readonly id: string;
}

export interface PlacedPart {
  readonly part: Part;
  readonly rectangle: Rectangle;
}

export interface CutStep {
  readonly sheetId: string;
  readonly source: Rectangle;
  readonly direction: CutDirection;
  /** From the source's left edge (vertical) or top edge (horizontal) to the near edge of the kerf. */
  readonly offsetMm: number;
  readonly kerfMm: number;
  readonly near: Rectangle;
  readonly far: Rectangle | null;
}

export interface SheetReplay {
  readonly parts: readonly PlacedPart[];
  readonly offcuts: readonly Rectangle[];
  readonly cuts: readonly CutStep[];
}

export interface PlannedSheet extends SheetReplay {
  readonly id: string;
  readonly tree: CutTree;
}

export interface CutPlan {
  readonly stock: Dimensions;
  readonly kerfMm: number;
  readonly sheetCount: number;
  readonly sheets: readonly PlannedSheet[];
  readonly cuts: readonly CutStep[];
}

function requirePositiveMm(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite, positive number of millimeters.`);
  }
}

function equalMm(a: number, b: number): boolean {
  return Math.abs(a - b) <= 4 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b));
}

export function generateBookshelfParts(dimensions: BookshelfDimensions): Part[] {
  const { widthMm, heightMm, depthMm, thicknessMm, interiorShelves } = dimensions;
  requirePositiveMm(widthMm, 'Bookshelf width');
  requirePositiveMm(heightMm, 'Bookshelf height');
  requirePositiveMm(depthMm, 'Bookshelf depth');
  requirePositiveMm(thicknessMm, 'Plywood thickness');
  if (!Number.isSafeInteger(interiorShelves) || interiorShelves < 0) {
    throw new RangeError('Interior shelf count must be a nonnegative whole number.');
  }

  const insideWidth = widthMm - 2 * thicknessMm;
  if (insideWidth <= 0 || equalMm(widthMm, 2 * thicknessMm)) {
    throw new RangeError('Bookshelf width must exceed the combined thickness of both sides.');
  }
  const stackedThickness = (interiorShelves + 2) * thicknessMm;
  if (heightMm <= stackedThickness || equalMm(heightMm, stackedThickness)) {
    throw new RangeError('Bookshelf height must leave space between the horizontal panels.');
  }

  const parts: Part[] = [
    { id: 'side-left', label: 'Left side', widthMm: heightMm, heightMm: depthMm },
    { id: 'side-right', label: 'Right side', widthMm: heightMm, heightMm: depthMm },
    { id: 'top', label: 'Top', widthMm: insideWidth, heightMm: depthMm },
    { id: 'bottom', label: 'Bottom', widthMm: insideWidth, heightMm: depthMm },
  ];
  for (let shelf = 1; shelf <= interiorShelves; shelf++) {
    parts.push({ id: `shelf-${shelf}`, label: `Shelf ${shelf}`, widthMm: insideWidth, heightMm: depthMm });
  }
  return parts;
}

function validateStock(stock: Dimensions, kerfMm: number): void {
  requirePositiveMm(stock.widthMm, 'Stock width');
  requirePositiveMm(stock.heightMm, 'Stock height');
  if (!Number.isFinite(kerfMm) || kerfMm < 0) {
    throw new RangeError('Saw kerf must be a finite, nonnegative number of millimeters.');
  }
}

function stockBounds(stock: Dimensions): Bounds {
  return { xMm: 0, yMm: 0, widthMm: stock.widthMm, heightMm: stock.heightMm };
}

interface Split {
  readonly near: Bounds;
  readonly far: Bounds | null;
}

// The full blade band must fit inside the source rectangle. A cut that uses
// all remaining material as kerf has no far rectangle.
function splitBounds(source: Bounds, direction: CutDirection, offsetMm: number, kerfMm: number): Split | undefined {
  const vertical = direction === 'vertical';
  const dimension = vertical ? 'widthMm' : 'heightMm';
  const position = vertical ? 'xMm' : 'yMm';
  const extent = source[dimension];
  if (!(offsetMm > 0 && offsetMm < extent) || equalMm(offsetMm, extent)) return undefined;

  const farStart = offsetMm + kerfMm;
  if (!Number.isFinite(farStart)) return undefined;
  const atFarEdge = equalMm(farStart, extent);
  if (farStart > extent && !atFarEdge) return undefined;

  return {
    near: { ...source, [dimension]: offsetMm },
    far: atFarEdge ? null : {
      ...source,
      [position]: source[position] + farStart,
      [dimension]: extent - farStart,
    },
  };
}

function placeInRectangle(
  bounds: Bounds, part: Part, kerfMm: number, firstCut: CutDirection,
): CutTree | undefined {
  // Paper §4.3.1. Both split orders cut from the same corner. Basic
  // always starts horizontally. Neither order rotates the part.
  const firstSize = firstCut === 'horizontal' ? part.heightMm : part.widthMm;
  const secondCut = firstCut === 'horizontal' ? 'vertical' : 'horizontal';
  const secondSize = secondCut === 'horizontal' ? part.heightMm : part.widthMm;
  const firstExtent = firstCut === 'horizontal' ? bounds.heightMm : bounds.widthMm;
  const first = equalMm(firstExtent, firstSize) ? null : splitBounds(bounds, firstCut, firstSize, kerfMm);
  if (first === undefined) return undefined;
  const rest = first?.near ?? bounds;
  const secondExtent = secondCut === 'horizontal' ? rest.heightMm : rest.widthMm;
  const second = equalMm(secondExtent, secondSize) ? null : splitBounds(rest, secondCut, secondSize, kerfMm);
  if (second === undefined) return undefined;

  let tree: CutTree = { type: 'part', part };
  if (second) {
    tree = { type: 'cut', direction: secondCut, offsetMm: secondSize, near: tree, far: second.far && { type: 'offcut' } };
  }
  if (first) {
    tree = { type: 'cut', direction: firstCut, offsetMm: firstSize, near: tree, far: first.far && { type: 'offcut' } };
  }
  return tree;
}

function placeInTree(
  tree: CutTree, bounds: Bounds, part: Part, kerfMm: number, firstCut: CutDirection = 'horizontal',
): CutTree | undefined {
  if (tree.type === 'part') return undefined;
  if (tree.type === 'offcut') return placeInRectangle(bounds, part, kerfMm, firstCut);

  const { near, far } = splitBounds(bounds, tree.direction, tree.offsetMm, kerfMm)!;
  const nearPlacement = placeInTree(tree.near, near, part, kerfMm, firstCut);
  if (nearPlacement) return { ...tree, near: nearPlacement };
  if (tree.far && far) {
    const farPlacement = placeInTree(tree.far, far, part, kerfMm, firstCut);
    if (farPlacement) return { ...tree, far: farPlacement };
  }
  return undefined;
}

/** Reconstructs layouts and parent-before-child cuts from a single sheet tree. */
export function replayCutTree(tree: CutTree, stock: Dimensions, kerfMm: number, sheetId = 'sheet-1'): SheetReplay {
  validateStock(stock, kerfMm);
  const parts: PlacedPart[] = [];
  const offcuts: Rectangle[] = [];
  const cuts: CutStep[] = [];
  let rectangleNumber = 0;
  const identify = (bounds: Bounds): Rectangle => ({ ...bounds, id: `${sheetId}:${++rectangleNumber}` });

  function visit(node: CutTree, rectangle: Rectangle): void {
    if (node.type === 'part') {
      if (!equalMm(rectangle.widthMm, node.part.widthMm) || !equalMm(rectangle.heightMm, node.part.heightMm)) {
        throw new RangeError(`Cut tree dimensions do not match part "${node.part.label}".`);
      }
      parts.push({ part: node.part, rectangle });
      return;
    }
    if (node.type === 'offcut') {
      offcuts.push(rectangle);
      return;
    }

    const split = splitBounds(rectangle, node.direction, node.offsetMm, kerfMm);
    if (!split || (split.far === null) !== (node.far === null)) {
      throw new RangeError(`Cut tree cannot split rectangle ${rectangle.id} with the specified kerf.`);
    }
    const near = identify(split.near);
    const far = split.far && identify(split.far);
    cuts.push({ sheetId, source: rectangle, direction: node.direction, offsetMm: node.offsetMm, kerfMm, near, far });
    visit(node.near, near);
    if (node.far && far) visit(node.far, far);
  }

  visit(tree, identify(stockBounds(stock)));
  return { parts, offcuts, cuts };
}

/** Uses decreasing part width, then height, then original order for first-fit placement. */
export function planCuts(parts: readonly Part[], stock: Dimensions, kerfMm: number): CutPlan {
  validateStock(stock, kerfMm);
  const bounds = stockBounds(stock);
  const ids = new Set<string>();
  const ordered = parts.map((part) => {
    requirePositiveMm(part.widthMm, `${part.label} width`);
    requirePositiveMm(part.heightMm, `${part.label} height`);
    if (ids.has(part.id) || part.id.trim() === '' || part.label.trim() === '') {
      throw new RangeError('Parts must have unique, nonempty IDs and readable labels.');
    }
    ids.add(part.id);
    return { ...part };
  }).sort((a, b) => b.widthMm - a.widthMm || b.heightMm - a.heightMm);

  const trees: CutTree[] = [];
  for (const part of ordered) {
    let placed = false;
    for (const [index, tree] of trees.entries()) {
      const updated = placeInTree(tree, bounds, part, kerfMm);
      if (!updated) continue;
      trees[index] = updated;
      placed = true;
      break;
    }
    if (placed) continue;

    const tree = placeInRectangle(bounds, part, kerfMm, 'horizontal');
    if (!tree) {
      throw new RangeError(`Part "${part.label}" (${part.widthMm} × ${part.heightMm} mm) cannot fit on an empty ${stock.widthMm} × ${stock.heightMm} mm sheet with fixed orientation and ${kerfMm} mm kerf.`);
    }
    trees.push(tree);
  }

  return replayPlan(trees, stock, kerfMm);
}

function replayPlan(trees: readonly CutTree[], stock: Dimensions, kerfMm: number): CutPlan {
  const sheets = trees.map((tree, index) => {
    const id = `sheet-${index + 1}`;
    return { id, tree, ...replayCutTree(tree, stock, kerfMm, id) };
  });
  return { stock: { ...stock }, kerfMm, sheetCount: sheets.length, sheets, cuts: sheets.flatMap((sheet) => sheet.cuts) };
}

type CutNode = Extract<CutTree, { type: 'cut' }>;

// [ASSUMPTION] Shelf by Sheet uses a fixed xorshift32 seed and an attempt
// budget instead of the paper's time limit, so results are repeatable.
export const improvedSearchSettings = Object.freeze({ seed: 0x6d2b79f5, attempts: 48 });

function cutNodes(tree: CutTree): CutNode[] {
  const cuts: CutNode[] = [];
  function visit(node: CutTree) {
    if (node.type !== 'cut') return;
    cuts.push(node);
    visit(node.near);
    if (node.far) visit(node.far);
  }
  visit(tree);
  return cuts;
}

function collectParts(node: CutTree, parts: Part[]): void {
  if (node.type === 'part') parts.push(node.part);
  if (node.type === 'cut') {
    collectParts(node.near, parts);
    if (node.far) collectParts(node.far, parts);
  }
}

function removeSubtree(tree: CutTree, target: CutNode, displaced: Part[]): CutTree {
  if (tree === target) {
    collectParts(tree, displaced);
    return { type: 'offcut' };
  }
  if (tree.type !== 'cut') return tree;
  const near = removeSubtree(tree.near, target, displaced);
  const far = tree.far && removeSubtree(tree.far, target, displaced);
  return near === tree.near && far === tree.far ? tree : { ...tree, near, far };
}

function matchInventory(plan: CutPlan, requested: readonly Part[]): boolean {
  const remaining = new Map(requested.map(part => [part.id, part]));
  for (const sheet of plan.sheets) {
    for (const { part } of sheet.parts) {
      const original = remaining.get(part.id);
      if (!original || part.label !== original.label || part.widthMm !== original.widthMm
        || part.heightMm !== original.heightMm) return false;
      remaining.delete(part.id);
    }
  }
  return remaining.size === 0;
}

/** Searches for a strictly smaller, replayable plan starting from the result of planCuts. */
export function improveCutPlan(basic: CutPlan): CutPlan {
  const { stock, kerfMm } = basic;
  const requested = basic.sheets.flatMap(sheet => sheet.parts.map(({ part }) => part));
  const bounds = stockBounds(stock);
  let seed = improvedSearchSettings.seed;
  function pick(length: number) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return Math.floor((seed >>> 0) / 0x100000000 * length);
  }

  // Paper §§4.1–4.2. Drop the least-used sheet to force a lower sheet
  // count. Normalize area by stock area so the ranking cannot overflow.
  const usage = (sheet: PlannedSheet) => sheet.parts.reduce((sum, { part }) =>
    sum + (part.widthMm / stock.widthMm) * (part.heightMm / stock.heightMm), 0);
  let attemptsLeft = improvedSearchSettings.attempts;
  let best = basic;
  while (attemptsLeft > 0 && best.sheetCount > 1) {
    const target = best.sheets.reduce((lightest, sheet) => usage(sheet) < usage(lightest) ? sheet : lightest);
    const remaining = best.sheets.filter(sheet => sheet !== target)
      .map(({ tree }) => ({ tree, cuts: cutNodes(tree) }));
    for (let round = 0; attemptsLeft > 0; round++) {
      attemptsLeft--;
      const displaced = target.parts.map(({ part }) => part);
      const trees = remaining.map(({ tree }) => tree);
      if (round > 0) {
        // Paper §4.2, Fig. 5. Collapse one cut subtree to its original
        // rectangle. Every fourth retry clears a retained sheet's root.
        const sheetIndex = pick(remaining.length);
        const cuts = remaining[sheetIndex].cuts;
        const ruinIndex = round % 4 === 0 ? 0 : 1 + pick(Math.max(0, cuts.length - 1));
        if (cuts[ruinIndex]) {
          trees[sheetIndex] = removeSubtree(trees[sheetIndex], cuts[ruinIndex], displaced);
        }
        for (let i = displaced.length - 1; i > 0; i--) {
          const j = pick(i + 1);
          [displaced[i], displaced[j]] = [displaced[j], displaced[i]];
        }
      }
      // Paper §4.3.1. Try a seeded part order and either first-cut
      // direction. Recreate only uses rectangles on the retained sheets.
      const direction = round === 0 || round % 2 === 0 ? 'horizontal' : 'vertical';
      const complete = displaced.every(part => {
        for (const [index, tree] of trees.entries()) {
          const updated = placeInTree(tree, bounds, part, kerfMm, direction);
          if (!updated) continue;
          trees[index] = updated;
          return true;
        }
        return false;
      });
      if (!complete) continue;

      // Replay checks every split and the fixed orientation of every
      // leaf. Require exactly the original inventory before acceptance.
      try {
        const candidate = replayPlan(trees.filter(tree => tree.type !== 'offcut'), stock, kerfMm);
        if (candidate.sheetCount < best.sheetCount && matchInventory(candidate, requested)) {
          best = candidate;
          break;
        }
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
      }
    }
  }
  return best;
}
