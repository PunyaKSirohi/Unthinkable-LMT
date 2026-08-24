import React, { createContext, useContext, useState, useEffect } from 'react';
import type { User, Role, ApiError } from '../api/types';
import { api } from '../api/client';

interface AuthContextType {
  user: User | null;
  role: Role | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string, phone: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  switchUserFast: (email: string, password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('lmd_user');
    if (saved) {
      try { return JSON.parse(saved); } catch { return null; }
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshUser = async () => {
    if (!api.getAccessToken()) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const res = await api.getMe();
      setUser(res.user);
      localStorage.setItem('lmd_user', JSON.stringify(res.user));
    } catch {
      setUser(null);
      api.clearTokens();
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { void refreshUser(); }, []);

  const login = async (email: string, password: string): Promise<User> => {
    setIsLoading(true);
    try {
      const res = await api.login({ email, password });
      setUser(res.user);
      return res.user;
    } catch (error) {
      setUser(null);
      throw error; // Bubble up to UI
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (name: string, email: string, password: string, phone: string): Promise<User> => {
    setIsLoading(true);
    try {
      await api.register({ name, email, password, phone });
      const loginRes = await api.login({ email, password });
      setUser(loginRes.user);
      return loginRes.user;
    } catch (error) {
      setUser(null);
      throw error; // Bubble up to UI
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try { await api.logout(); } finally {
      setUser(null);
      setIsLoading(false);
    }
  };

  const switchUserFast = async (email: string, password: string) => {
    await login(email, password);
  };

  const role = user ? user.role : null;
  const isAuthenticated = !!user;

  return (
    <AuthContext.Provider value={{ user, role, isAuthenticated, isLoading, login, register, logout, refreshUser, switchUserFast }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};