export function getAvailableJobAlertCategories(
    categories: (string | null | undefined)[],
): string[] {
    return [...new Set(categories.filter((category): category is string => !!category))].sort();
}

export function toggleSelectedCategory(selectedCategories: string[], category: string): string[] {
    return selectedCategories.includes(category)
        ? selectedCategories.filter((selectedCategory) => selectedCategory !== category)
        : [...selectedCategories, category];
}
