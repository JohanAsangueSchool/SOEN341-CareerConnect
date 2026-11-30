import { describe, expect, it } from 'vitest';

import {
    getToggledReadAt,
    markAllNotificationsAsRead,
    updateNotificationReadAt,
} from '@/utils/notificationHelpers';

const notifications = [
    { id: 'unread', title: 'Unread item', read_at: null },
    { id: 'read', title: 'Read item', read_at: '2026-11-29T10:00:00.000Z' },
];

describe('notification read helpers', () => {
    it('sets an unread notification to the supplied timestamp', () => {
        expect(getToggledReadAt(null, '2026-11-30T12:00:00.000Z')).toBe('2026-11-30T12:00:00.000Z');

        expect(
            updateNotificationReadAt(
                notifications,
                'unread',
                getToggledReadAt(null, '2026-11-30T12:00:00.000Z'),
            ),
        ).toEqual([{ ...notifications[0], read_at: '2026-11-30T12:00:00.000Z' }, notifications[1]]);
    });

    it('clears the timestamp when toggling a read notification to unread', () => {
        expect(getToggledReadAt(notifications[1].read_at)).toBeNull();
        expect(updateNotificationReadAt(notifications, 'read', null)).toEqual([
            notifications[0],
            { ...notifications[1], read_at: null },
        ]);
    });

    it('marks unread notifications as read and preserves existing timestamps', () => {
        expect(markAllNotificationsAsRead(notifications, '2026-11-30T12:00:00.000Z')).toEqual([
            { ...notifications[0], read_at: '2026-11-30T12:00:00.000Z' },
            notifications[1],
        ]);
    });

    it('handles empty notification arrays', () => {
        expect(updateNotificationReadAt([], 'missing', null)).toEqual([]);
        expect(markAllNotificationsAsRead([], '2026-11-30T12:00:00.000Z')).toEqual([]);
    });
});
