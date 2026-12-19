"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { authApi } from "@/lib/api";
import type { AuthResponse, UserResponse } from "@/lib/types";

const TOKEN_STORAGE_KEY = "bookit.accessToken";

interface AuthContextValue {
  user: UserResponse | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserResponse>;
  register: (name: string, email: string, password: string) => Promise<UserResponse>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const emptySubscribe = () => () => {};

export function AuthProvider({ children }: { children: ReactNode }) {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [user, setUser] = useState<UserResponse | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const persistSession = useCallback((auth: AuthResponse) => {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, auth.accessToken);
    setToken(auth.accessToken);
    setUser(auth.user);
    return auth.user;
  }, []);

  const logout = useCallback(() => {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const savedToken = window.localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!savedToken) {
        if (active) {
          setLoading(false);
        }
        return;
      }

      try {
        const currentUser = await authApi.me(savedToken);
        if (active) {
          setToken(savedToken);
          setUser(currentUser);
        }
      } catch {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const auth = await authApi.login({ email, password });
      return persistSession(auth);
    },
    [persistSession]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const auth = await authApi.register({ name, email, password });
      return persistSession(auth);
    },
    [persistSession]
  );

  const value = useMemo(
    () => ({ user, token, loading: !hydrated || loading, login, register, logout }),
    [user, token, hydrated, loading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
