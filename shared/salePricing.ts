export type SalePricing = {
  totalRevenue: number;
  fee: number;
  shippingFee: number;
  otherCost: number;
};

export function calculateSaleAmounts(pricing: SalePricing, costBasis: number) {
  const totalFees = pricing.fee + pricing.shippingFee + pricing.otherCost;
  const netRevenue = pricing.totalRevenue - totalFees;
  return { totalFees, netRevenue, profit: netRevenue - costBasis };
}

export function getSaleCostBasis(items: ReadonlyArray<{
  buyPrice: string | number | null | undefined;
  quantity: number;
}>): number | null {
  if (items.length === 0) return null;
  let total = 0;
  for (const { buyPrice, quantity } of items) {
    const unitCost = Number(buyPrice);
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isFinite(unitCost) || unitCost < 0) return null;
    total += unitCost * quantity;
  }
  return Number.isFinite(total) ? total : null;
}

function roundToTwoDecimals(amount: number) {
  const rounded = Number(amount.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function estimateSalePricing(pricing: SalePricing, costBasis: number | null) {
  if (!Object.values(pricing).every(value => Number.isFinite(value) && value >= 0)) return null;
  const { totalFees, netRevenue, profit } = calculateSaleAmounts(pricing, costBasis ?? 0);
  const breakEvenTotal = costBasis === null ? null : costBasis + totalFees;
  if (![totalFees, netRevenue, profit, breakEvenTotal ?? 0].every(Number.isFinite)) return null;

  const hasSalePrice = pricing.totalRevenue > 0;
  return {
    costBasis: costBasis === null ? null : roundToTwoDecimals(costBasis),
    totalFees: roundToTwoDecimals(totalFees),
    breakEven: breakEvenTotal === null ? null : Math.ceil(roundToTwoDecimals(breakEvenTotal)),
    netRevenue: hasSalePrice ? roundToTwoDecimals(netRevenue) : null,
    profit: hasSalePrice && costBasis !== null ? roundToTwoDecimals(profit) : null,
  };
}
