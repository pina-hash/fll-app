// Layout for generated projects.
//
// Readability is a requirement, not a nicety: the explainability case rests on a
// student being able to open the output and read it, and a judge being shown it.
// Hand-guessed y offsets overlapped as soon as a stack grew, which made the
// toolkit unreadable and, incidentally, made auditing the output impossible.
// Stack extent is therefore measured, never estimated by eye.

import type { Blocks } from "./blocks.js";

// Calibrated 2026-08-25 against a render measured at scale 0.315. The first values
// ran 5 to 8 percent short on every stack containing a C-block.
const BLOCK_H = 52;
const CWRAP_H = 56;      // a C-block's mouth costs more than a statement's height
const COL_GAP = 120;
// Was 320 with a 1.2 height margin. On an iPad (where the teams code, Mr. Pina
// 2026-12-18) every empty screen is a swipe, and he found the toolkit "kinda
// painful to look through". The margin and gap are now sized to keep stacks
// apart without a screen of nothing between them.
const ROW_GAP = 120;
const H_MARGIN = 1.1;
/**
 * Room kept on the left for the team's own program ("with space to make the
 * custom block program itself", 2026-12-18). Program stacks live here; My
 * Block definitions start to the right of it.
 */
export const PROGRAM_W = 1400;
/** A shelf row of definitions is at most this wide, so a row is a sideways swipe or two. */
const SHELF_W = 2400;
const LABEL_W = 150;     // a statement block's own label text
const REP_W = 105;        // a reporter's own label and chrome
const LITERAL_W = 62;     // an inline number or text slot

/**
 * Width of a block row, summing operands rather than taking nesting depth.
 *
 * The first model multiplied depth by a constant. It underestimated by roughly a
 * third, because a row grows with the BREADTH of its operand tree, not its depth:
 * `a < b and c < d or timer > n` is shallow and very wide. V11 passed on those
 * numbers while the rendered file plainly overlapped, which is the failure mode
 * worth naming: a check reasoning over a wrong model returns confident and wrong.
 */
function rowWidth(B: Blocks, k: string, depth = 0): number {
  if (!B[k] || depth > 24) return REP_W;
  const isStatement = depth === 0;
  let w = isStatement ? LABEL_W : REP_W;
  for (const [nm, iv] of Object.entries(B[k].inputs)) {
    if (nm === "SUBSTACK" || nm === "SUBSTACK2" || nm === "custom_block") continue;
    const r = (iv as any[])[1];
    w += typeof r === "string" ? rowWidth(B, r, depth + 1) : LITERAL_W;
  }
  return w;
}

/** Height and width of the stack rooted at a top-level block. */
export function measure(B: Blocks, root: string): { h: number; w: number } {
  let h = 0, w = 0, cur: string | null = root;
  while (cur && B[cur]) {
    h += BLOCK_H;
    w = Math.max(w, rowWidth(B, cur));
    for (const nm of ["SUBSTACK", "SUBSTACK2"]) {
      const sub = (B[cur].inputs[nm] as any[])?.[1];
      if (typeof sub === "string") {
        const m = measure(B, sub);
        h += m.h + CWRAP_H;
        w = Math.max(w, m.w + 40);   // substack indent
      }
    }
    cur = B[cur].next;
  }
  // Both models estimate what the app's renderer does; neither can be validated
  // from here. Margins cost empty canvas. Being short costs an overlapping,
  // unreadable, unauditable file.
  return { h: Math.round(h * H_MARGIN), w: Math.round(w * 1.15) };
}

/**
 * Program stacks (a hat and what hangs under it) go first, top-left, in one
 * column: that is where the SPIKE App opens, and where the team builds.
 * My Block definitions go to the right of the program area, in SHELF ROWS in
 * definition order: left to right, then the next row. A row holds consecutive
 * stacks while they fit in SHELF_W, so the two small RUN MOTOR blocks share a
 * row instead of each costing a screen, and reading order is never scrambled.
 *
 * History: a shortest-column packer exiled TURN TO three thousand units off
 * screen, and one column fixed that at the price of a 13,000-unit scroll.
 * Shelves keep the order and drop the scroll. Width is still an estimate, so a
 * row is sized to its widest member plus COL_GAP and V11 checks the result.
 */
export function layout(B: Blocks, originX = 40, originY = 40): void {
  const roots = Object.keys(B).filter(k => B[k].topLevel);
  if (!roots.length) return;
  const sized = roots.map(k => ({ k, def: B[k].opcode === "procedures_definition", ...measure(B, k) }));

  let py = originY, programW = 0;
  for (const s of sized.filter(s => !s.def)) {
    B[s.k].x = originX;
    B[s.k].y = py;
    py += s.h + ROW_GAP;
    programW = Math.max(programW, s.w);
  }

  const defX = originX + Math.max(PROGRAM_W, programW + COL_GAP);
  let x = defX, y = originY, rowH = 0;
  for (const s of sized.filter(s => s.def)) {
    if (x > defX && x + s.w > defX + SHELF_W) {
      y += rowH + ROW_GAP;
      x = defX;
      rowH = 0;
    }
    B[s.k].x = x;
    B[s.k].y = y;
    x += s.w + COL_GAP;
    rowH = Math.max(rowH, s.h);
  }
}

/** V11: no two top-level stacks may overlap. */
export function overlaps(B: Blocks): string[] {
  const boxes = Object.keys(B).filter(k => B[k].topLevel).map(k => {
    const m = measure(B, k);
    return { k, x: B[k].x ?? 0, y: B[k].y ?? 0, w: m.w, h: m.h };
  });
  const hits: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
        hits.push(`${a.k} overlaps ${b.k}`);
      }
    }
  }
  return hits;
}
