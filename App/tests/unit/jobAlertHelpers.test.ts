import { describe, expect, it } from 'vitest';

import { getAvailableJobAlertCategories, toggleSelectedCategory } from '@/utils/jobAlertHelpers';

describe('getAvailableJobAlertCategories', () => {
    it('removes empty categories, deduplicates, and sorts the results', () => {
        expect(
            getAvailableJobAlertCategories(['Technology', '', 'Healthcare', 'Technology', null]),
        ).toEqual(['Healthcare', 'Technology']);
    });

    it('returns an empty list when there are no usable categories', () => {
        expect(getAvailableJobAlertCategories([null, undefined, ''])).toEqual([]);
    });
});

describe('toggleSelectedCategory', () => {
    it('adds a category exactly once when it is not selected', () => {
        expect(toggleSelectedCategory(['Technology'], 'Healthcare')).toEqual([
            'Technology',
            'Healthcare',
        ]);
    });

    it('removes every matching selected entry', () => {
        expect(
            toggleSelectedCategory(['Technology', 'Healthcare', 'Technology'], 'Technology'),
        ).toEqual(['Healthcare']);
    });

    it('adds a category to an empty selection', () => {
        expect(toggleSelectedCategory([], 'Technology')).toEqual(['Technology']);
    });
});
