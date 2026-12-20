export type Dish = {
  id: string;
  course: "starter" | "main" | "dessert" | "drink";
  title: string;
  description: string;
  allergens: string[];
  diets?: string[];
  photo: string | null;
};
export type MealDraft = {
  title: string;
  kind: string;
  ambience: string;
  contributionCents: number;
  safeFor: string[];
  supportedDiets: string[];
  languages: string[];
  themes: string[];
  date: string;
  time: string;
  capacity: number;
  details: {
    description: string;
    cover: string | null;
    menu: Dish[];
    address: {
      street: string;
      postalCode: string;
      city: string;
      instructions: string;
    } | null;
    houseRules: ("pets" | "smoking" | "accessible")[];
  };
};
export const courseLabels = {
  starter: "Entrée",
  main: "Plat",
  dessert: "Dessert",
  drink: "Boisson",
};
export const splitTags = (value: string) => [
  ...new Set(
    value
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  ),
];
