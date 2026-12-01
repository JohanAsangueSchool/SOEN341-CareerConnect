type NotificationReadState = {
    id: string;
    read_at: string | null;
};

export function getToggledReadAt(readAt: string | null, now?: string) {
    if (readAt) return null;

    return now ?? new Date().toISOString();
}

export function updateNotificationReadAt<T extends NotificationReadState>(
    notifications: T[],
    notificationId: string,
    readAt: string | null,
) {
    return notifications.map((notification) =>
        notification.id === notificationId ? { ...notification, read_at: readAt } : notification,
    );
}

export function markAllNotificationsAsRead<T extends NotificationReadState>(
    notifications: T[],
    readAt: string,
) {
    return notifications.map((notification) => ({
        ...notification,
        read_at: notification.read_at ?? readAt,
    }));
}
