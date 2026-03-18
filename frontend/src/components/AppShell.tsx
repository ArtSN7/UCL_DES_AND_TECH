import { ReactNode, useCallback, useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, PlusCircle, BarChart3, User, Bell } from 'lucide-react';
import { getNotificationUnreadCount } from '@/lib/budgetStore';
import { isApiClientError } from '@/lib/apiClient';

interface AppShellProps {
  children: ReactNode;
  title?: string;
  showNav?: boolean;
  topRight?: ReactNode;
}

const AppShell = ({ children, title, showNav = true, topRight }: AppShellProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const result = await getNotificationUnreadCount();
      setUnreadNotifications(result.unreadCount);
    } catch (error) {
      if (isApiClientError(error) && error.code === 'AUTH_INVALID') {
        setUnreadNotifications(0);
        return;
      }
      // Silently ignore transient failures for this badge.
    }
  }, []);

  useEffect(() => {
    if (!showNav) return;
    void refreshUnreadCount();
    const handleUpdated = () => {
      void refreshUnreadCount();
    };
    window.addEventListener('notifications-updated', handleUpdated);
    const timer = setInterval(() => {
      void refreshUnreadCount();
    }, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('notifications-updated', handleUpdated);
    };
  }, [location.pathname, refreshUnreadCount, showNav]);

  const navItems = [
    { path: '/dashboard', icon: Home, label: 'Home' },
    { path: '/log', icon: PlusCircle, label: 'Log' },
    { path: '/stats', icon: BarChart3, label: 'Stats' },
    { path: '/notifications', icon: Bell, label: 'Alerts' },
    { path: '/profile', icon: User, label: 'Profile' },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto relative">
      {title && (
        <header className="sticky top-0 z-40 flex items-center justify-between px-6 py-5">
          <h1 className="text-lg font-semibold tracking-tight text-foreground">{title}</h1>
          {topRight}
        </header>
      )}

      <main className="flex-1 overflow-y-auto pb-24">
        {children}
      </main>

      {showNav && (
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-50 px-4 pb-4">
          <div className="glass-card flex items-center justify-around py-3 px-2">
            {navItems.map(item => {
              const isActive = location.pathname === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={`flex flex-col items-center gap-1.5 px-4 py-1.5 rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'text-primary'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <span className="relative">
                    <item.icon className={`h-5 w-5 ${isActive ? 'stroke-[2.5]' : ''}`} />
                    {item.path === '/notifications' && unreadNotifications > 0 && (
                      <span className="absolute -top-2 -right-2 min-w-[16px] h-4 rounded-full bg-destructive text-[9px] px-1 leading-4 text-destructive-foreground text-center font-semibold">
                        {unreadNotifications > 99 ? '99+' : unreadNotifications}
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] font-medium tracking-wide">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
};

export default AppShell;
