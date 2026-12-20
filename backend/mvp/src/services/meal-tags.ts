const aliases = {
  languages: [
    ["français", "francais", "fr", "french"],
    ["anglais", "en", "english"],
    ["arabe", "ar", "arabic"],
    ["allemand", "de", "german"],
    ["espagnol", "es", "spanish"],
    ["italien", "it", "italian"],
  ],
  diets: [
    ["végétarien", "vegetarien", "végétarienne", "vegetarienne", "vegetarian"],
    [
      "végan",
      "vegan",
      "végétalien",
      "vegetalien",
      "végétalienne",
      "vegetalienne",
    ],
    ["sans gluten", "gluten-free", "gluten free"],
    ["sans lactose", "lactose-free", "lactose free"],
    ["casher", "kasher", "kosher"],
  ],
};

// Keep custom tags and the original labels stored on profiles and meals.
export function mealTagAliases(field: keyof typeof aliases, input: string) {
  const tag = input.trim().toLowerCase();
  return aliases[field].find((group) => group.includes(tag)) ?? [tag];
}

export function normalizedMealTags(
  field: keyof typeof aliases,
  values: string[] = [],
) {
  return [...new Set(values.map((value) => mealTagAliases(field, value)[0]))];
}
