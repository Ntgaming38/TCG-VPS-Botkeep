export type StockMovement = {
  id: number;
  kind: "purchase" | "sale";
  date: Date;
  quantity: number;
};

export function productStockHistory(currentQuantity: number, movements: StockMovement[]) {
  const ordered = [...movements].sort((a, b) =>
    a.date.getTime() - b.date.getTime() ||
    (a.kind === b.kind ? a.id - b.id : a.kind === "purchase" ? -1 : 1));
  let balance = 0;
  const rows = ordered.map(movement => {
    const change = movement.kind === "purchase" ? movement.quantity : -movement.quantity;
    balance += change;
    return { ...movement, change, balance };
  });
  return { currentQuantity, difference: currentQuantity - balance, rows: rows.reverse() };
}
