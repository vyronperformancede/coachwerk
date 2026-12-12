import { nutritionTemplates } from "./nutrition";
import { trainingTemplates } from "./training";
import type { LibraryTemplate } from "./types";

export * from "./types";
export { nutritionTemplates, trainingTemplates };

export const libraryTemplates: LibraryTemplate[] = [...trainingTemplates, ...nutritionTemplates];

export function findTemplate(slug: string): LibraryTemplate | undefined {
  return libraryTemplates.find((x) => x.slug === slug);
}
