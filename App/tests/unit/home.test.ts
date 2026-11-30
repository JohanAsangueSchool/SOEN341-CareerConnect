import { describe, expect, it } from 'vitest';

import { daysUntil, deadlineLabel } from '@/utils/home';

describe('daysUntil', () => {
    it('counts whole days between two dates', () => {
        expect(daysUntil('2026-12-05', '2026-11-30')).toBe(5);
        expect(daysUntil('2026-11-30', '2026-11-30')).toBe(0);
    });
});

describe('deadlineLabel', () => {
    it('says Today for a deadline today', () => {
        expect(deadlineLabel('2026-11-30', '2026-11-30')).toBe('Today');
    });

    it('says Tomorrow for a deadline the next day', () => {
        expect(deadlineLabel('2026-12-01', '2026-11-30')).toBe('Tomorrow');
    });

    it('shows the date for a later deadline', () => {
        expect(deadlineLabel('2026-12-10', '2026-11-30')).toBe('Dec 10, 2026');
    });
});
