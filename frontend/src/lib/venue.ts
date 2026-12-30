import type { EventResponse, SeatMap } from "./types";
import { rowLabel, seatLabel } from "./format";

export const sections = {
  stadium: ["North Stand", "East Stand", "Pavilion", "West Stand"],
  concert: ["Fan Pit", "East Stand", "Floor", "West Stand"],
  grounds: ["Fan Pit", "East Lawn", "General", "West Lawn"],
  admission: ["General admission"],
};

export type SectionLayout = keyof typeof sections;
type Layout = SectionLayout | "screen" | "stage";

export function venueLayout(event: Pick<EventResponse, "category" | "venue">): Layout {
  const category = event.category?.toUpperCase();
  const venue = event.venue;
  if (category === "SPORTS") return "stadium";
  if (category === "MOVIE" || /\b(cinema[s]?|multiplex|imax|pvr|inox)\b/i.test(venue)) return "screen";
  if (/\b(stadium|arena|pavilion|amphitheatre|amphitheater)\b/i.test(venue)) return "concert";
  if (/\b(grounds?|park|lawn[s]?|open air)\b/i.test(venue)) return "grounds";
  if (/\b(auditorium|hall|theatre|theater|vedika)\b/i.test(venue)) return "stage";
  if (category === "CONCERT") return "concert";
  if (category === "TECH") return "admission";
  return "stage";
}

export function sectionLayout(layout: Layout): layout is SectionLayout {
  return layout !== "screen" && layout !== "stage";
}

// Interleave IDs so legacy count-only sales (highest IDs first) span all sections.
// The mapping must stay fixed as seats are booked, released or held.
export function sectionInventory(layout: SectionLayout, map: SeatMap) {
  const names = sections[layout];
  const blocked = new Set([...map.held, ...map.booked]);
  const limit = Math.min(map.totalSeats, map.availableThrough);
  const inventory = names.map((name, index) => ({
    name, available: Math.max(0, Math.ceil((limit - index) / names.length)), numbers: [] as number[],
  }));
  for (const n of blocked) {
    if (n > 0 && n <= limit) inventory[(n - 1) % names.length].available--;
  }
  for (const [index, section] of inventory.entries()) {
    for (let n = index + 1; n <= limit && section.numbers.length < 10; n += names.length) {
      if (!blocked.has(n)) section.numbers.push(n);
    }
  }
  return inventory;
}

export type Bowl = "stadium" | "concert";
// The original six blocks and ten seats per row are retained for smaller events.
// Every index depends on capacity, never on changing availability.
export function bowlPlan(layout: Bowl, capacity: number) {
  const dense = capacity >= 5000;
  const width = dense ? 20 : 10;
  const perTier = dense ? Math.min(24, Math.max(4, Math.ceil(capacity / 4000))) : 3;
  const middle = Math.floor((perTier - 1) / 2);
  const inner = Array.from({length:perTier}, (_,i)=>i)
    .sort((a,b)=>Math.abs(a-middle)-Math.abs(b-middle));
  const order = [...inner, ...inner.map(i=>i+perTier)];
  const span = (layout === "stadium" ? 90 : 147) / perTier;
  return {width, perTier, middle, order, span};
}

function reserved(layout: SectionLayout, section: number) {
  return layout === "stadium" || (layout === "concert" && section % 2 === 1);
}

function blockCode(section: number, block: number, perTier: number) {
  return (block < perTier ? 100 : 200) + section * perTier + block % perTier + 1;
}

export function blockInventory(layout: Bowl, map: SeatMap) {
  const blocked = new Set([...map.held, ...map.booked]);
  const stands = sections[layout];
  const plan = bowlPlan(layout, map.totalSeats);
  const {width, order, perTier} = plan;
  return stands.flatMap((name, section) => {
    if (!reserved(layout, section)) return [];
    return order.map((block, offset) => {
      const first = section + 1 + offset * width * stands.length;
      const stride = width * stands.length * order.length;
      const seats: number[] = [];
      const free = new Set<number>();
      for (let start = first; start <= map.totalSeats; start += stride) {
        for (let c = 0; c < width; c++) {
          const id = start + c * stands.length;
          if (id > map.totalSeats) break;
          seats.push(id);
          if (id <= map.availableThrough && !blocked.has(id)) free.add(id);
        }
      }
      return { name, section, block, code: blockCode(section, block, perTier), seats, free, plan };
    });
  });
}

export type Block = ReturnType<typeof blockInventory>[number];

export function bestGroup(blocks: Block[], count: number) {
  if (!Number.isInteger(count) || count < 1 || count > 10) return undefined;
  let best: { code: number; seats: number[]; score: number } | undefined;
  for (const block of blocks) {
    const {width,perTier,middle} = block.plan;
    if (block.free.size < count) continue;
    for (let start = 0; start <= block.seats.length - count; start++) {
      const col = start % width;
      if (col + count > width) continue;
      const score = (block.block >= perTier ? 1000 : 0) + Math.floor(start / width) * 10
        + Math.abs(block.block % perTier - middle) * 5 + Math.abs(col + count / 2 - width / 2);
      if (best && best.score <= score) continue;
      const seats = block.seats.slice(start, start + count);
      if (seats.every(id => block.free.has(id))) best = { code: block.code, seats, score };
    }
  }
  return best;
}

export function ticketLabels(layout: Layout, numbers: number[], capacity = 0) {
  if (!sectionLayout(layout)) return numbers.map(seatLabel).join(", ");
  const names = sections[layout];
  return names.flatMap((name, i) => {
    const ids = numbers.filter(n => (n - 1) % names.length === i);
    if (!ids.length) return [];
    if (layout === "admission" || layout === "grounds" || !reserved(layout, i)) return [name + " × " + ids.length];
    const {width,order,perTier} = bowlPlan(layout,capacity);
    const labels = new Map<number, string[]>();
    for (const id of ids) {
      const index = Math.floor((id - 1) / names.length);
      const group = Math.floor(index / width);
      const code = blockCode(i, order[group % order.length], perTier);
      const seat = rowLabel(Math.floor(group / order.length)) + (index % width + 1);
      labels.set(code, [...(labels.get(code) ?? []), seat]);
    }
    return Array.from(labels, ([code, seats]) => name + " " + code + " · " + seats.join(", "));
  }).join(" / ");
}

export function seatBand(map: SeatMap, id: number) {
  return map.pricing?.bands.find(b => id >= b.first && id <= b.last && (id - b.first) % b.stride === 0);
}

export function ticketSubtotalPaise(map: SeatMap, ids: number[], base: number) {
  return ids.reduce((sum, id) => sum + (seatBand(map, id)?.paise ?? Math.round(base * 100)), 0);
}

export function ticketSubtotal(map: SeatMap, ids: number[], base: number) {
  return ticketSubtotalPaise(map, ids, base) / 100;
}
