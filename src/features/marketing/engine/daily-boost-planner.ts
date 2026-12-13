import { canBoost, PILOT_MINIMUM_LKR, type ChannelId } from "@/features/marketing/engine/topsis";

export function scheduleSpend(monthlyLkr: number, days: number, sessions: number, offset = 0) {
  if (
    !Number.isSafeInteger(monthlyLkr) ||
    monthlyLkr < 0 ||
    ![28, 29, 30, 31].includes(days) ||
    !Number.isInteger(sessions) ||
    sessions < 0 ||
    sessions > days ||
    (monthlyLkr > 0 && (!sessions || sessions > monthlyLkr)) ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset >= days
  ) {
    throw new RangeError("Invalid boost schedule");
  }
  const daily = Array.from({ length: days }, (_, i) => ({ day: i + 1, amount: 0 }));
  for (let i = 0; monthlyLkr > 0 && i < sessions; i++) {
    daily[(Math.floor((i * days) / sessions) + offset) % days].amount =
      Math.floor(monthlyLkr / sessions) + Number(i < monthlyLkr % sessions);
  }
  const weeks = Array.from({ length: Math.ceil(days / 7) }, (_, i) => {
    const slice = daily.slice(i * 7, i * 7 + 7);
    return {
      week: i + 1,
      startDay: slice[0].day,
      endDay: slice.at(-1)!.day,
      amount: slice.reduce((total, day) => total + day.amount, 0),
    };
  });
  return { daily, weeks };
}

export function planBoosting(
  monthly: number,
  reservePercent: number,
  months: number,
  ranked: { channelId: ChannelId; score: number }[],
  days = 30,
) {
  const initialReserve = Math.floor((monthly * reservePercent) / 100);
  const creative = Math.floor(monthly * 0.15);
  const pool = monthly - initialReserve - creative;
  const active = ranked
    .filter((row) => canBoost(row.channelId))
    .slice(0, Math.floor(pool / PILOT_MINIMUM_LKR));
  const paid = active.length ? pool : 0;
  const remaining = paid - active.length * PILOT_MINIMUM_LKR;
  const weights = active.map(({ score }) => Math.max(0.01, score));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const shares = weights.map((weight) => (remaining * weight) / weightSum);
  const leftovers = remaining - shares.reduce((sum, share) => sum + Math.floor(share), 0);
  const remainderOrder = shares
    .map((share, index) => ({ index, fraction: share % 1 }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index)
    .slice(0, leftovers);
  const channels = ranked.map(({ channelId }) => {
    const index = active.findIndex((row) => row.channelId === channelId);
    const monthlyLkr =
      index < 0
        ? 0
        : PILOT_MINIMUM_LKR +
          Math.floor(shares[index]) +
          Number(remainderOrder.some((row) => row.index === index));
    const sessions = monthlyLkr
      ? Math.min(
          channelId === "google_ads" ? days : 12,
          Math.max(1, Math.floor(monthlyLkr / (channelId === "google_ads" ? 500 : 1000))),
        )
      : 0;
    return {
      channelId,
      mode: monthlyLkr
        ? ("paid" as const)
        : channelId === "google_ads"
          ? ("deferred" as const)
          : ("organic" as const),
      monthlyLkr,
      percentage: monthly ? (monthlyLkr / monthly) * 100 : 0,
      sessions,
      averageDaily: sessions ? Math.round(monthlyLkr / sessions) : 0,
      ...scheduleSpend(monthlyLkr, days, sessions, Math.max(0, index)),
    };
  });
  return {
    monthly,
    paid,
    creative,
    reserve: initialReserve + pool - paid,
    initialReserve,
    uncommitted: pool - paid,
    months,
    total: monthly * months,
    days,
    channels,
    amountType: "suggested" as const,
    actualSpend: "not_connected" as const,
    assumption:
      "Illustrative planning month. We set aside 15% for creative work, apply your reserve, then fund the highest-ranked paid options that can support a LKR 5,000 pilot. Unallocated money stays in reserve. Pilot and session thresholds are planning assumptions.",
  };
}
