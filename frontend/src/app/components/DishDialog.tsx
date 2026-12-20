import { useEffect, useRef, useState } from "react";
import { courseLabels, splitTags, type Dish } from "../meal";
import { PhotoInput } from "./PhotoInput";

const allergens = [
  "Gluten",
  "Lait",
  "Œufs",
  "Arachides",
  "Fruits à coque",
  "Soja",
  "Poisson",
  "Crustacés",
  "Mollusques",
  "Céleri",
  "Moutarde",
  "Sésame",
  "Lupin",
  "Sulfites",
];
const diets = ["Végétarien", "Végan", "Sans gluten"];

function DishTags({
  title,
  options,
  values,
  onChange,
  hint,
}: {
  title: string;
  options: string[];
  values: string[];
  onChange: (values: string[]) => void;
  hint?: string;
}) {
  const tags = splitTags(values.join(","));
  return (
    <fieldset>
      <legend>
        {title} <small>(facultatif)</small>
      </legend>
      {hint && <p>{hint}</p>}
      <div>
        {options.map((label) => {
          const value = label.toLowerCase();
          const selected = tags.includes(value);
          return (
            <button
              type="button"
              aria-pressed={selected}
              key={label}
              onClick={() =>
                onChange(
                  selected
                    ? tags.filter((tag) => tag !== value)
                    : [...tags, value],
                )
              }
            >
              {label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function DishDialog({
  item,
  editing,
  onSave,
  onClose,
}: {
  item: Dish;
  editing: boolean;
  onSave: (value: Dish) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const [dish, setDish] = useState(item);
  const [busy, setBusy] = useState(false);
  const dishAllergens = splitTags(dish.allergens.join(","));
  const dishDiets = splitTags(dish.diets?.join(",") || "");
  const invalidTags = [dishAllergens, dishDiets].some(
    (tags) => tags.length > 24 || tags.some((tag) => tag.length > 80),
  );
  const customTags =
    item.allergens.some(
      (tag) => !allergens.some((label) => label.toLowerCase() === tag),
    ) ||
    item.diets?.some(
      (tag) => !diets.some((label) => label.toLowerCase() === tag),
    );
  useEffect(() => {
    dialog.current?.showModal();
    title.current?.focus();
  }, []);
  return (
    <dialog
      className="pm-dialog pm-dish"
      ref={dialog}
      onClose={onClose}
      aria-labelledby="dish-heading"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (busy) return;
          if (invalidTags) return;
          dialog.current?.close();
          onSave({
            ...dish,
            title: dish.title.trim(),
            allergens: dishAllergens,
            diets: dishDiets,
          });
        }}
      >
        <header>
          <h2 id="dish-heading">
            {editing ? "Modifier le plat" : "Ajouter un plat"}
          </h2>
          <p>Complétez votre menu en quelques mots.</p>
          <button
            type="button"
            className="pm-dish-close"
            aria-label="Fermer"
            onClick={() => dialog.current?.close()}
          />
        </header>
        <label>
          <span>Nom du plat</span>
          <input
            ref={title}
            name="dishName"
            placeholder="Ex. Tarte aux légumes de saison"
            required
            pattern=".*\S.*"
            maxLength={120}
            value={dish.title}
            onChange={(event) =>
              setDish({ ...dish, title: event.target.value })
            }
          />
        </label>
        <DishTags
          title="Régimes alimentaires"
          options={diets}
          values={dish.diets ?? []}
          onChange={(diets) => setDish({ ...dish, diets })}
        />
        <DishTags
          title="Allergènes présents"
          hint="Sélectionnez tous les allergènes contenus dans ce plat."
          options={allergens}
          values={dish.allergens}
          onChange={(values) => setDish({ ...dish, allergens: values })}
        />
        <details open={customTags}>
          <summary>Autres choix, description et photo</summary>
          <label>
            Tous les régimes (séparés par des virgules)
            <input
              name="diets"
              value={dish.diets?.join(",") || ""}
              onChange={(event) =>
                setDish({ ...dish, diets: event.target.value.split(",") })
              }
            />
          </label>
          <label>
            Liste complète des allergènes (séparés par des virgules)
            <input
              name="allergens"
              value={dish.allergens.join(",")}
              onChange={(event) => {
                setDish({ ...dish, allergens: event.target.value.split(",") });
              }}
            />
          </label>
          <label>
            Service
            <select
              value={dish.course}
              onChange={(event) =>
                setDish({
                  ...dish,
                  course: event.target.value as Dish["course"],
                })
              }
            >
              {Object.entries(courseLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Description du plat
            <textarea
              value={dish.description}
              maxLength={500}
              onChange={(event) =>
                setDish({ ...dish, description: event.target.value })
              }
            />
          </label>
          <PhotoInput
            value={dish.photo}
            label="Photo du plat"
            onBusyChange={setBusy}
            onChange={(photo) => setDish((current) => ({ ...current, photo }))}
          />
        </details>
        {invalidTags && (
          <p role="alert">
            Chaque liste peut contenir jusqu’à 24 éléments de 80 caractères
            chacun.
          </p>
        )}
        <footer>
          <button
            type="button"
            className="pm-button pm-button--outline"
            onClick={() => dialog.current?.close()}
          >
            Annuler
          </button>
          <button
            type="submit"
            className="pm-button pm-button--yellow"
            disabled={busy || invalidTags}
          >
            {editing ? "Enregistrer" : "Ajouter au menu"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
