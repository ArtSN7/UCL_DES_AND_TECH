import { Navigate } from 'react-router-dom';
import { useAuth } from '@/lib/authContext';
import { ReactNode } from 'react';

const RequireAuth = ({ children }: { children: ReactNode }) => {
  const { user, isLoading } = useAuth();

  if (isLoading) return null;
  if (!user) return <Navigate to="/auth" replace />;

  return <>{children}</>;
};

export default RequireAuth;
