import i18n from 'i18next';
import { findKitType, isBuiltInGenre } from '@/core/kits/kits';
import type { KitTypeText } from '@/core/kits/kitTypes';

/**
 * Kit texts are looked up by keys built from kit data (`kitTypes.<kit>.<type>` ...), which the
 * typed `t()` cannot check statically; a unit test checks that every kit key has a text.
 */
const tx = (key: string): string => (i18n.t as unknown as (key: string) => string)(key);

export const kitName = (kitId: string) => tx(`kits.${kitId}`);
export const kitCategoryName = (category: string) => tx(`kitCategories.${category}`);
export const kitTypeName = (kitId: string, key: string) => tx(`kitTypes.${kitId}.${key}`);

/** Localized texts to copy a kit type into the project. */
export function kitTypeText(kitId: string, key: string): KitTypeText {
  const kitType = findKitType(kitId, key);
  return {
    name: kitTypeName(kitId, key),
    category: kitType ? kitCategoryName(kitType.category) : '',
    description: '',
    fieldLabel: (fieldKey) => tx(`kitFields.${fieldKey}`),
    optionLabel: (option) => tx(`kitOptions.${option}`),
  };
}

/** Built-in genres are translated; a user's own genre is shown as written. */
export const genreLabel = (genre: string) => (isBuiltInGenre(genre) ? tx(`genres.${genre}`) : genre);

/** Built-in modes ("fps.bombDefusal") are translated; others are shown as written. */
export const modeLabel = (mode: string) => (i18n.exists(`gameModes.${mode}`) ? tx(`gameModes.${mode}`) : mode);
