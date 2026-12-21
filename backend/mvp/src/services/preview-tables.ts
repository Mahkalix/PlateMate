import type { Filters } from "../repositories/explorer.js";
import { mealTagAliases } from "./meal-tags.js";

// Keep the three Stripe test meals accessible by direct link and in meal history.
const sandboxMeals = new Set([
  "8e7ec553-c5c5-4a47-8ec7-1b8b0a2176da",
  "e7839821-07f9-43d2-81c0-9efe186fd3ce",
  "eaee6885-96cd-4680-906c-f43559c3a9e1",
]);

export function hiddenFromPreviewCatalogue(contextId: string) {
  return process.env.VERCEL_ENV === "preview" && sandboxMeals.has(contextId);
}

const amina = {
  hostId: "def00000-0000-4000-8000-000000000001",
  firstName: "Amina",
  portrait: "/home/Image25.webp",
  city: "Grenoble",
  publicInterests: ["Photo", "Jazz", "Voyages"],
  languages: ["français", "arabe"],
  description:
    "Ma table commence par un grand pain chaud au milieu des assiettes. Chacun se sert et raconte son dernier voyage.",
};
const troy = {
  hostId: "def00000-0000-4000-8000-000000000002",
  firstName: "Troy",
  portrait: "/home/Image27.webp",
  city: "Lyon",
  publicInterests: ["Rock", "Skate", "Cinéma"],
  languages: ["français", "anglais"],
  description:
    "Je collectionne les vinyles et je fais mon pain le dimanche. À chaque dîner, un invité choisit le premier disque.",
};
const jeanMarc = {
  hostId: "def00000-0000-4000-8000-000000000003",
  firstName: "Jean-Marc",
  portrait: "/home/Image28.webp",
  city: "Grenoble",
  publicInterests: ["Jardin", "Vélo", "Polar"],
  languages: ["français", "italien"],
  description:
    "Je rentre du marché à vélo, les sacoches pleines. J’aime les recettes qu’on laisse mijoter pendant qu’on discute.",
};
const usain = {
  hostId: "def00000-0000-4000-8000-000000000004",
  firstName: "Usain",
  portrait: "/home/Image26.webp",
  city: "Annecy",
  publicInterests: ["Danse", "Voile", "Soul"],
  languages: ["français", "anglais"],
  description:
    "J’ai appris à cuisiner avec ma grand-mère. Sa règle d’or, c’est de toujours servir la sauce pimentée à part.",
};

const tables = [
  {
    id: 1,
    host: amina,
    title: "Nuit libanaise",
    cuisine: "libanaise",
    cover: "/home/BackgroundImage.webp",
    menu: [
      "Taboulé au persil et à la menthe",
      "Kebbé, crudités et sauce au yaourt",
      "Flan à la fleur d’oranger",
    ],
  },
  {
    id: 2,
    host: troy,
    title: "American Night",
    cuisine: "américaine",
    cover: "/home/BackgroundImage3.webp",
    menu: [
      "Coleslaw au chou rouge",
      "Smash burger, cheddar et pickles maison",
      "Brownie aux noix de pécan",
    ],
  },
  {
    id: 3,
    host: jeanMarc,
    title: "La French Touch",
    cuisine: "française",
    cover: "/home/BackgroundImage4.webp",
    menu: [
      "Œufs mimosa à la ciboulette",
      "Bœuf bourguignon en cocotte",
      "Tarte fine aux pommes",
    ],
  },
  {
    id: 4,
    host: usain,
    title: "Nuit Caraïbes",
    cuisine: "créole",
    cover: "/home/BackgroundImage2.webp",
    menu: [
      "Accras de morue au citron vert",
      "Colombo de poulet et riz créole",
      "Ananas rôti aux épices",
    ],
  },
  {
    id: 5,
    host: jeanMarc,
    title: "La dolce vita",
    cuisine: "italienne",
    cover: "/explorer/e5554.png",
    menu: [
      "Bruschetta au basilic",
      "Pâtes fraîches à la tomate confite",
      "Tiramisù au café",
    ],
    diets: ["végétarien"],
  },
  {
    id: 6,
    host: usain,
    title: "Escale à Goa",
    cuisine: "indienne",
    cover: "/explorer/fa324.png",
    menu: [
      "Pakoras d’oignon",
      "Curry de légumes au lait de coco",
      "Mangue fraîche à la cardamome",
    ],
    diets: ["végan", "végétarien"],
  },
  {
    id: 7,
    host: troy,
    title: "Viva México",
    cuisine: "mexicaine",
    cover: "/explorer/c06a3.png",
    menu: [
      "Guacamole au citron vert",
      "Tacos de bœuf aux oignons rouges",
      "Churros et chocolat chaud",
    ],
  },
  {
    id: 8,
    host: amina,
    title: "Table d’Asie",
    cuisine: "asiatique",
    cover: "/explorer/b34b8.png",
    menu: [
      "Concombre au sésame",
      "Nouilles sautées au gingembre et tofu",
      "Riz gluant à la mangue",
    ],
    diets: ["végan", "végétarien"],
  },
];

// No database records, Auth0 identities, booking slots or Stripe accounts.
export function previewTables(
  filters: Filters,
  detail?: { host: string; context: string },
) {
  if (process.env.VERCEL_ENV !== "preview" || filters.date) return [];
  return tables.flatMap(
    ({ id, host, title, cuisine, cover, menu, diets = [] }) => {
      const contextId =
        "def10000-0000-4000-8000-" + String(id).padStart(12, "0");
      const kind = "Cuisine " + cuisine;
      const ambience = "Conviviale";
      if (
        (detail &&
          (detail.host !== host.hostId || detail.context !== contextId)) ||
        (filters.city && filters.city !== host.city.toLowerCase()) ||
        (filters.kind && filters.kind !== kind.toLowerCase()) ||
        (filters.ambience && filters.ambience !== ambience.toLowerCase()) ||
        (filters.cuisine &&
          !(kind + " " + title).toLowerCase().includes(filters.cuisine)) ||
        (filters.language &&
          !mealTagAliases("languages", filters.language).some((l) =>
            host.languages.includes(l),
          )) ||
        (filters.diet &&
          !mealTagAliases("diets", filters.diet).some((d) => diets.includes(d)))
      )
        return [];
      const { description, languages, ...publicHost } = host;
      return [
        {
          ...publicHost,
          contextId,
          contextTitle: title,
          coverImage: cover,
          kind,
          ambience,
          demo: true,
          score: 0,
          ...(detail && {
            description,
            languages,
            supportedDiets: diets,
            menu: menu.map((title, index) => ({
              title,
              course: ["starter", "main", "dessert"][index],
              description: "",
              allergens: [],
              photo: null,
            })),
          }),
        },
      ];
    },
  );
}
