import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import AppShell from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationReadById,
} from "@/lib/budgetStore";
import { isApiClientError } from "@/lib/apiClient";
import type { NotificationItem } from "@/lib/types";
import { toast } from "@/hooks/use-toast";

const NotificationsPage = () => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const response = await getNotifications({ limit: 100, offset: 0, unreadOnly });
      setItems(response.items);
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Notifications failed", description: error.message });
      } else {
        toast({ title: "Notifications failed", description: "Unable to load notifications." });
      }
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    setLoading(true);
    void loadNotifications();
  }, [loadNotifications]);

  const markOneAsRead = async (notificationId: string) => {
    try {
      await markNotificationReadById(notificationId);
      setItems((prev) =>
        prev.map((item) => (item.id === notificationId ? { ...item, isRead: true, readAt: new Date().toISOString() } : item))
      );
      window.dispatchEvent(new Event("notifications-updated"));
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Update failed", description: error.message });
      } else {
        toast({ title: "Update failed", description: "Unable to mark notification as read." });
      }
    }
  };

  const markAllAsRead = async () => {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((item) => ({ ...item, isRead: true, readAt: item.readAt ?? new Date().toISOString() })));
      window.dispatchEvent(new Event("notifications-updated"));
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Update failed", description: error.message });
      } else {
        toast({ title: "Update failed", description: "Unable to mark all as read." });
      }
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <AppShell title="Notifications">
      <div className="px-6 py-4 flex flex-col gap-4">
        <div className="rounded-2xl bg-muted/30 p-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-foreground">Unread Only</p>
            <p className="text-xs text-muted-foreground">Filter to show unread alerts</p>
          </div>
          <Switch checked={unreadOnly} onCheckedChange={setUnreadOnly} />
        </div>

        <Button
          variant="secondary"
          className="h-10"
          onClick={markAllAsRead}
          disabled={markingAll || items.every((item) => item.isRead)}
        >
          <CheckCheck className="h-4 w-4 mr-2" />
          {markingAll ? "Marking..." : "Mark All Read"}
        </Button>

        {loading ? (
          <div className="text-sm text-muted-foreground">Loading notifications...</div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-muted/20 border border-border/50 p-8 text-center">
            <Bell className="mx-auto h-5 w-5 text-muted-foreground mb-2" />
            <p className="text-sm text-muted-foreground">No notifications yet.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {items.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 ${
                  item.isRead ? "bg-muted/20 border-border/40" : "bg-warning/5 border-warning/40"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{item.title}</p>
                    <p className="text-sm text-muted-foreground mt-1">{item.message}</p>
                    <p className="text-xs text-muted-foreground mt-2">
                      {new Date(item.createdAt).toLocaleString("en-GB")}
                    </p>
                  </div>
                  {!item.isRead && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => markOneAsRead(item.id)}
                      className="shrink-0"
                    >
                      Mark Read
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
};

export default NotificationsPage;
