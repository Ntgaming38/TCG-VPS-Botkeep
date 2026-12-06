import { describe, expect, it } from "vitest";
import { allocateYen } from "../shared/comboSale";
import { calculateSaleAmounts, estimateSalePricing, getSaleCostBasis } from "../shared/salePricing";

const fees = { fee: 200, shippingFee: 300, otherCost: 100 };

describe("Dự tính giá bán và lợi nhuận", () => {
  it("tính giá vốn theo số lượng và trừ đủ các khoản phí", () => {
    const costBasis = getSaleCostBasis([{ buyPrice: "1200.00", quantity: 2 }]);
    expect(estimateSalePricing({ totalRevenue: 4000, ...fees }, costBasis)).toEqual({
      costBasis: 2400, totalFees: 600, breakEven: 3000, netRevenue: 3400, profit: 1000,
    });
    expect(estimateSalePricing({ totalRevenue: 2800, ...fees }, costBasis)?.profit).toBe(-200);
  });

  it("hiện giá hòa vốn trước khi nhập giá bán và bỏ trống số liệu khi thiếu giá vốn", () => {
    expect(estimateSalePricing({ totalRevenue: 0, ...fees }, 2400)).toMatchObject({
      breakEven: 3000, netRevenue: null, profit: null,
    });
    const incompleteCombo = getSaleCostBasis([{ buyPrice: 1200, quantity: 2 }, { buyPrice: undefined, quantity: 1 }]);
    expect(incompleteCombo).toBeNull();
    expect(estimateSalePricing({ totalRevenue: 4000, ...fees }, incompleteCombo)).toMatchObject({
      costBasis: null, breakEven: null, profit: null, netRevenue: 3400,
    });
  });

  it("giữ được giá vốn bằng 0 và làm tròn lên yen khi chi phí có phần lẻ", () => {
    expect(getSaleCostBasis([{ buyPrice: "0.00", quantity: 1 }])).toBe(0);
    expect(estimateSalePricing({ totalRevenue: 3001, ...fees }, 2400.25)).toMatchObject({
      breakEven: 3001, profit: 0.75,
    });
    const decimalCost = getSaleCostBasis([{ buyPrice: "0.07", quantity: 100 }]);
    expect(estimateSalePricing({ totalRevenue: 7, fee: 0, shippingFee: 0, otherCost: 0 }, decimalCost)).toMatchObject({
      breakEven: 7, profit: 0,
    });
  });

  it("tổng dự tính combo khớp với tổng lãi các dòng đã chia doanh thu và phí", () => {
    const quantities = [1, 2, 3];
    const unitPrices = [300, 450, 700];
    const totals = { totalRevenue: 5500, fee: 177, shippingFee: 829, otherCost: 13 };
    const [revenues, platformFees, shippingFees, otherCosts] = Object.values(totals).map(amount => allocateYen(amount, quantities));
    const costBasis = getSaleCostBasis(quantities.map((quantity, index) => ({ buyPrice: unitPrices[index], quantity })));
    const savedProfit = quantities.reduce((sum, quantity, index) => sum + calculateSaleAmounts({
      totalRevenue: revenues[index], fee: platformFees[index], shippingFee: shippingFees[index], otherCost: otherCosts[index],
    }, unitPrices[index] * quantity).profit, 0);
    expect(estimateSalePricing(totals, costBasis)).toMatchObject({ costBasis: 3300, breakEven: 4319, profit: savedProfit });
  });

  it("không dự tính khi số lượng hoặc phí không hợp lệ", () => {
    expect(getSaleCostBasis([{ buyPrice: 1200, quantity: 1.5 }])).toBeNull();
    expect(getSaleCostBasis([{ buyPrice: "NaN", quantity: 2 }])).toBeNull();
    expect(estimateSalePricing({ totalRevenue: 4000, ...fees, fee: -1 }, 2400)).toBeNull();
  });
});
