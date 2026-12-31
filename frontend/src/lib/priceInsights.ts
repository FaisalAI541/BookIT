export type PriceInsights = {
  currentPaise: number;
  averagePaise: number;
  lowestPaise: number;
  suggestedPaise: number | null;
  points: { paise: number; occurredAt: string | null }[];
};

export function priceComparison(history: PriceInsights, currentPaise: number) {
  if (history.currentPaise !== currentPaise || history.points.at(-1)?.paise !== currentPaise) return null;
  const previous = history.points.at(-2);
  return {
    lastChange: previous ? currentPaise - previous.paise : null,
    difference: currentPaise - history.averagePaise,
  };
}
