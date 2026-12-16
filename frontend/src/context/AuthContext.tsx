import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { TOKEN_KEYS } from "../api/client";
import { authApi } from "../api/services";
import type { User } from "../types";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  isCustomer: boolean;
  login: (username: string, password: string) => Promise<User>;
  register: (payload: {
    username: string;
    email: string;
    password: string;
    password_confirm: string;
    first_name?: string;
    last_name?: string;
    phone?: string;
    address?: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(() => {
    try {
      const cached = localStorage.getItem(TOKEN_KEYS.USER);
      return cached ? (JSON.parse(cached) as User) : null;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(localStorage.getItem(TOKEN_KEYS.ACCESS)));

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEYS.ACCESS);
    localStorage.removeItem(TOKEN_KEYS.REFRESH);
    localStorage.removeItem(TOKEN_KEYS.USER);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEYS.ACCESS);
    if (!token) {
      setIsLoading(false);
      return;
    }
    try {
      const profile = await authApi.getProfile();
      setUser(profile);
      localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(profile));
    } catch {
      clearSession();
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const handleExpired = () => clearSession();
    window.addEventListener("auth:expired", handleExpired);
    return () => window.removeEventListener("auth:expired", handleExpired);
  }, [clearSession]);

  const login = async (username: string, password: string): Promise<User> => {
    const res = await authApi.login({ username, password });
    localStorage.setItem(TOKEN_KEYS.ACCESS, res.access);
    localStorage.setItem(TOKEN_KEYS.REFRESH, res.refresh);
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(res.user));
    queryClient.clear();
    setUser(res.user);
    return res.user;
  };

  const register = async (payload: {
    username: string;
    email: string;
    password: string;
    password_confirm: string;
    first_name?: string;
    last_name?: string;
    phone?: string;
    address?: string;
  }): Promise<User> => {
    const res = await authApi.register(payload);
    localStorage.setItem(TOKEN_KEYS.ACCESS, res.access);
    localStorage.setItem(TOKEN_KEYS.REFRESH, res.refresh);
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(res.user));
    queryClient.clear();
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    const refresh = localStorage.getItem(TOKEN_KEYS.REFRESH);
    try {
      if (localStorage.getItem(TOKEN_KEYS.ACCESS)) {
        await authApi.logout(refresh);
      }
    } catch {
      // Clear local session regardless of network failure
    } finally {
      clearSession();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === "ADMIN",
        isStaff: user?.role === "STAFF",
        isCustomer: user?.role === "CUSTOMER",
        login,
        register,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}
