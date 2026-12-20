import { type Block, type Bowl } from "./venue";
import { rowLabel } from "./format";

// Shared plan units. Plan (x,y) becomes world (x - 350, elevation, y - 245).
export function point(angle: number, level: number) {
  const a = angle * Math.PI / 180;
  return [350 + (181 + 76 * level) * Math.sin(a), 245 - (113 + 58 * level) * Math.cos(a)];
}

export function blockShape(layout: Bowl, { section, block, plan }: Block) {
  const { span, perTier } = plan;
  const center = (layout === "stadium" ? section * 90 : section === 1 ? 104 : 256) + (block % perTier - (perTier - 1)/2) * span;
  const tier = block < perTier ? 0 : 1;
  return { center, tier, a: center - span / 2 + .65, b: center + span / 2 - .65 };
}

export function seatPositions(layout: Bowl, block: Block) {
  const { tier, a, b } = blockShape(layout, block);
  const rowWidth = block.plan.width;
  const rows = Math.ceil(block.seats.length / rowWidth);
  return block.seats.map((id, index) => {
    const row = Math.floor(index / rowWidth);
    const col = index % rowWidth;
    const angle = a + (col + .5) / rowWidth * (b - a);
    const level = tier + .06 + .88 * (row + .5) / rows;
    const [x, y] = point(angle, level);
    return { id, x, y, angle, level, row, col, code: block.code,
      label: rowLabel(row) + (col + 1), elevation: 5 + tier * 40 + (level - tier) * 32 };
  });
}

export type Position = ReturnType<typeof seatPositions>[number];
export const zoneColor = (layout: Bowl, section: number) => {
  if (layout === "concert" && section === 0) return "#bf4d38";
  if (layout === "concert" && section === 2) return "#2069a7";
  return ["#2e75bf", "#087f82", "#a94574", "#7751b5"][section];
};
