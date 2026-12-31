import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PriceInsights } from "@/lib/priceInsights";
import { formatEventDate, formatPrice } from "@/lib/format";

export default function PriceChart({ points }: Pick<PriceInsights, "points">) {
  const data = points.map(({ paise, occurredAt }, i) => ({
    paise, label: i === 0 ? "Before" : i === points.length - 1 ? "Now" : "#" + i,
    date: occurredAt ? formatEventDate(occurredAt) : "Before first change shown",
  }));
  return <div className="h-40 min-w-0">
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 10, bottom: 0, left: 0, right: 18 }}>
        <XAxis dataKey="label" interval="preserveStartEnd" fontSize={12} />
        <YAxis domain={["dataMin", "dataMax"]} hide />
        <Tooltip labelFormatter={(_, rows) => rows[0]?.payload.date}
          formatter={value => [formatPrice(Number(value) / 100), "Base"]}
          contentStyle={{ color: "#1e293b", borderRadius: 10, fontSize: 12 }} />
        <Line type="stepAfter" dataKey="paise" stroke="#818cf8" strokeWidth={3}
          dot={{ r: 3 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  </div>;
}
