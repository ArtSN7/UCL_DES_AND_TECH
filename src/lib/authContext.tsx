import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface User {
  email: string;
  name: string;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (email: string, password: string, name: string) => Promise<{ error?: string }>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

const AUTH_KEY = 'funfund_auth';
const USERS_KEY = 'funfund_users';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem(AUTH_KEY);
    if (stored) {
      try { setUser(JSON.parse(stored)); } catch {}
    }
    setIsLoading(false);
  }, []);

  const getUsers = (): Record<string, { password: string; name: string }> => {
    try {
      return JSON.parse(localStorage.getItem(USERS_KEY) || '{}');
    } catch { return {}; }
  };

  const signIn = async (email: string, password: string) => {
    const users = getUsers();
    const entry = users[email.toLowerCase()];
    if (!entry || entry.password !== password) {
      return { error: 'Invalid email or password' };
    }
    const u = { email: email.toLowerCase(), name: entry.name };
    setUser(u);
    localStorage.setItem(AUTH_KEY, JSON.stringify(u));
    return {};
  };

  const signUp = async (email: string, password: string, name: string) => {
    const users = getUsers();
    const key = email.toLowerCase();
    if (users[key]) {
      return { error: 'Account already exists' };
    }
    users[key] = { password, name };
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    const u = { email: key, name };
    setUser(u);
    localStorage.setItem(AUTH_KEY, JSON.stringify(u));
    return {};
  };

  const signOut = () => {
    setUser(null);
    localStorage.removeItem(AUTH_KEY);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
