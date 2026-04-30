import { createContext, useContext, ReactNode, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { setAuthTokenGetter, useGetCurrentUser, useLogin, useRegister, getGetCurrentUserQueryKey, User, LoginInput, RegisterInput, AuthResponse } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("auth_token"));
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  useEffect(() => {
    setAuthTokenGetter(() => token);
    if (token) {
      localStorage.setItem("auth_token", token);
    } else {
      localStorage.removeItem("auth_token");
    }
  }, [token]);

  const { data: user, isLoading: isUserLoading } = useGetCurrentUser({
    query: {
      enabled: !!token,
      retry: false,
      queryKey: getGetCurrentUserQueryKey(),
    },
  });

  // If the user fetch fails (e.g. 401), we should clear the token
  useEffect(() => {
    if (token && !isUserLoading && user === undefined) {
      // Assuming a query error would result in data being undefined, though we could check error directly.
      // Actually we'll handle 401s in custom-fetch or components. 
    }
  }, [token, isUserLoading, user]);

  const loginMutation = useLogin();
  const registerMutation = useRegister();

  const login = async (input: LoginInput) => {
    const res = await loginMutation.mutateAsync({ data: input });
    setToken(res.token);
    queryClient.setQueryData(["/api/auth/me"], res.user);
  };

  const registerFn = async (input: RegisterInput) => {
    const res = await registerMutation.mutateAsync({ data: input });
    setToken(res.token);
    queryClient.setQueryData(["/api/auth/me"], res.user);
  };

  const logout = () => {
    setToken(null);
    queryClient.clear();
    setLocation("/login");
  };

  const value = {
    user: user || null,
    token,
    login,
    register: registerFn,
    logout,
    isLoading: !!token && isUserLoading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && !user) {
      setLocation("/login");
    }
  }, [user, isLoading, setLocation]);

  if (isLoading) {
    return <div className="flex h-screen w-full items-center justify-center">Loading...</div>;
  }

  if (!user) {
    return null;
  }

  return <>{children}</>;
}
