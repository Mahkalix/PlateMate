import { DishDialog } from "../components/DishDialog";
import { useMobile } from "../useMobile";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, json, errorMessage, ApiError } from "../api";
import { useSession } from "../Session";
import { type MealDraft, type Dish, courseLabels, splitTags } from "../meal";
import { suggestions } from "../profile";
import { PhotoInput } from "../components/PhotoInput";
import { TableCard } from "../components/TableCard";
import { HomeHeader } from "../sections/HomeHeader";
import { HomeFooter } from "../sections/HomeFooter";
import { LoadState, useLoad } from "./ConnectedPages";

const initial = (city: string): MealDraft => ({
  title: "",
  kind: "",
  ambience: "",
  contributionCents: 0,
  safeFor: [],
  supportedDiets: [],
  languages: [],
  themes: [],
  date: "",
  time: "",
  capacity: 4,
  details: {
    description: "",
    cover: null,
    menu: [],
    houseRules: [],
    address: { street: "", postalCode: "", city, instructions: "" },
  },
});
const formatMoney = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const languageNames: Record<string, string> = {
  fr: "français",
  en: "anglais",
  ar: "arabe",
  es: "espagnol",
  it: "italien",
  de: "allemand",
};

function MealLanguages({
  value,
  mobile,
  onChange,
}: {
  value: string[];
  mobile: boolean;
  onChange: (languages: string[]) => void;
}) {
  const languages = splitTags(value.join(","));
  return (
    <div className="pm-create__languages">
      <label>
        <span>Langues parlées</span>
        <input
          name="languages"
          list={mobile ? undefined : "meal-languages"}
          pattern=".*[^\s,].*"
          placeholder="Choisissez une option"
          value={value.join(",")}
          onChange={(event) => onChange(event.target.value.split(","))}
          onBlur={() => onChange(languages)}
          maxLength={500}
          required
        />
        {!mobile && <small>Séparez les langues par des virgules.</small>}
        <datalist id="meal-languages">
          {suggestions.languages.map((label) => (
            <option key={label} value={label} />
          ))}
        </datalist>
      </label>

      {mobile && (
        <details>
          <summary aria-label="Choisir les langues parlées" />
          <p>
            Choisissez vos langues ou saisissez-les en les séparant par des
            virgules.
          </p>
          <div>
            {suggestions.languages.map((label) => {
              const language = label.toLowerCase();
              const matches = (entry: string) =>
                (languageNames[entry] || entry) === language;
              const selected = languages.some(matches);
              return (
                <button
                  type="button"
                  key={language}
                  aria-pressed={selected}
                  onClick={() =>
                    onChange(
                      selected
                        ? languages.filter((entry) => !matches(entry))
                        : [...languages, language],
                    )
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
        </details>
      )}
    </div>
  );
}

function MealPreview({ draft, price }: { draft: MealDraft; price: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="pm-history__link"
        type="button"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        Voir l’expérience <img src="/home/ArrowRightCircle1.svg" alt="" />
      </button>
      <dialog
        ref={dialog}
        className="pm-dialog pm-create__experience"
        aria-labelledby="preview-title"
      >
        <button
          type="button"
          className="pm-create__close"
          aria-label="Fermer"
          onClick={() => dialog.current?.close()}
        />
        <h2 id="preview-title">{draft.title || "Aperçu de votre repas"}</h2>
        {draft.details.cover && <img src={draft.details.cover} alt="" />}
        <p>
          {[draft.kind, draft.ambience, draft.details.address?.city]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {draft.date && (
          <p>
            {new Date(`${draft.date}T00:00`).toLocaleDateString("fr-FR", {
              dateStyle: "long",
            })}{" "}
            {draft.time}
          </p>
        )}
        {draft.details.description && <p>{draft.details.description}</p>}
        <strong>
          {draft.capacity} {draft.capacity === 1 ? "place" : "places"} · {price}{" "}
          par personne
        </strong>
        <h3>Le menu</h3>
        {draft.details.menu.length === 0 && <p>Votre menu apparaîtra ici.</p>}
        {draft.details.menu.map((entry) => (
          <div className="pm-create__experience-item" key={entry.id}>
            {entry.photo && <img src={entry.photo} alt="" />}
            <div>
              <small>{courseLabels[entry.course]}</small>
              <strong>{entry.title || "Nom à compléter"}</strong>
              {entry.description && <p>{entry.description}</p>}
              <DishTags item={entry} />
            </div>
          </div>
        ))}
        <button
          type="button"
          className="pm-button pm-button--yellow"
          onClick={() => dialog.current?.close()}
        >
          Fermer l’aperçu
        </button>
      </dialog>
    </>
  );
}

function DishTags({ item }: { item: Dish }) {
  if (!item.diets?.length && !item.allergens.length) return null;
  return (
    <div className="pm-create__dish-tags">
      {!!item.diets?.length && <p>Régimes · {item.diets.join(", ")}</p>}
      {!!item.allergens.length && (
        <p>Allergènes · {item.allergens.join(", ")}</p>
      )}
    </div>
  );
}

function menuSlots(menu: Dish[], mobile: boolean) {
  const slots: { course: Dish["course"]; item?: Dish }[] = [];
  for (const course of Object.keys(courseLabels) as Dish["course"][]) {
    const matches = menu.filter((item) => item.course === course);
    if (!matches.length && menu.length < 6) slots.push({ course });
    if (mobile) {
      for (const item of matches) slots.push({ course, item });
    }
  }
  if (!mobile) {
    for (const item of menu) slots.push({ course: item.course, item });
  }
  return slots;
}

export function MealCreatePage({ draftId }: { draftId?: string }) {
  return draftId ? <MealEditor draftId={draftId} /> : <NewMealEditor />;
}
type HostDefaults = {
  capacity: number | null;
  priceCents: number | null;
  languages: string[];
};
function NewMealEditor() {
  const state = useLoad<{ application: { details: HostDefaults } | null }>(
    "/me/host-application",
  );
  return state.data ? (
    <MealEditor defaults={state.data.application?.details} />
  ) : (
    <div className="app pm-inner-page">
      <HomeHeader accountRole="hote" />
      <main id="contenu-principal" tabIndex={-1} className="pm-create">
        <h1>Création repas</h1>
        <LoadState error={state.error} retry={state.reload} />
      </main>
      <HomeFooter />
    </div>
  );
}
function MealEditor({
  draftId,
  defaults,
}: {
  draftId?: string;
  defaults?: HostDefaults;
}) {
  const session = useSession();
  const account = useLoad<{ isHost: boolean }>("/me/account-summary");
  const [draft, setDraft] = useState(() => ({
    ...initial(session.profile?.city || ""),
    capacity: defaults?.capacity ?? 4,
    contributionCents: defaults?.priceCents ?? 0,
    languages: defaults?.languages ?? [],
  }));
  const [id] = useState(() => draftId || crypto.randomUUID());
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(Boolean(draftId));
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [priceEmpty, setPriceEmpty] = useState(defaults?.priceCents == null);
  const [savedLocation, setSavedLocation] = useState(false);
  const mobile = useMobile();
  const [editingDish, setEditingDish] = useState<Dish | null>(null);
  const [menuRequired, setMenuRequired] = useState(false);
  const [pendingPublication, setPendingPublication] = useState<{
    revision: number;
    slots: { startsAt: string; capacity: number }[];
  } | null>(null);
  const [photoTasks, setPhotoTasks] = useState(0);
  const photoBusy = (active: boolean) =>
    setPhotoTasks((count) => count + (active ? 1 : -1));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [consent, setConsent] = useState(false);
  const [published, setPublished] = useState(false);
  const [step, setStep] = useState(1);
  const commission = Math.round(draft.contributionCents * 0.15);
  const fullPrice = draft.contributionCents * draft.capacity;
  const amount = (cents: number) =>
    priceEmpty ? "En attente" : formatMoney(cents);
  const commissionNote = (
    <small>
      Estimation pour une réservation de toute la table. La commission est
      arrondie par réservation.
    </small>
  );
  useEffect(() => {
    if (!draftId && attempt === 0) return;
    let active = true;
    setLoading(true);
    setLoadError("");
    api<{ payload: Partial<MealDraft>; revision: number }>(
      `/me/meal-drafts/${encodeURIComponent(draftId || id)}`,
    )
      .then((result) => {
        if (active) {
          setDraft({
            ...initial(session.profile?.city || ""),
            ...result.payload,
          });
          setRevision(result.revision);
          setPriceEmpty(result.payload.contributionCents == null);
          const location = result.payload.details?.address;
          setSavedLocation(Boolean(location?.city && location.postalCode));
          setError("");
          setSaved("");
          setConsent(false);
        }
      })
      .catch((cause) => {
        if (active) setLoadError(errorMessage(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [draftId, id, attempt, session.profile?.city]);
  function change<K extends keyof MealDraft>(field: K, value: MealDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setSaved("");
  }
  function details<K extends keyof MealDraft["details"]>(
    field: K,
    value: MealDraft["details"][K],
  ) {
    setDraft((current) => ({
      ...current,
      details: { ...current.details, [field]: value },
    }));
    setSaved("");
  }
  function address(
    field: "street" | "postalCode" | "city" | "instructions",
    value: string,
  ) {
    setDraft((current) => ({
      ...current,
      details: {
        ...current.details,
        address: {
          street: "",
          postalCode: "",
          city: "",
          instructions: "",
          ...current.details.address,
          [field]: value,
        },
      },
    }));
    setSaved("");
  }
  function updateDish(id: string, patch: Partial<Dish>) {
    setDraft((current) => ({
      ...current,
      details: {
        ...current.details,
        menu: current.details.menu.map((entry) =>
          entry.id === id ? { ...entry, ...patch } : entry,
        ),
      },
    }));
    setSaved("");
  }
  function addDish(course: Dish["course"], photo: string | null = null) {
    const item: Dish = {
      id: crypto.randomUUID(),
      course,
      title: "",
      description: "",
      allergens: [],
      photo,
    };
    if (mobile) {
      setEditingDish(item);
      return;
    }
    setDraft((current) =>
      current.details.menu.length >= 6
        ? current
        : {
            ...current,
            details: {
              ...current.details,
              menu: [...current.details.menu, item],
            },
          },
    );
    setSaved("");
    window.requestAnimationFrame(() =>
      document
        .getElementById(`dish-${item.id}`)
        ?.querySelector("input")
        ?.focus(),
    );
  }
  function storeDish(item: Dish) {
    const menu = draft.details.menu;
    const updated = menu.some((entry) => entry.id === item.id)
      ? menu.map((entry) => (entry.id === item.id ? item : entry))
      : [...menu, item];
    details("menu", updated);
    requestAnimationFrame(() =>
      document
        .getElementById("dish-" + item.id)
        ?.querySelector<HTMLButtonElement>(".pm-button")
        ?.focus(),
    );
  }
  function removeDish(item: Dish) {
    details(
      "menu",
      draft.details.menu.filter((entry) => entry.id !== item.id),
    );
  }
  function incompleteDish() {
    const missing = draft.details.menu.find((entry) => !entry.title.trim());
    if (!mobile || !missing) return false;
    setStep(3);
    setEditingDish(missing);
    return true;
  }
  async function save(publish = false) {
    if (busy || photoTasks > 0) return;
    setBusy(true);
    setError("");
    setSaved("");
    try {
      if (publish && pendingPublication) {
        await api(
          `/me/meal-drafts/${id}/publish`,
          json("POST", pendingPublication),
        );
        setPublished(true);
        return;
      }
      const payload = {
        ...draft,
        contributionCents: priceEmpty ? undefined : draft.contributionCents,
        languages: splitTags(draft.languages.join(",")),
        themes: splitTags(draft.themes.join(",")),
        safeFor: splitTags(draft.safeFor.join(",")),
        supportedDiets: splitTags(draft.supportedDiets.join(",")),
        details: {
          ...draft.details,
          menu: draft.details.menu.map((dish) => ({
            ...dish,
            ...(dish.diets && { diets: splitTags(dish.diets.join(",")) }),
            allergens: splitTags(dish.allergens.join(",")),
          })),
        },
      };
      setSaveAttempted(true);
      const result = await api<{ revision: number }>(
        `/me/meal-drafts/${id}`,
        json("PUT", { revision, payload }),
      );
      setRevision(result.revision);
      if (publish) {
        const publication = {
          revision: result.revision,
          slots: [
            {
              startsAt: new Date(`${draft.date}T${draft.time}`).toISOString(),
              capacity: draft.capacity,
            },
          ],
        };
        setPendingPublication(publication);
        await api(`/me/meal-drafts/${id}/publish`, json("POST", publication));
        setPublished(true);
      } else
        setSaved(
          "Brouillon enregistré. Vous pouvez le reprendre depuis Mes repas.",
        );
    } catch (cause) {
      if (cause instanceof ApiError && cause.status < 500)
        setPendingPublication(null);
      setError(
        cause instanceof ApiError && cause.code === "draft_conflict"
          ? "Ce brouillon a été modifié dans un autre onglet. Rechargez sa version enregistrée avant de poursuivre."
          : errorMessage(cause),
      );
    } finally {
      setBusy(false);
    }
  }
  function showStep(
    form: HTMLFormElement,
    next: number,
    invalid?: HTMLElement,
  ) {
    setStep(next);
    requestAnimationFrame(() => {
      if (
        invalid instanceof HTMLInputElement ||
        invalid instanceof HTMLSelectElement ||
        invalid instanceof HTMLTextAreaElement
      ) {
        const group = invalid.closest("details");
        if (group) group.open = true;
        invalid.focus();
        invalid.reportValidity();
      } else {
        const heading = form.querySelector<HTMLElement>(
          `.pm-create__section:nth-child(${next}) h2`,
        );
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView({ block: "start" });
      }
    });
  }
  function advance(form: HTMLFormElement) {
    if (step === 3 && incompleteDish()) return;
    if (step === 3 && !draft.details.menu.length) {
      setMenuRequired(true);
      showStep(form, 3);
      return;
    }
    const invalid = form.querySelector<HTMLElement>(
      `.pm-create__section:nth-child(${step}) :is(input, select, textarea):invalid`,
    );
    showStep(form, invalid ? step : step + 1, invalid ?? undefined);
  }
  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (step < 5 && mobile) {
      advance(form);
      return;
    }
    const invalid = form.querySelector<HTMLElement>(
      ":is(input, select, textarea):invalid",
    );
    if (invalid) {
      const sections = Array.from(form.querySelectorAll(".pm-create__section"));
      const section = invalid.closest(".pm-create__section");
      showStep(form, section ? sections.indexOf(section) + 1 : 5, invalid);
      return;
    }
    if (!draft.details.menu.length) {
      setMenuRequired(true);
      showStep(form, 3);
      return;
    }
    if (incompleteDish()) return;
    if (consent) {
      setStep(5);
      void save(true);
    }
  }
  const canReload = revision > 0 || saveAttempted;
  const saveDraft = (
    <button
      className="pm-button pm-button--outline"
      type="button"
      disabled={busy || photoTasks > 0 || pendingPublication !== null}
      onClick={(event) => {
        event.currentTarget.closest("details")?.removeAttribute("open");
        void save();
      }}
    >
      Enregistrer le brouillon
    </button>
  );
  const reloadDraft = (
    <button
      className="pm-history__link"
      type="button"
      disabled={busy || photoTasks > 0 || pendingPublication !== null}
      onClick={() => setAttempt((value) => value + 1)}
    >
      Recharger le brouillon enregistré
    </button>
  );
  return (
    <div className="app pm-inner-page">
      <HomeHeader accountRole="hote" />
      <main id="contenu-principal" tabIndex={-1} className="pm-create">
        <header>
          <a className="pm-history__link" href="#/mes-repas/hote">
            Mes repas
          </a>
          <h1>Création repas</h1>
        </header>
        {!account.data ? (
          <LoadState error={account.error} retry={account.reload} />
        ) : !account.data.isHost ? (
          <section className="pm-create__success">
            <h2>Devenez hôte</h2>
            <p>Activez votre profil hôte pour proposer votre premier repas.</p>
            <a className="pm-button pm-button--yellow" href="#/candidature">
              Créer mon profil hôte
            </a>
          </section>
        ) : loading || loadError ? (
          <>
            <LoadState
              error={loadError}
              retry={() => setAttempt((value) => value + 1)}
            />
            {loadError && (
              <button
                className="pm-history__link"
                onClick={() => setLoadError("")}
                type="button"
              >
                Garder mes saisies
              </button>
            )}
          </>
        ) : published ? (
          <section className="pm-create__success">
            <h2>Votre repas est publié</h2>
            <p>
              Les invités peuvent maintenant le découvrir dans Explorer et
              demander une réservation.
            </p>
            <a className="pm-button pm-button--yellow" href="#/mes-repas/hote">
              Retrouver mes repas
            </a>
          </section>
        ) : (
          <form
            className="pm-create__layout"
            data-step={step}
            onSubmit={publish}
            noValidate
          >
            <span className="pm-sr-only" role="status">
              Étape {step} sur 5
            </span>
            <fieldset
              className="pm-create__fields"
              disabled={busy || pendingPublication !== null}
            >
              <section className="pm-create__section">
                <h2 tabIndex={-1}>
                  <span>1</span> L’essentiel
                </h2>
                <p>Ce que les invités voient en premier dans Explorer.</p>
                <label>
                  <span>Titre du repas</span>
                  <input
                    name="title"
                    value={draft.title}
                    onChange={(event) => change("title", event.target.value)}
                    maxLength={120}
                    required
                    placeholder="Ex. Soirée mezzés libanais"
                  />
                </label>
                <div className="pm-create__row">
                  <label>
                    <span>Cuisine</span>
                    <select
                      name="kind"
                      value={draft.kind}
                      onChange={(event) => change("kind", event.target.value)}
                      required
                    >
                      <option value="">Choisissez une option</option>
                      {[
                        "française",
                        "asiatique",
                        "italienne",
                        "japonaise",
                        "indienne",
                        "mexicaine",
                        "libanaise",
                        "autre",
                      ].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Ambiance</span>
                    <select
                      name="ambience"
                      value={draft.ambience}
                      onChange={(event) =>
                        change("ambience", event.target.value)
                      }
                      required
                    >
                      <option value="">Choisissez une option</option>
                      {["calme", "conviviale", "animée", "familiale"].map(
                        (value) => (
                          <option key={value}>{value}</option>
                        ),
                      )}
                    </select>
                  </label>
                </div>
                <label>
                  <span>Description</span>
                  <textarea
                    name="description"
                    value={draft.details.description}
                    maxLength={2000}
                    onChange={(event) =>
                      details("description", event.target.value)
                    }
                    required
                    placeholder="Racontez votre repas et ce que vous souhaitez partager."
                  />
                  <small>
                    {draft.details.description.length} / 2 000 caractères
                  </small>
                </label>
                <div className="pm-create__course-slot pm-create__cover-upload">
                  <PhotoInput
                    label="Photo de couverture"
                    value={draft.details.cover}
                    onChange={(value) => details("cover", value)}
                    onBusyChange={photoBusy}
                    icon="/ready/04c95.svg"
                  />
                  <div>
                    <h3>Photo de couverture</h3>
                    <p>
                      {draft.details.cover
                        ? "Cette photo apparaît sur votre carte."
                        : "Ajoutez la photo de couverture de la carte."}
                    </p>
                  </div>
                </div>
              </section>
              <section className="pm-create__section">
                <h2 tabIndex={-1}>
                  <span>2</span> Date et horaire
                </h2>
                <p>
                  Choisissez le jour et l’heure auxquels votre repas aura lieu.
                </p>
                <div className="pm-create__row pm-create__date">
                  <label>
                    <span>Date</span>
                    <input
                      name="date"
                      type="date"
                      required
                      value={draft.date}
                      onChange={(event) => change("date", event.target.value)}
                    />
                  </label>
                  <label>
                    <span>Heure</span>
                    <input
                      name="time"
                      type="time"
                      required
                      value={draft.time}
                      onChange={(event) => change("time", event.target.value)}
                    />
                  </label>
                </div>
              </section>
              <section className="pm-create__section pm-create__menu">
                <h2 tabIndex={-1}>
                  <span>3</span> Le menu
                </h2>
                <p>
                  Présentez les plats de votre menu et indiquez leurs
                  allergènes.
                </p>
                {menuRequired && !draft.details.menu.length && (
                  <p role="alert">Ajoutez au moins un plat à votre menu.</p>
                )}
                {menuSlots(draft.details.menu, mobile).map(
                  ({ course, item }) => {
                    const label = courseLabels[course];
                    if (!item)
                      return (
                        <div className="pm-create__course-slot" key={course}>
                          <PhotoInput
                            label={`Photo ${label.toLocaleLowerCase("fr")}`}
                            value={null}
                            onChange={(photo) => {
                              if (photo) addDish(course, photo);
                            }}
                            onBusyChange={photoBusy}
                            icon="/ready/04c95.svg"
                          />
                          <div>
                            <h3>
                              {course === "drink"
                                ? "Option supplémentaire"
                                : label}
                            </h3>
                            <p>
                              {course === "drink"
                                ? "Ajoutez une boisson ou un autre plat."
                                : `Ajoutez ${course === "starter" ? "une" : "un"} ${label.toLocaleLowerCase("fr")} à votre menu.`}
                            </p>
                          </div>
                          <button
                            disabled={photoTasks > 0}
                            aria-haspopup={mobile ? "dialog" : undefined}
                            className="pm-button pm-button--outline"
                            type="button"
                            onClick={() => addDish(course)}
                            aria-label={
                              course === "drink"
                                ? "Ajouter une boisson ou un autre plat"
                                : `Ajouter ${label.toLocaleLowerCase("fr")}`
                            }
                          >
                            <span className="pm-create__add-label">
                              Ajouter
                            </span>
                            <span className="pm-create__course-label">
                              {course === "drink" ? "Autre" : label}
                            </span>
                            <img src="/ready/2ea4d.svg" alt="" />
                          </button>
                        </div>
                      );
                    const index = draft.details.menu.indexOf(item);
                    return mobile ? (
                      <div
                        className="pm-create__dish pm-create__course-slot"
                        key={item.id}
                        id={"dish-" + item.id}
                      >
                        <PhotoInput
                          label={"Photo du plat " + (index + 1)}
                          value={item.photo}
                          onChange={(photo) => updateDish(item.id, { photo })}
                          onBusyChange={photoBusy}
                          icon="/ready/04c95.svg"
                        />
                        <div>
                          <h3>{courseLabels[item.course]}</h3>
                          <p>{item.title || "Nom à compléter"}</p>
                          <DishTags item={item} />
                          <button
                            type="button"
                            className="pm-history__link"
                            disabled={photoTasks > 0}
                            onClick={() => removeDish(item)}
                            aria-label={
                              "Retirer " +
                              (item.title || courseLabels[item.course])
                            }
                          >
                            Retirer
                          </button>
                        </div>
                        <button
                          className="pm-button pm-button--outline"
                          type="button"
                          aria-haspopup="dialog"
                          disabled={photoTasks > 0}
                          onClick={() => setEditingDish(item)}
                          aria-label={`Modifier le plat ${item.title || courseLabels[item.course]}`}
                        >
                          Modifier le plat
                        </button>
                      </div>
                    ) : (
                      <div
                        className="pm-create__dish"
                        key={item.id}
                        id={`dish-${item.id}`}
                      >
                        <div className="pm-create__row">
                          <label>
                            Service
                            <select
                              value={item.course}
                              onChange={(event) =>
                                updateDish(item.id, {
                                  course: event.target.value as Dish["course"],
                                })
                              }
                            >
                              {Object.entries(courseLabels).map(
                                ([value, label]) => (
                                  <option key={value} value={value}>
                                    {label}
                                  </option>
                                ),
                              )}
                            </select>
                          </label>
                          <label>
                            <span>Nom du plat</span>
                            <input
                              value={item.title}
                              onChange={(event) =>
                                updateDish(item.id, {
                                  title: event.target.value,
                                })
                              }
                              required
                              maxLength={120}
                            />
                          </label>
                        </div>
                        <label>
                          Description du plat
                          <textarea
                            value={item.description}
                            onChange={(event) =>
                              updateDish(item.id, {
                                description: event.target.value,
                              })
                            }
                            maxLength={500}
                          />
                        </label>
                        <label>
                          Régimes du plat (séparés par des virgules)
                          <input
                            value={item.diets?.join(",") || ""}
                            onChange={(event) =>
                              updateDish(item.id, {
                                diets: event.target.value.split(","),
                              })
                            }
                            maxLength={500}
                          />
                        </label>
                        <label>
                          Allergènes (séparés par des virgules)
                          <input
                            value={item.allergens.join(",")}
                            onChange={(event) =>
                              updateDish(item.id, {
                                allergens: event.target.value.split(","),
                              })
                            }
                            onBlur={() =>
                              updateDish(item.id, {
                                allergens: splitTags(item.allergens.join(",")),
                              })
                            }
                            maxLength={500}
                          />
                        </label>
                        <PhotoInput
                          label={`Photo du plat ${index + 1}`}
                          value={item.photo}
                          onChange={(value) =>
                            updateDish(item.id, { photo: value })
                          }
                          onBusyChange={photoBusy}
                        />
                        <button
                          className="pm-history__link"
                          type="button"
                          onClick={() => removeDish(item)}
                        >
                          Retirer ce plat
                        </button>
                      </div>
                    );
                  },
                )}
                {draft.details.menu.length < 6 && (
                  <button
                    className="pm-button pm-button--outline pm-create__add-dish"
                    disabled={photoTasks > 0}
                    aria-haspopup={mobile ? "dialog" : undefined}
                    type="button"
                    onClick={() =>
                      addDish(
                        draft.details.menu.length === 0 ? "starter" : "main",
                      )
                    }
                  >
                    Ajouter un plat +
                  </button>
                )}
              </section>
              <section className="pm-create__section">
                <h2 tabIndex={-1}>
                  <span>4</span> Invités et prix
                </h2>
                <p>
                  Définissez votre capacité d’accueil et fixez votre prix par
                  personne.
                </p>
                <div className="pm-create__row">
                  <label>
                    <span>Nombre de places</span>
                    <select
                      name="capacity"
                      required
                      value={draft.capacity}
                      onChange={(event) =>
                        change("capacity", Number(event.target.value))
                      }
                    >
                      {Array.from({ length: 100 }, (_, index) => (
                        <option key={index + 1}>{index + 1}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Prix par personne (€)</span>
                    <input
                      name="contribution"
                      type="number"
                      min={0}
                      max={1000}
                      step="0.01"
                      required
                      placeholder="XX €"
                      value={priceEmpty ? "" : draft.contributionCents / 100}
                      onChange={(event) => {
                        setPriceEmpty(event.target.value === "");
                        change(
                          "contributionCents",
                          Math.round(Number(event.target.value) * 100),
                        );
                      }}
                    />
                  </label>
                </div>
                <div className="pm-create__fees">
                  {mobile ? (
                    <details>
                      <summary>Détail de la commission</summary>
                      {commissionNote}
                    </details>
                  ) : (
                    <h3>Détail de la commission</h3>
                  )}
                  <dl>
                    <div>
                      <dt>Prix affiché par invité</dt>
                      <dd>{amount(draft.contributionCents)}</dd>
                    </div>
                    <div>
                      <dt>Commission PlateMate (15 %)</dt>
                      <dd>{amount(commission)}</dd>
                    </div>
                    <div>
                      <dt>Vous recevez par invité</dt>
                      <dd>{amount(draft.contributionCents - commission)}</dd>
                    </div>
                    <div>
                      <dt>À capacité complète ({draft.capacity} pers.)</dt>
                      <dd>
                        {amount(fullPrice - Math.round(fullPrice * 0.15))}
                      </dd>
                    </div>
                  </dl>
                  {!mobile && commissionNote}
                </div>
              </section>
              <section className="pm-create__section">
                <h2 tabIndex={-1}>
                  <span>5</span> Lieu et infos pratiques
                </h2>
                <p>
                  L’adresse exacte est visible uniquement après confirmation de
                  la réservation.
                </p>
                <div className="pm-create__address">
                  <label>
                    <span>Adresse</span>
                    <input
                      name="street"
                      placeholder="Adresse"
                      autoComplete="street-address"
                      value={draft.details.address?.street || ""}
                      onChange={(event) =>
                        address("street", event.target.value)
                      }
                      maxLength={200}
                      required
                    />
                  </label>
                  <details
                    className="pm-create__location"
                    open={!mobile || !savedLocation}
                  >
                    <summary>
                      {[
                        draft.details.address?.postalCode,
                        draft.details.address?.city,
                      ]
                        .filter(Boolean)
                        .join(" ") || "Code postal et ville"}
                      <span className="pm-sr-only">
                        Modifier le code postal et la ville
                      </span>
                    </summary>
                    <div className="pm-create__row pm-create__postcode">
                      <label>
                        <span>Code postal</span>
                        <input
                          name="postalCode"
                          autoComplete="postal-code"
                          value={draft.details.address?.postalCode || ""}
                          onChange={(event) =>
                            address("postalCode", event.target.value)
                          }
                          maxLength={20}
                          required
                        />
                      </label>
                      <label>
                        <span>Ville</span>
                        <input
                          name="city"
                          autoComplete="address-level2"
                          value={draft.details.address?.city || ""}
                          onChange={(event) =>
                            address("city", event.target.value)
                          }
                          maxLength={80}
                          required
                        />
                      </label>
                    </div>
                  </details>
                </div>
                <label>
                  Informations d’accès
                  <input
                    placeholder="Ex. 2e étage, sonner chez Khoury"
                    value={draft.details.address?.instructions || ""}
                    onChange={(event) =>
                      address("instructions", event.target.value)
                    }
                    maxLength={500}
                  />
                </label>
                <fieldset className="pm-create__rules">
                  <legend>Règles de la maison</legend>
                  {(
                    [
                      ["pets", "Animaux acceptés"],
                      ["smoking", "Fumeur accepté"],
                      [
                        "accessible",
                        mobile
                          ? "Accès PMR"
                          : "Accessible aux personnes à mobilité réduite",
                      ],
                    ] as const
                  ).map(([value, label]) => (
                    <label key={value}>
                      <input
                        type="checkbox"
                        checked={draft.details.houseRules.includes(value)}
                        onChange={(event) =>
                          details(
                            "houseRules",
                            event.target.checked
                              ? [...draft.details.houseRules, value]
                              : draft.details.houseRules.filter(
                                  (rule) => rule !== value,
                                ),
                          )
                        }
                      />
                      {label}
                    </label>
                  ))}
                </fieldset>
                <MealLanguages
                  value={draft.languages}
                  mobile={mobile}
                  onChange={(languages) => change("languages", languages)}
                />
                <details className="pm-create__more">
                  <summary>Régimes, allergènes et centres d’intérêt</summary>
                  <label>
                    Régimes proposés
                    <input
                      list="meal-diets"
                      value={draft.supportedDiets.join(",")}
                      onChange={(event) =>
                        change("supportedDiets", event.target.value.split(","))
                      }
                      onBlur={() =>
                        change(
                          "supportedDiets",
                          splitTags(draft.supportedDiets.join(",")),
                        )
                      }
                      placeholder="Ex. végétarien, végan"
                      maxLength={500}
                    />
                    <datalist id="meal-diets">
                      {suggestions.diets.map((label) => (
                        <option key={label} value={label} />
                      ))}
                    </datalist>
                  </label>
                  <label>
                    Allergènes que vous pouvez exclure
                    <input
                      list="meal-allergens"
                      value={draft.safeFor.join(",")}
                      onChange={(event) =>
                        change("safeFor", event.target.value.split(","))
                      }
                      onBlur={() =>
                        change("safeFor", splitTags(draft.safeFor.join(",")))
                      }
                      placeholder="Ex. arachides, lait"
                      maxLength={500}
                    />
                    <datalist id="meal-allergens">
                      {suggestions.allergies.map((label) => (
                        <option key={label} value={label} />
                      ))}
                    </datalist>
                  </label>
                  <label>
                    Centres d’intérêt
                    <input
                      value={draft.themes.join(",")}
                      onChange={(event) =>
                        change("themes", event.target.value.split(","))
                      }
                      onBlur={() =>
                        change("themes", splitTags(draft.themes.join(",")))
                      }
                      maxLength={500}
                    />
                  </label>
                </details>
              </section>
            </fieldset>
            <div className="pm-create__step-nav">
              {step === 1 ? (
                <a
                  className="pm-button pm-button--outline"
                  href="#/mes-repas/hote"
                  aria-label="Retour à mes repas"
                >
                  <img src="/ready/b64e3.svg" alt="" />
                  Retour
                </a>
              ) : (
                <button
                  disabled={busy || pendingPublication !== null}
                  className="pm-button pm-button--outline"
                  type="button"
                  aria-label="Retour"
                  onClick={(event) => {
                    if (event.currentTarget.form)
                      showStep(event.currentTarget.form, step - 1);
                  }}
                >
                  <img src="/ready/b64e3.svg" alt="" />
                  Retour
                </button>
              )}
              {step < 5 && (
                <button
                  disabled={busy || pendingPublication !== null}
                  className="pm-button pm-button--yellow"
                  type="button"
                  onClick={(event) => {
                    if (event.currentTarget.form)
                      advance(event.currentTarget.form);
                  }}
                >
                  Continuer
                  <img src="/ready/eb2be.svg" alt="" />
                </button>
              )}
            </div>
            <aside className="pm-create__preview">
              <div
                className="pm-create__preview-card"
                data-long-title={draft.title.length > 14}
              >
                <p>Aperçu</p>
                {mobile &&
                  (canReload ? (
                    <details className="pm-create__draft">
                      <summary>Mon brouillon</summary>
                      {step < 5 && saveDraft}
                      {reloadDraft}
                    </details>
                  ) : (
                    step < 5 && saveDraft
                  ))}
                <TableCard
                  preview
                  host={session.profile?.firstName || "Vous"}
                  title={draft.title || "Titre du repas"}
                  photoUrl={draft.details.cover}
                  interests={session.profile?.publicInterests || []}
                  variant="outline"
                />
                <div className="pm-create__preview-interests">
                  <strong>Mes intérêts</strong>
                  {!session.profile?.publicInterests?.length && (
                    <span>Aucun intérêt public</span>
                  )}
                  <span className="pm-table-card__tags">
                    {(session.profile?.publicInterests || [])
                      .slice(0, 3)
                      .map((interest) => (
                        <span key={interest}>{interest}</span>
                      ))}
                  </span>
                  <MealPreview
                    draft={draft}
                    price={
                      priceEmpty
                        ? "Prix à définir"
                        : formatMoney(draft.contributionCents)
                    }
                  />
                </div>
              </div>
              <div className="pm-create__policy">
                <h2>
                  <img src="/account/ca53b.svg" alt="" width="22" height="22" />
                  Politique de publication
                </h2>
                <p>
                  Consultez les{" "}
                  <a href="#/cgu" target="_blank" rel="noopener">
                    conditions générales d’utilisation
                  </a>{" "}
                  de PlateMate. L’adresse exacte est réservée aux invités dont
                  la réservation est acceptée. Vérifiez le menu et les
                  allergènes avant publication.
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                    required
                  />
                  <span>
                    Je confirme l’exactitude des informations de mon repas.
                  </span>
                </label>
              </div>
              <div className="pm-create__actions">
                <button
                  className="pm-button pm-button--yellow"
                  type="submit"
                  disabled={busy || photoTasks > 0}
                >
                  {busy
                    ? "Enregistrement…"
                    : pendingPublication
                      ? "Réessayer la publication"
                      : "Publier le repas"}
                </button>
                {(!mobile || step === 5) && saveDraft}
              </div>
              {saved && <p role="status">{saved}</p>}
              {canReload && !mobile && reloadDraft}
            </aside>
            {error && (
              <p className="pm-create__error" role="alert">
                {error}
              </p>
            )}
          </form>
        )}
        {editingDish && (
          <DishDialog
            item={editingDish}
            editing={draft.details.menu.some(
              (item) => item.id === editingDish.id,
            )}
            onClose={() => setEditingDish(null)}
            onSave={storeDish}
          />
        )}
      </main>
      <HomeFooter />
    </div>
  );
}
