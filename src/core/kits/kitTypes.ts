import { createObjectType } from '@/core/model/objectTypes';
import { createId, type IdGenerator } from '@/core/model/project';
import type { ObjectType, Project } from '@/core/model/schema';
import { findKitType, kitSource, type KitType } from './kits';

/** Display texts for copying a kit type into a project (the UI supplies them, localized). */
export interface KitTypeText {
  name: string;
  category: string;
  description: string;
  fieldLabel: (key: string) => string;
  optionLabel: (key: string) => string;
}

/**
 * A project type made from a kit template. Names, categories, field labels and select
 * options are copied as text in the current UI language: from then on they are the
 * project's own data and can be edited (like default object names).
 */
export function objectTypeFromKit(kitId: string, kitType: KitType, text: KitTypeText, newId: IdGenerator = createId): ObjectType {
  return createObjectType(
    {
      name: text.name,
      category: text.category,
      shape: kitType.shape,
      icon: kitType.icon,
      color: kitType.color,
      description: text.description,
      width: kitType.width,
      height: kitType.height,
      fields: (kitType.fields ?? []).map((field) => {
        const options = (field.options ?? []).map(text.optionLabel);
        const optionIndex = field.options?.indexOf(String(field.default)) ?? -1;
        return {
          key: field.key,
          label: text.fieldLabel(field.key),
          kind: field.kind,
          options,
          default: field.kind === 'select' && optionIndex >= 0 ? (options[optionIndex] ?? '') : field.default,
          sequence: field.sequence ?? false,
        };
      }),
      source: kitSource(kitId, kitType.key),
      blocksSight: kitType.blocksSight ?? false,
    },
    newId,
  );
}

/** The project's copy of a kit type, if it was used before. */
export function projectTypeFromKit(project: Project, kitId: string, key: string): ObjectType | undefined {
  const source = kitSource(kitId, key);
  return project.objectTypes.find((t) => t.source === source);
}

/**
 * Returns the project's type for a kit type, copying the template in on first use. One kit
 * type never gets two copies, so all its objects share one editable definition.
 */
export function ensureKitType(
  project: Project,
  kitId: string,
  key: string,
  text: KitTypeText,
  newId: IdGenerator = createId,
): { project: Project; type: ObjectType } {
  const existing = projectTypeFromKit(project, kitId, key);
  if (existing) return { project, type: existing };
  const kitType = findKitType(kitId, key);
  if (!kitType) throw new Error(`Unknown kit type "${kitId}.${key}"`);
  const type = objectTypeFromKit(kitId, kitType, text, newId);
  return { project: { ...project, objectTypes: [...project.objectTypes, type] }, type };
}
