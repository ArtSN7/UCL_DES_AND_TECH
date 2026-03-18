import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import NotificationsPage from "@/pages/NotificationsPage";

const getNotificationsMock = vi.fn();
const markNotificationReadByIdMock = vi.fn();
const markAllNotificationsReadMock = vi.fn();
const getNotificationUnreadCountMock = vi.fn();

vi.mock("@/lib/budgetStore", () => ({
  getNotifications: (...args: unknown[]) => getNotificationsMock(...args),
  markNotificationReadById: (...args: unknown[]) => markNotificationReadByIdMock(...args),
  markAllNotificationsRead: (...args: unknown[]) => markAllNotificationsReadMock(...args),
  getNotificationUnreadCount: (...args: unknown[]) => getNotificationUnreadCountMock(...args),
}));

vi.mock("@/lib/apiClient", () => ({
  isApiClientError: () => false,
}));

vi.mock("@/hooks/use-toast", () => ({
  toast: vi.fn(),
}));

describe("NotificationsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getNotificationUnreadCountMock.mockResolvedValue({ unreadCount: 0 });
  });

  it("loads notifications and marks a single item as read", async () => {
    getNotificationsMock.mockResolvedValue({
      items: [
        {
          id: "n1",
          type: "safety_state_transition",
          title: "Safety state changed",
          message: "Moved from GREEN to YELLOW",
          payload: null,
          isRead: false,
          createdAt: "2026-03-18T09:00:00Z",
          readAt: null,
        },
      ],
      total: 1,
      limit: 100,
      offset: 0,
    });
    markNotificationReadByIdMock.mockResolvedValue({
      id: "n1",
      isRead: true,
      readAt: "2026-03-18T09:05:00Z",
    });

    render(
      <MemoryRouter initialEntries={["/notifications"]}>
        <NotificationsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText("Safety state changed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mark Read" }));

    await waitFor(() => {
      expect(markNotificationReadByIdMock).toHaveBeenCalledWith("n1");
    });
  });

  it("supports unread filter and mark-all action", async () => {
    getNotificationsMock
      .mockResolvedValueOnce({
        items: [
          {
            id: "n1",
            type: "safety_state_transition",
            title: "Unread one",
            message: "First",
            payload: null,
            isRead: false,
            createdAt: "2026-03-18T09:00:00Z",
            readAt: null,
          },
          {
            id: "n2",
            type: "safety_state_transition",
            title: "Read one",
            message: "Second",
            payload: null,
            isRead: true,
            createdAt: "2026-03-18T08:00:00Z",
            readAt: "2026-03-18T08:05:00Z",
          },
        ],
        total: 2,
        limit: 100,
        offset: 0,
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: "n1",
            type: "safety_state_transition",
            title: "Unread one",
            message: "First",
            payload: null,
            isRead: false,
            createdAt: "2026-03-18T09:00:00Z",
            readAt: null,
          },
        ],
        total: 1,
        limit: 100,
        offset: 0,
      });
    markAllNotificationsReadMock.mockResolvedValue({ markedCount: 1 });

    render(
      <MemoryRouter initialEntries={["/notifications"]}>
        <NotificationsPage />
      </MemoryRouter>
    );

    await screen.findByText("Unread one");
    fireEvent.click(screen.getByRole("switch"));

    await waitFor(() => {
      expect(getNotificationsMock).toHaveBeenLastCalledWith({ limit: 100, offset: 0, unreadOnly: true });
    });

    fireEvent.click(screen.getByRole("button", { name: "Mark All Read" }));
    await waitFor(() => {
      expect(markAllNotificationsReadMock).toHaveBeenCalledTimes(1);
    });
  });
});
