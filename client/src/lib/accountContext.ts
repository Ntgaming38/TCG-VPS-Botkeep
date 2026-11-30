import { createContext, useContext } from "react";

export const AccountContext = createContext<number | null>(null);

export function useAccountId(): number {
  const accountId = useContext(AccountContext);
  if (accountId === null) throw new Error("An authenticated account is required.");
  return accountId;
}
