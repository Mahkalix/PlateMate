import { useEffect, useState, type FormEvent } from "react";
import { api, json, errorMessage, ApiError } from "../api";
import { useSession } from "../Session";
import { type MealDraft, type Dish, courseLabels, splitTags } from "../meal";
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
          setError("");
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
  function dish(index: number, patch: Partial<Dish>) {
    details(
      "menu",
      draft.details.menu.map((item, position) =>
        position === index ? { ...item, ...patch } : item,
      ),
    );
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
        languages: splitTags(draft.languages.join(",")),
        themes: splitTags(draft.themes.join(",")),
        safeFor: splitTags(draft.safeFor.join(",")),
        supportedDiets: splitTags(draft.supportedDiets.join(",")),
        details: {
          ...draft.details,
          menu: draft.details.menu.map((dish) => ({
            ...dish,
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
        invalid.focus();
        invalid.reportValidity();
      } else {
        form.querySelector<HTMLElement>(".pm-create__step-count")?.focus();
      }
    });
  }
  function advance(form: HTMLFormElement) {
    const invalid = form.querySelector<HTMLElement>(
      `.pm-create__section:nth-child(${step}) :is(input, select, textarea):invalid`,
    );
    showStep(form, invalid ? step : step + 1, invalid ?? undefined);
  }
  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (step < 5 && window.matchMedia("(max-width: 600px)").matches) {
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
      setError("Ajoutez au moins un plat à votre menu.");
      showStep(form, 3);
      return;
    }
    if (consent) {
      setStep(5);
      void save(true);
    }
  }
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
            <p className="pm-create__step-count" tabIndex={-1}>
              Étape {step} sur 5
            </p>
            <fieldset
              className="pm-create__fields"
              disabled={busy || pendingPublication !== null}
            >
              <section className="pm-create__section">
                <h2>
                  <span>1</span> L’essentiel
                </h2>
                <p>Ce que les invités voient en premier dans Explorer.</p>
                <label>
                  Titre du repas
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
                    Cuisine
                    <select
                      name="kind"
                      value={draft.kind}
                      onChange={(event) => change("kind", event.target.value)}
                      required
                    >
                      <option value="">Choisir une cuisine</option>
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
                    Ambiance
                    <select
                      name="ambience"
                      value={draft.ambience}
                      onChange={(event) =>
                        change("ambience", event.target.value)
                      }
                      required
                    >
                      <option value="">Choisir une ambiance</option>
                      {["calme", "conviviale", "animée", "familiale"].map(
                        (value) => (
                          <option key={value}>{value}</option>
                        ),
                      )}
                    </select>
                  </label>
                </div>
                <label>
                  Description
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
                      Ajoutez la photo qui illustrera votre repas dans Explorer.
                    </p>
                  </div>
                </div>
              </section>
              <section className="pm-create__section">
                <h2>
                  <span>2</span> Date et horaire
                </h2>
                <p>Choisissez le jour et l’heure du repas.</p>
                <div className="pm-create__row">
                  <label>
                    Date
                    <input
                      name="date"
                      type="date"
                      required
                      value={draft.date}
                      onChange={(event) => change("date", event.target.value)}
                    />
                  </label>
                  <label>
                    Heure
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
              <section className="pm-create__section">
                <h2>
                  <span>3</span> Le menu
                </h2>
                <p>Présentez vos plats et indiquez leurs allergènes.</p>
                {draft.details.menu.length < 6 &&
                  Object.entries(courseLabels)
                    .filter(
                      ([course]) =>
                        !draft.details.menu.some(
                          (item) => item.course === course,
                        ),
                    )
                    .map(([course, label]) => (
                      <div className="pm-create__course-slot" key={course}>
                        <PhotoInput
                          label={`Photo ${label.toLocaleLowerCase("fr")}`}
                          value={null}
                          onChange={(photo) => {
                            if (photo) addDish(course as Dish["course"], photo);
                          }}
                          onBusyChange={photoBusy}
                          icon="/ready/04c95.svg"
                        />
                        <div>
                          <h3>{label}</h3>
                          <p>
                            Ajoutez{" "}
                            {course === "drink" ? "une boisson" : "un plat"} à
                            votre menu.
                          </p>
                        </div>
                        <button
                          className="pm-button pm-button--outline"
                          type="button"
                          onClick={() => addDish(course as Dish["course"])}
                          aria-label={`Ajouter ${label.toLocaleLowerCase("fr")}`}
                        >
                          Ajouter <img src="/ready/2ea4d.svg" alt="" />
                        </button>
                      </div>
                    ))}
                {draft.details.menu.map((item, index) => (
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
                            dish(index, {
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
                        Nom du plat
                        <input
                          value={item.title}
                          onChange={(event) =>
                            dish(index, { title: event.target.value })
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
                          dish(index, { description: event.target.value })
                        }
                        maxLength={500}
                      />
                    </label>
                    <label>
                      Allergènes (séparés par des virgules)
                      <input
                        value={item.allergens.join(",")}
                        onChange={(event) =>
                          dish(index, {
                            allergens: event.target.value.split(","),
                          })
                        }
                        onBlur={() =>
                          dish(index, {
                            allergens: splitTags(item.allergens.join(",")),
                          })
                        }
                        maxLength={500}
                      />
                    </label>
                    <PhotoInput
                      label={`Photo du plat ${index + 1}`}
                      value={item.photo}
                      onChange={(value) => dish(index, { photo: value })}
                      onBusyChange={photoBusy}
                    />
                    <button
                      className="pm-history__link"
                      type="button"
                      onClick={() =>
                        details(
                          "menu",
                          draft.details.menu.filter(
                            (entry) => entry.id !== item.id,
                          ),
                        )
                      }
                    >
                      Retirer ce plat
                    </button>
                  </div>
                ))}
                {draft.details.menu.length < 6 && (
                  <button
                    className="pm-button pm-button--outline"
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
                <h2>
                  <span>4</span> Invités et prix
                </h2>
                <div className="pm-create__row">
                  <label>
                    Nombre de places
                    <input
                      name="capacity"
                      type="number"
                      min={1}
                      max={100}
                      required
                      value={draft.capacity}
                      onChange={(event) =>
                        change("capacity", Number(event.target.value))
                      }
                    />
                  </label>
                  <label>
                    Prix par personne (€)
                    <input
                      name="contribution"
                      type="number"
                      min={0}
                      max={1000}
                      step="0.01"
                      required
                      value={draft.contributionCents / 100}
                      onChange={(event) =>
                        change(
                          "contributionCents",
                          Math.round(Number(event.target.value) * 100),
                        )
                      }
                    />
                  </label>
                </div>
                <dl className="pm-create__fees">
                  <div>
                    <dt>Prix affiché par invité</dt>
                    <dd>{formatMoney(draft.contributionCents)}</dd>
                  </div>
                  <div>
                    <dt>Commission PlateMate (15 %)</dt>
                    <dd>
                      {formatMoney(Math.round(draft.contributionCents * 0.15))}
                    </dd>
                  </div>
                  <div>
                    <dt>Vous recevez par invité</dt>
                    <dd>
                      {formatMoney(
                        draft.contributionCents -
                          Math.round(draft.contributionCents * 0.15),
                      )}
                    </dd>
                  </div>
                </dl>
              </section>
              <section className="pm-create__section">
                <h2>
                  <span>5</span> Lieu et infos pratiques
                </h2>
                <p>
                  L’adresse exacte est visible uniquement après confirmation de
                  la réservation.
                </p>
                <label>
                  Adresse
                  <input
                    name="street"
                    value={draft.details.address?.street || ""}
                    onChange={(event) => address("street", event.target.value)}
                    maxLength={200}
                    required
                  />
                </label>
                <div className="pm-create__row">
                  <label>
                    Code postal
                    <input
                      name="postalCode"
                      value={draft.details.address?.postalCode || ""}
                      onChange={(event) =>
                        address("postalCode", event.target.value)
                      }
                      maxLength={20}
                      required
                    />
                  </label>
                  <label>
                    Ville
                    <input
                      name="city"
                      value={draft.details.address?.city || ""}
                      onChange={(event) => address("city", event.target.value)}
                      maxLength={80}
                      required
                    />
                  </label>
                </div>
                <label>
                  Informations d’accès
                  <input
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
                        "Accessible aux personnes à mobilité réduite",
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
                <label>
                  Langues parlées (séparées par des virgules)
                  <input
                    name="languages"
                    value={draft.languages.join(",")}
                    onChange={(event) =>
                      change("languages", event.target.value.split(","))
                    }
                    onBlur={() =>
                      change("languages", splitTags(draft.languages.join(",")))
                    }
                    maxLength={500}
                    required
                  />
                </label>
                <label>
                  Régimes proposés
                  <input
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
                    placeholder="Ex. végétarien, vegan"
                    maxLength={500}
                  />
                </label>
                <label>
                  Allergènes que vous pouvez exclure
                  <input
                    value={draft.safeFor.join(",")}
                    onChange={(event) =>
                      change("safeFor", event.target.value.split(","))
                    }
                    onBlur={() =>
                      change("safeFor", splitTags(draft.safeFor.join(",")))
                    }
                    placeholder="Ex. arachide, lait"
                    maxLength={500}
                  />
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
              </section>
              <div className="pm-create__step-nav">
                {step > 1 && (
                  <button
                    className="pm-button pm-button--outline"
                    type="button"
                    onClick={(event) => {
                      if (event.currentTarget.form)
                        showStep(event.currentTarget.form, step - 1);
                    }}
                  >
                    Précédent
                  </button>
                )}
                {step < 5 && (
                  <button
                    className="pm-button pm-button--yellow"
                    type="button"
                    onClick={(event) => {
                      if (event.currentTarget.form)
                        advance(event.currentTarget.form);
                    }}
                  >
                    Continuer
                  </button>
                )}
              </div>
            </fieldset>
            <aside className="pm-create__preview">
              <div className="pm-create__preview-card">
                <p>Aperçu du repas</p>
                <TableCard
                  preview
                  host={session.profile?.firstName || "Vous"}
                  title={draft.title || "Titre du repas"}
                  photoUrl={draft.details.cover}
                  interests={session.profile?.publicInterests || []}
                  variant="outline"
                />
                <div className="pm-create__preview-interests">
                  <strong>Mes intérêts :</strong>
                  <span className="pm-table-card__tags">
                    {(session.profile?.publicInterests || [])
                      .slice(0, 3)
                      .map((interest) => (
                        <span key={interest}>{interest}</span>
                      ))}
                  </span>
                </div>
              </div>
              <div className="pm-create__policy">
                <h2>Publier mon repas</h2>
                <p>
                  Vérifiez les plats, les allergènes et les informations
                  d’accueil avant de publier.
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                    required
                  />{" "}
                  Je confirme l’exactitude des informations de mon repas.
                </label>
              </div>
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
              <button
                className="pm-button pm-button--outline"
                type="button"
                disabled={busy || photoTasks > 0 || pendingPublication !== null}
                onClick={() => void save()}
              >
                Enregistrer le brouillon
              </button>
              {saved && <p role="status">{saved}</p>}
              {(revision > 0 || saveAttempted) && (
                <button
                  className="pm-history__link"
                  type="button"
                  disabled={busy || pendingPublication !== null}
                  onClick={() => setAttempt((value) => value + 1)}
                >
                  Recharger le brouillon enregistré
                </button>
              )}
            </aside>
            {error && (
              <p className="pm-create__error" role="alert">
                {error}
              </p>
            )}
          </form>
        )}
      </main>
      <HomeFooter />
    </div>
  );
}
