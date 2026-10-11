import React, { createContext, useContext, useState, useEffect } from "react";
import { apiClient } from "../api/client.js";

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: string;
  phone?: string;
  isVerified?: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (token: string, refreshToken: string, user: User) => void;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    try {
      const storedToken = localStorage.getItem("medicare_access_token");
      const storedUser = localStorage.getItem("medicare_user");
      if (storedToken && storedUser) {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
      }
    } catch {
      localStorage.removeItem("medicare_access_token");
      localStorage.removeItem("medicare_user");
    } finally {
      setIsLoading(false);
    }

    const handleAutoLogout = () => {
      setUser(null);
      setToken(null);
    };

    window.addEventListener("medicare:auth:logout", handleAutoLogout);
    return () => window.removeEventListener("medicare:auth:logout", handleAutoLogout);
  }, []);

  const login = (accessToken: string, refreshToken: string, userData: User) => {
    localStorage.setItem("medicare_access_token", accessToken);
    localStorage.setItem("medicare_refresh_token", refreshToken);
    localStorage.setItem("medicare_user", JSON.stringify(userData));
    setToken(accessToken);
    setUser(userData);
  };

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem("medicare_refresh_token");
      if (refreshToken) {
        await apiClient.post("/auth/logout", { refreshToken });
      }
    } catch {
      // Ignore network errors on logout
    } finally {
      localStorage.removeItem("medicare_access_token");
      localStorage.removeItem("medicare_refresh_token");
      localStorage.removeItem("medicare_user");
      setUser(null);
      setToken(null);
    }
  };

  const updateUser = (updatedUser: User) => {
    localStorage.setItem("medicare_user", JSON.stringify(updatedUser));
    setUser(updatedUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        login,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
