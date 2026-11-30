import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { announceBrowserSessionReset, clearBrowserAccountCache, recordBrowserAccount } from "@/lib/browserAccountData";
import { TRPCClientError } from "@trpc/client";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useLocation } from "wouter";

type UseAuthOptions = {
  redirectOnUnauthenticated?: boolean;
  redirectPath?: string;
};

export function useAuth(options?: UseAuthOptions) {
  // Login is started via startLogin() in the effect below, only when we actually
  // navigate — never during render. startLogin() mints a one-time nonce + writes
  // the state cookie, so calling it per render would overwrite the cookie and
  // desync it from an in-flight login's `state`.
  const { redirectOnUnauthenticated = false, redirectPath } = options ?? {};
  const utils = trpc.useUtils();
  const [, setLocation] = useLocation();

  const meQuery = trpc.auth.me.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: true,
  });

  const accountId = meQuery.data?.id;
  const initialAccount = useRef<number | undefined>(undefined);
  const accountChanged = initialAccount.current !== undefined && accountId !== undefined && initialAccount.current !== accountId;

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => {
      utils.auth.me.setData(undefined, null);
    },
  });

  const logout = useCallback(async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch (error: unknown) {
      if (
        error instanceof TRPCClientError &&
        error.data?.code === "UNAUTHORIZED"
      ) {
        return;
      }
      throw error;
    } finally {
      // Clear the Preview auto-login token mirrored into sessionStorage, so
      // header-based sessions (Safari ITP / WebView) are logged out too. The
      // backend cookie is cleared by the logout mutation.
      try {
        sessionStorage.removeItem("manus-cookie");
      } catch {}
      if (accountId !== undefined) clearBrowserAccountCache(accountId);
      announceBrowserSessionReset();
      await utils.auth.me.cancel();
      utils.auth.me.setData(undefined, null);
      // Sau khi đăng xuất, quay về màn hình đầu tiên (Welcome)
      setLocation("/");
      window.location.href = "/";
    }
  }, [accountId, logoutMutation, utils, setLocation]);

  useEffect(() => {
    if (accountId === undefined || meQuery.error || logoutMutation.isPending) return;
    if (accountChanged) {
      // Discard the in-memory query cache from the previous session.
      window.location.reload();
      return;
    }
    initialAccount.current = accountId;
    recordBrowserAccount(accountId);
  }, [accountChanged, accountId, logoutMutation.isPending, meQuery.error]);

  const state = useMemo(() => {
    return {
      user: meQuery.data ?? null,
      loading: meQuery.isLoading || logoutMutation.isPending || accountChanged,
      error: meQuery.error ?? logoutMutation.error ?? null,
      isAuthenticated: Boolean(meQuery.data),
    };
  }, [
    accountChanged,
    meQuery.data,
    meQuery.error,
    meQuery.isLoading,
    logoutMutation.error,
    logoutMutation.isPending,
  ]);

  useEffect(() => {
    if (!redirectOnUnauthenticated) return;
    if (meQuery.isLoading || logoutMutation.isPending) return;
    if (state.user) return;
    if (typeof window === "undefined") return;
    if (redirectPath && window.location.pathname === redirectPath) return;

    // Navigate at this moment only. startLogin() mints the nonce + cookie itself.
    if (redirectPath) {
      window.location.href = redirectPath;
    } else {
      startLogin();
    }
  }, [
    redirectOnUnauthenticated,
    redirectPath,
    logoutMutation.isPending,
    meQuery.isLoading,
    state.user,
  ]);

  return {
    ...state,
    refresh: () => meQuery.refetch(),
    logout,
  };
}
