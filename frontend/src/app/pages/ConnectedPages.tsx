import { useMobile } from "../useMobile";
import { ExplorerPage } from "./ExplorerPage";
import {
  useCallback,
  useEffect,
  useState,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { api, errorMessage, json } from "../api";
import { useSession } from "../Session";
import { HomeHeader } from "../sections/HomeHeader";
import { HomeFooter } from "../sections/HomeFooter";
import { ProfileDetails } from "../components/ProfileDetails";
import type { Profile } from "../profile";
import { courseLabels } from "../meal";

type Summary = {
  isHost: boolean;
  email: string;
  mealsHosted: number;
  hostsMet: number;
  guestsMet: number;
  mealsAttended: number;
  cuisinesDiscovered: number;
  averageRating: number | null;
};
type Table = {
  specialties: string[];
  supportedDiets: string[];
  languages: string[];
  additionalInformation: string;
  address: {
    street: string;
    postalCode: string;
    city: string;
    instructions: string;
  } | null;
};
type Card = {
  hostId: string;
  contextId: string;
  contextTitle: string;
  firstName: string;
  city: string;
  kind: string;
  ambience: string;
  description?: string;
  mealDescription?: string;
  coverImage?: string | null;
  menu?: {
    title: string;
    description: string;
    allergens: string[];
    diets?: string[];
    course: keyof typeof courseLabels;
    photo: string | null;
  }[];
  houseRules?: string[];
  languages?: string[];
  themes?: string[];
  neighborhood?: string;
  isVerified?: boolean;
  averageRating?: number | null;
  reviewCount?: number;
  guestsWelcomed?: number;
  contributionCents?: number;
  slots?: { id: string; startsAt: string; remainingPlaces: number }[];
};
type Booking = {
  id: string;
  slotId: string;
  status: string;
  contextTitle: string;
  counterpartName: string;
  startsAt: string;
  partySize: number;
  amountCents: number;
  paymentIntentStatus: string;
};
type Meal = {
  id?: string;
  contextId?: string;
  hostId?: string;
  hostFirstName?: string;
  hostLastInitial?: string;
  hostPublicInterests?: string[];
  hostRating?: number | null;
  hostMealsHosted?: number;
  slotId: string;
  title: string;
  startsAt: string;
  status?: string;
  confirmedPlaces?: number;
  capacity?: number;
  pendingRequests?: number;
  myRating?: number;
  refundedCents?: number;
  cancelledBy?: "guest" | "host";
  address?: Table["address"];
};
type MealResponse = {
  isHost: boolean;
  sections: { upcoming: Meal[]; past: Meal[]; cancelled: Meal[] };
  limit: number;
  offset: number;
};
const tags = (value: FormDataEntryValue | null) => [
  ...new Set(
    String(value || "")
      .split(",")
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean),
  ),
];
const date = (value: string) =>
  new Date(value).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const statusLabel: Record<string, string> = {
  pending: "En attente",
  accepted: "Acceptée",
  declined: "Refusée",
  cancelled: "Annulée",
  completed: "Terminée",
};

export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    setData(null);
    setError("");
    api<T>(path)
      .then((value) => {
        if (current) setData(value);
      })
      .catch((e) => {
        if (current) setError(errorMessage(e));
      });
    return () => {
      current = false;
    };
  }, [path, version]);
  const reload = useCallback(() => setVersion((n) => n + 1), []);
  return { data, error, reload };
}

export function Shell({
  title,
  children,
  name,
  toolbarActions,
}: {
  title: string;
  children: ReactNode;
  name?: string;
  toolbarActions?: ReactNode;
}) {
  const session = useSession();
  name = session.draftName || session.profile?.firstName || name;
  const route = window.location.hash;
  const accountPage =
    /^#\/(mon-profil|mes-repas|portefeuille|profil|candidature)(\/|$)/.test(
      route,
    );
  const role =
    route.includes("/hote") || route === "#/candidature" ? "hote" : "invite";
  const meals = route.startsWith("#/mes-repas");
  const wallet = route.startsWith("#/portefeuille");
  return (
    <div
      className={`app pm-inner-page${accountPage ? " pm-account-page" : ""}`}
    >
      <HomeHeader accountRole={role} accountName={name} />
      <main
        id="contenu-principal"
        tabIndex={-1}
        className={
          accountPage
            ? `pm-account ${meals ? `pm-live pm-history${role === "hote" ? " pm-history--host" : ""}` : wallet ? "pm-wallet" : "pm-profile"}`
            : "pm-live"
        }
      >
        {!accountPage && <h1>{title}</h1>}
        {accountPage && (
          <>
            <div className="pm-account__heading">
              <h1>{name ? `Bonjour ${name}` : "Mon compte"}</h1>
              <nav className="pm-account__tabs" aria-label="Mon compte">
                <a
                  href={`#/mon-profil/${role}`}
                  aria-current={!meals && !wallet ? "page" : undefined}
                >
                  Profil
                </a>
                <a
                  href={`#/mes-repas/${role}`}
                  aria-current={meals ? "page" : undefined}
                >
                  Mes repas
                </a>
                <a
                  href={`#/portefeuille/${role}`}
                  aria-current={wallet ? "page" : undefined}
                >
                  Portefeuille
                </a>
              </nav>
            </div>
            {!wallet && (
              <div className="pm-account__toolbar-row">
                <nav
                  className="pm-account__role"
                  aria-label="Choisir mon espace"
                >
                  <a
                    href={`#/${meals ? "mes-repas" : "mon-profil"}/invite`}
                    aria-current={role === "invite" ? "page" : undefined}
                  >
                    Je suis invité
                  </a>
                  <a
                    href={`#/${meals ? "mes-repas" : "mon-profil"}/hote`}
                    aria-current={role === "hote" ? "page" : undefined}
                  >
                    J’invite
                  </a>
                </nav>
                {toolbarActions}
              </div>
            )}
          </>
        )}
        {accountPage && !meals && !wallet && (
          <h2 className="pm-profile__title">{title}</h2>
        )}
        {children}
      </main>
      <HomeFooter />
    </div>
  );
}
export function LoadState({
  error,
  retry,
}: {
  error: string;
  retry: () => void;
}) {
  return error ? (
    <div>
      <p role="alert">{error}</p>
      <button onClick={retry}>Réessayer</button>
    </div>
  ) : (
    <p role="status">Chargement.</p>
  );
}
function Field({
  name,
  label,
  value = "",
  type = "text",
  required = false,
  maxLength = 80,
}: {
  name: string;
  label: string;
  value?: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
}) {
  return (
    <label className="pm-field">
      {label}
      <input
        name={name}
        defaultValue={value}
        type={type}
        required={required}
        maxLength={maxLength}
      />
    </label>
  );
}
function ActionForm({
  children,
  submit,
  success = "Enregistré.",
  after,
  disabled = false,
  submitLabel = "Valider",
}: {
  children: ReactNode;
  submit: (data: FormData) => Promise<unknown>;
  success?: string;
  after?: () => void;
  disabled?: boolean;
  submitLabel?: string;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await submit(data);
      setMessage(success);
      after?.();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="pm-form-card" onSubmit={handle}>
      <fieldset disabled={busy || disabled}>
        {children}
        <button className="pm-button" type="submit">
          {busy ? "Envoi…" : submitLabel}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </form>
  );
}

export function ConnectedProfile({ host = false }: { host?: boolean }) {
  const session = useSession();
  const summary = useLoad<Summary>("/me/account-summary");
  const p = session.profile;
  if (!p || !summary.data)
    return (
      <Shell title="Mon profil">
        <LoadState error={summary.error} retry={summary.reload} />
      </Shell>
    );
  return (
    <Shell title="Mon profil" name={p.firstName}>
      <div className="pm-profile__stats">
        <div>
          <strong
            className={
              host && summary.data.averageRating == null
                ? "is-pending"
                : undefined
            }
          >
            {host
              ? summary.data.averageRating == null
                ? "À venir"
                : `${summary.data.averageRating.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5`
              : summary.data.mealsAttended}
          </strong>
          <span>{host ? "Note moyenne" : "Repas partagés"}</span>
        </div>
        <div>
          <strong>
            {host ? summary.data.mealsHosted : summary.data.hostsMet}
          </strong>
          <span>{host ? "Repas partagés" : "Hôtes rencontrés"}</span>
        </div>
        <div>
          <strong>
            {host ? summary.data.guestsMet : summary.data.cuisinesDiscovered}
          </strong>
          <span>{host ? "Invités rencontrés" : "Cuisines découvertes"}</span>
        </div>
      </div>
      <div className="pm-profile__columns">
        <aside className="pm-profile__sidebar">
          <section className="pm-profile__aside-card">
            <h3>Ce que voient les {host ? "invités" : "hôtes"}</h3>
            <p>
              Votre profil public aide les autres membres à mieux vous
              connaître.
            </p>
            <ul>
              {[
                "Prénom et initiale",
                "Présentation et intérêts publics",
                "Jamais : coordonnées et adresse exacte",
              ].map((label, i) => (
                <li key={label}>
                  <span className={i === 2 ? "is-private" : ""}>
                    <img
                      src={
                        i === 2 ? "/account/c514b.svg" : "/account/af22f.svg"
                      }
                      alt=""
                    />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          </section>
        </aside>
        <div className="pm-profile__details">
          <ProfileDetails profile={p} email={summary.data.email} host={host} />
          {host &&
            (summary.data.isHost ? (
              <>
                <HostDefaults />
                <TableForm />
              </>
            ) : (
              <section className="pm-profile__card">
                <h2>Devenir hôte</h2>
                <p>Présentez votre table et préparez votre espace hôte.</p>
                <a className="pm-button pm-button--red" href="#/candidature">
                  Commencer ma candidature
                </a>
              </section>
            ))}
        </div>
      </div>
    </Shell>
  );
}

function HostDefaults() {
  const state = useLoad<{
    application: {
      details: { capacity: number; priceCents: number; days: string[] };
    } | null;
  }>("/me/host-application");
  if (!state.data)
    return <LoadState error={state.error} retry={state.reload} />;
  const details = state.data.application?.details;
  return (
    <section className="pm-profile__card">
      <h3>Vos paramètres d’accueil</h3>
      {details ? (
        <p>
          {details.capacity} personnes maximum ·{" "}
          {(details.priceCents / 100).toLocaleString("fr-FR", {
            style: "currency",
            currency: "EUR",
          })}{" "}
          par personne en moyenne
          <br />
          Disponibilités : {details.days.join(", ")}
        </p>
      ) : (
        <p>Complétez vos paramètres pour préparer vos prochains repas.</p>
      )}
      <a className="pm-history__link" href="#/candidature">
        Modifier mes informations d’hôte
      </a>
    </section>
  );
}
function TableForm() {
  const state = useLoad<{ table: Partial<Table> }>("/me/table");
  const [savedTable, setSavedTable] = useState<Table | null>(null);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const mobile = useMobile();
  const fields = useRef<HTMLDivElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  const collapsed = mobile && !editing;
  if (!state.data)
    return <LoadState error={state.error} retry={state.reload} />;
  const t = savedTable ?? state.data.table;
  return (
    <section className="pm-profile__section">
      {collapsed && (
        <>
          <h2>Ma table</h2>
          <div className="pm-profile__card pm-profile__table-summary">
            {(
              [
                ["Spécialités", t.specialties],
                ["Régimes possibles", t.supportedDiets],
                ["Langues parlées", t.languages],
              ] as const
            ).map(([label, values]) => (
              <div key={label}>
                <h3>{label}</h3>
                <p>
                  {values?.length
                    ? values.map((value) => <span key={value}>{value}</span>)
                    : "Non renseigné"}
                </p>
              </div>
            ))}
            <div>
              <h3>Infos complémentaires</h3>
              <p>{t.additionalInformation || "Non renseigné"}</p>
            </div>
            <div className="pm-profile__actions">
              <button
                type="button"
                ref={edit}
                className="pm-profile__edit"
                aria-label="Modifier ma table"
                onClick={() => {
                  setSaved(false);
                  setEditing(true);
                  requestAnimationFrame(() =>
                    fields.current?.querySelector("input")?.focus(),
                  );
                }}
              >
                <img src="/account/ce5a3.svg" alt="" />
              </button>
            </div>
            {saved && <p role="status">Enregistré.</p>}
          </div>
        </>
      )}
      <div hidden={collapsed} ref={fields} onInput={() => setEditing(true)}>
        <ActionForm
          submit={async (data) => {
            const { table } = await api<{ table: Table }>(
              "/me/table",
              json("PUT", {
                specialties: tags(data.get("specialties")),
                supportedDiets: tags(data.get("supportedDiets")),
                languages: tags(data.get("tableLanguages")),
                additionalInformation: String(
                  data.get("additionalInformation"),
                ),
                address: data.get("street")
                  ? {
                      street: String(data.get("street")),
                      postalCode: String(data.get("postalCode")),
                      city: String(data.get("tableCity")),
                      instructions: String(data.get("instructions")),
                    }
                  : null,
              }),
            );
            setSavedTable(table);
            setSaved(true);
            setEditing(false);
            if (mobile) requestAnimationFrame(() => edit.current?.focus());
          }}
        >
          <h2>Ma table</h2>
          <p>
            Votre adresse est réservée aux invités dont la réservation est
            acceptée.
          </p>
          <Field
            name="specialties"
            label="Spécialités (virgules)"
            value={t.specialties?.join(", ")}
            maxLength={1944}
          />
          <Field
            name="supportedDiets"
            label="Régimes proposés (virgules)"
            value={t.supportedDiets?.join(", ")}
            maxLength={1944}
          />
          <Field
            name="tableLanguages"
            label="Langues de la table (virgules)"
            value={t.languages?.join(", ")}
            required
            maxLength={1944}
          />
          <Field
            name="additionalInformation"
            label="Informations complémentaires"
            value={t.additionalInformation}
            maxLength={1000}
          />
          <Field
            name="street"
            label="Rue (laisser vide pour retirer l'adresse)"
            value={t.address?.street}
            maxLength={200}
          />
          <Field
            name="postalCode"
            label="Code postal"
            value={t.address?.postalCode}
            maxLength={20}
          />
          <Field
            name="tableCity"
            label="Ville de la table"
            value={t.address?.city}
          />
          <Field
            name="instructions"
            label="Instructions d'accès"
            value={t.address?.instructions}
            maxLength={500}
          />
        </ActionForm>
      </div>
    </section>
  );
}

export function ConnectedExplorer() {
  return <ExplorerPage />;
}

const money = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 0,
  });

function ExperienceHost({ card }: { card: Card }) {
  return (
    <section className="pm-experience__section">
      <h2>Votre hôte</h2>
      <div className="pm-experience__host">
        <span className="pm-experience__stamp" aria-hidden="true">
          Hôte
        </span>
        <div>
          <span className="pm-messages__avatar" aria-hidden="true">
            {card.firstName.slice(0, 1)}
          </span>
          <h3>{card.firstName}</h3>
        </div>
        <dl>
          {card.reviewCount != null && (
            <div>
              <dt>Avis</dt>
              <dd>{card.reviewCount}</dd>
            </div>
          )}
          {card.averageRating != null && (
            <div>
              <dt>Note moyenne</dt>
              <dd>
                {card.averageRating.toLocaleString("fr-FR", {
                  maximumFractionDigits: 1,
                })}
              </dd>
            </div>
          )}
          {card.guestsWelcomed != null && (
            <div>
              <dt>Invités accueillis</dt>
              <dd>{card.guestsWelcomed}</dd>
            </div>
          )}
        </dl>
      </div>
      <dl className="pm-experience__about">
        {!!card.languages?.length && (
          <div>
            <dt>Langues</dt>
            <dd>{card.languages.join(", ")}</dd>
          </div>
        )}
        <div>
          <dt>Cuisine</dt>
          <dd>{card.kind}</dd>
        </div>
        <div>
          <dt>Ambiance</dt>
          <dd>{card.ambience}</dd>
        </div>
        {!!card.themes?.length && (
          <div>
            <dt>Autour de la table</dt>
            <dd>{card.themes.join(", ")}</dd>
          </div>
        )}
      </dl>
      {card.description && <p>{card.description}</p>}
      <a
        className="pm-button pm-button--outline"
        href={`#/messages/${encodeURIComponent(card.hostId)}`}
      >
        Contacter
      </a>
    </section>
  );
}

export function Experience({
  hostId,
  contextId,
}: {
  hostId: string;
  contextId: string;
}) {
  const state = useLoad<Card>(
    `/profiles/${encodeURIComponent(hostId)}/contexts/${encodeURIComponent(contextId)}`,
  );
  return (
    <div className="app pm-inner-page">
      <HomeHeader />
      <main id="contenu-principal" tabIndex={-1} className="pm-experience">
        <nav aria-label="Fil d’Ariane" className="pm-experience__breadcrumb">
          <a href="#accueil">Accueil</a>
          <span>/</span>
          <a href="#/explorer">Explorer</a>
          <span>/</span>
          <span>{state.data?.firstName || "Expérience"}</span>
        </nav>
        <a
          className="pm-experience__back"
          href="#/explorer"
          aria-label="Retour à Explorer"
        >
          <img src="/ready/54d67.svg" alt="" />
        </a>
        {!state.data ? (
          <LoadState error={state.error} retry={state.reload} />
        ) : (
          <div className="pm-experience__layout">
            <div className="pm-experience__details">
              <header className="pm-experience__hero">
                {state.data.coverImage && (
                  <img
                    className="pm-experience__cover"
                    src={state.data.coverImage}
                    alt=""
                  />
                )}
                <h1>{state.data.contextTitle}</h1>
                <p>
                  <strong>{state.data.firstName}</strong>
                  {state.data.isVerified && (
                    <span className="pm-experience__verified">
                      <img src="/account/447fc.svg" alt="" /> Hôte vérifié
                    </span>
                  )}
                </p>
                {state.data.averageRating != null && (
                  <p>
                    <span aria-hidden="true">★ </span>
                    {state.data.averageRating.toLocaleString("fr-FR", {
                      maximumFractionDigits: 1,
                    })}{" "}
                    · {state.data.reviewCount || 0} avis
                  </p>
                )}
                <p>
                  {[state.data.neighborhood, state.data.city]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                {state.data.guestsWelcomed != null && (
                  <p>{state.data.guestsWelcomed} invités accueillis</p>
                )}
              </header>
              <section className="pm-experience__section">
                <div className="pm-experience__menu-heading">
                  <h2>{state.data.menu?.length ? "Le menu" : "Le repas"}</h2>
                  {state.data.contributionCents != null && (
                    <strong>
                      {money(state.data.contributionCents)} par personne
                    </strong>
                  )}
                </div>
                {state.data.mealDescription && (
                  <p>{state.data.mealDescription}</p>
                )}
                {!!state.data.menu?.length && (
                  <div className="pm-experience__menu">
                    {state.data.menu.map((dish, index) => (
                      <article key={index}>
                        {dish.photo && (
                          <img
                            src={dish.photo}
                            alt={dish.title}
                            loading="lazy"
                          />
                        )}
                        <div>
                          <span className="pm-sr-only">
                            {courseLabels[dish.course]}
                          </span>
                          <h3>{dish.title}</h3>
                          <p>{dish.description}</p>
                          {!!dish.diets?.length && (
                            <p className="pm-experience__allergens">
                              {dish.diets.join(" · ")}
                            </p>
                          )}
                          {dish.allergens.length > 0 && (
                            <p className="pm-experience__allergens">
                              Allergènes : {dish.allergens.join(", ")}
                            </p>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
                <p>
                  Pour les informations complémentaires et les allergènes,{" "}
                  <a
                    className="pm-history__link"
                    href={`#/messages/${encodeURIComponent(hostId)}`}
                  >
                    contactez l’hôte
                  </a>
                  .
                </p>
              </section>
              <BookingTicket key={contextId} card={state.data} />
              <ExperienceReviews
                hostId={hostId}
                rating={state.data.averageRating}
                count={state.data.reviewCount}
              />
              <section className="pm-experience__section">
                <h2>À savoir avant de venir</h2>
                <div className="pm-experience__facts">
                  <div>
                    <h3>Lieu du repas</h3>
                    <p>
                      {state.data.city}
                      {state.data.neighborhood &&
                        ` · ${state.data.neighborhood}`}
                    </p>
                    <p>
                      L’adresse est visible dans votre réservation une fois
                      acceptée.
                    </p>
                  </div>
                  <div>
                    <h3>Contraintes alimentaires</h3>
                    <p>
                      Contactez l’hôte pour préciser vos besoins avant de
                      réserver.
                    </p>
                  </div>
                </div>
                {!!state.data.houseRules?.length && (
                  <div>
                    <h3>Règles de la maison</h3>
                    <p>
                      {state.data.houseRules
                        .map(
                          (rule) =>
                            ({
                              pets: "Animaux acceptés",
                              smoking: "Fumeur accepté",
                              accessible:
                                "Accessible aux personnes à mobilité réduite",
                            })[rule],
                        )
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                )}
              </section>
              <ExperienceHost card={state.data} />
            </div>
          </div>
        )}
      </main>
      <HomeFooter />
    </div>
  );
}

function BookingTicket({ card }: { card: Card }) {
  const available =
    card.slots?.filter((slot) => slot.remainingPlaces > 0) || [];
  const [selectedId, setSelectedId] = useState(available[0]?.id || "");
  const [partySize, setPartySize] = useState(1);
  const selected = available.find((slot) => slot.id === selectedId);
  const validSize =
    selected &&
    Number.isInteger(partySize) &&
    partySize > 0 &&
    partySize <= selected.remainingPlaces;
  const unitPrice = card.contributionCents ?? 0;
  return (
    <aside className="pm-ticket">
      <h2>PlateMate</h2>
      <div className="pm-ticket__meal">
        <div>
          <span>Table</span> Chez {card.firstName}
        </div>
        <strong>{card.contextTitle}</strong>
      </div>
      {!selected ? (
        <p>Aucun créneau disponible.</p>
      ) : (
        <ActionForm
          submitLabel="Réserver ce repas"
          success="Demande envoyée à l’hôte. Retrouvez-la dans Mes repas."
          submit={(data) =>
            api(
              "/bookings",
              json("POST", {
                slotId: selected.id,
                partySize: Number(data.get("partySize")),
              }),
            )
          }
        >
          <fieldset className="pm-ticket__dates">
            <legend>Choisir une date</legend>
            {available.map((slot) => (
              <label key={slot.id}>
                <input
                  type="radio"
                  name="slot"
                  value={slot.id}
                  checked={selected.id === slot.id}
                  onChange={() => {
                    setSelectedId(slot.id);
                    setPartySize(1);
                  }}
                />
                <time dateTime={slot.startsAt}>
                  {new Date(slot.startsAt).toLocaleString("fr-FR", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
                <small>
                  {slot.remainingPlaces} <span aria-hidden="true">pl.</span>
                  <span className="pm-sr-only">places disponibles</span>
                </small>
              </label>
            ))}
          </fieldset>
          <div className="pm-ticket__guests">
            <label htmlFor="party-size">Invités</label>
            <button
              type="button"
              aria-label="Retirer un invité"
              disabled={partySize <= 1}
              onClick={() => setPartySize(partySize - 1)}
            >
              −
            </button>
            <input
              id="party-size"
              name="partySize"
              type="number"
              min={1}
              max={selected.remainingPlaces}
              value={partySize || ""}
              required
              onChange={(event) => setPartySize(Number(event.target.value))}
            />
            <button
              type="button"
              aria-label="Ajouter un invité"
              disabled={partySize >= selected.remainingPlaces}
              onClick={() => setPartySize(partySize + 1)}
            >
              +
            </button>
          </div>
          <div className="pm-ticket__line">
            <span>Prix par personne</span>
            <strong>{money(unitPrice)}</strong>
          </div>
          <div className="pm-ticket__total" aria-live="polite">
            <span>Total</span>
            <strong>
              {validSize ? money(unitPrice * partySize) : "À préciser"}
            </strong>
          </div>
          <p className="pm-ticket__help">
            La réservation est soumise à la confirmation de l’hôte.
          </p>
        </ActionForm>
      )}
      <a className="pm-history__link" href="#/mes-repas/invite">
        Voir mes demandes
      </a>
    </aside>
  );
}

function ExperienceReviews({
  hostId,
  rating,
  count,
}: {
  hostId: string;
  rating?: number | null;
  count?: number;
}) {
  const [sort, setSort] = useState("recent");
  const [offset, setOffset] = useState(0);
  const state = useLoad<{
    items: {
      authorFirstName: string;
      rating: number;
      comment: string;
      createdAt: string;
    }[];
    nextOffset: number | null;
  }>(
    `/profiles/${encodeURIComponent(hostId)}/reviews?sort=${sort}&offset=${offset}&limit=4`,
  );
  return (
    <section className="pm-experience__section">
      <div className="pm-experience__review-heading">
        <h2>
          {rating != null
            ? `${rating.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} · ${count || 0} avis`
            : "Les avis"}
        </h2>
        <label>
          <img src="/explorer/0c500.svg" alt="" />{" "}
          {sort === "recent"
            ? "Trier"
            : sort === "highest"
              ? "Meilleures notes"
              : "Notes les plus basses"}
          <select
            aria-label="Trier les avis"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setOffset(0);
            }}
          >
            <option value="recent">Plus récents</option>
            <option value="highest">Meilleures notes</option>
            <option value="lowest">Notes les plus basses</option>
          </select>
        </label>
      </div>
      {!state.data ? (
        <LoadState error={state.error} retry={state.reload} />
      ) : (
        <>
          {state.data.items.length === 0 ? (
            <p>Aucun avis pour le moment.</p>
          ) : (
            <div className="pm-experience__reviews">
              {state.data.items.map((review, index) => (
                <article key={`${review.createdAt}-${index}`}>
                  <header>
                    <span className="pm-experience__initial" aria-hidden="true">
                      {review.authorFirstName?.slice(0, 1) || "?"}
                    </span>
                    <div>
                      <strong>{review.authorFirstName}</strong>
                      <time dateTime={review.createdAt}>
                        {new Date(review.createdAt).toLocaleDateString(
                          "fr-FR",
                          { dateStyle: "medium" },
                        )}
                      </time>
                    </div>
                    <span
                      className="pm-experience__stars"
                      role="img"
                      aria-label={`${review.rating} sur 5`}
                    >
                      {"★".repeat(review.rating)}
                      {"☆".repeat(5 - review.rating)}
                    </span>
                  </header>
                  <p>{review.comment}</p>
                </article>
              ))}
            </div>
          )}
          <nav
            aria-label="Pages des avis"
            className="pm-experience__review-pages"
          >
            {offset > 0 && (
              <button
                type="button"
                className="pm-history__link"
                onClick={() => setOffset(Math.max(0, offset - 4))}
              >
                Avis précédents
              </button>
            )}
            {state.data.nextOffset != null && (
              <button
                type="button"
                className="pm-button pm-button--red"
                onClick={() => setOffset(state.data!.nextOffset!)}
              >
                Voir plus d’avis
              </button>
            )}
          </nav>
        </>
      )}
    </section>
  );
}

export function ConnectedMeals({ host = false }: { host?: boolean }) {
  const [offset, setOffset] = useState(0);
  const state = useLoad<MealResponse>(
    `/me/meals?view=${host ? "host" : "guest"}&offset=${offset}`,
  );
  const bookings = useLoad<{ items: Booking[] }>(
    `/me/bookings?view=${host ? "host" : "guest"}`,
  );
  const reload = () => {
    state.reload();
    bookings.reload();
  };
  return (
    <Shell
      title={host ? "Les repas que j'accueille" : "Mes repas invités"}
      toolbarActions={
        host && state.data?.isHost ? (
          <a
            className="pm-button pm-button--yellow pm-history__create"
            href="#/creer-repas"
          >
            Créer un repas <img src="/account/2ea4d.svg" alt="" />
          </a>
        ) : undefined
      }
    >
      {!state.data || !bookings.data ? (
        <LoadState error={state.error || bookings.error} retry={reload} />
      ) : (
        <>
          {host && !state.data.isHost && (
            <MealEmpty
              title="Devenez hôte"
              description="Vous êtes invité, mais vous n’avez pas encore de compte hôte. Créez-le pour proposer vos repas et inviter vos convives."
              icon="49d80"
              href="#/mon-profil/hote"
              action="Devenir hôte"
            />
          )}
          {host && state.data.isHost && (
            <>
              <MealDraftList />
            </>
          )}
          {(!host || state.data.isHost) && (
            <div className="pm-meals__sections">
              {(
                [
                  ["upcoming", host ? "À venir" : "Prochain repas"],
                  ["past", "Passés"],
                  ["cancelled", "Annulés et remboursés"],
                ] as const
              )
                .filter(([section]) => !host || section !== "cancelled")
                .map(([section, title]) => (
                  <section className="pm-meals__section" key={section}>
                    <h2>{title}</h2>
                    {host &&
                      section === "upcoming" &&
                      state.data!.sections.upcoming[0] && (
                        <p className="pm-history__next">
                          Prochain repas :{" "}
                          <button
                            type="button"
                            className="pm-history__link"
                            onClick={() =>
                              document
                                .getElementById(
                                  `meal-${state.data!.sections.upcoming[0].slotId}`,
                                )
                                ?.scrollIntoView({ block: "center" })
                            }
                          >
                            {state.data!.sections.upcoming[0].title}
                          </button>
                        </p>
                      )}
                    {!state.data!.sections[section].length && (
                      <MealEmpty
                        title={
                          section === "upcoming"
                            ? "Aucun repas à venir"
                            : section === "past"
                              ? "Aucun repas passé"
                              : "Aucun repas annulé"
                        }
                        description={
                          section === "upcoming"
                            ? host
                              ? "Proposez votre prochain repas et accueillez vos convives."
                              : "Vous n’avez pas encore de table réservée. Trouvez un hôte qui partage vos centres d’intérêt."
                            : section === "past"
                              ? "Vos repas passés apparaîtront ici."
                              : "Les repas annulés et leurs remboursements apparaîtront ici."
                        }
                        icon={
                          section === "upcoming"
                            ? "58e08"
                            : section === "past"
                              ? "e0d5a"
                              : "76507"
                        }
                        href={
                          section === "upcoming" && !host
                            ? "#/explorer"
                            : undefined
                        }
                        action="Explorer les expériences"
                      />
                    )}
                    {state.data!.sections[section].length > 0 && (
                      <div
                        className={
                          section === "upcoming" && !host
                            ? "pm-history__reservations"
                            : "pm-history__list"
                        }
                      >
                        {state.data!.sections[section].map((meal) => (
                          <MealCard
                            key={meal.id || meal.slotId}
                            meal={meal}
                            host={host}
                            section={section}
                            bookings={bookings.data!.items}
                            after={reload}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                ))}
            </div>
          )}
          {offset > 0 && (
            <button onClick={() => setOffset(Math.max(0, offset - 50))}>
              Repas précédents
            </button>
          )}
          {Object.values(state.data.sections).flat().length === 50 && (
            <button onClick={() => setOffset(offset + 50)}>
              Repas suivants
            </button>
          )}
        </>
      )}
    </Shell>
  );
}

function MealEmpty({
  title,
  description,
  icon,
  href,
  action,
}: {
  title: string;
  description: string;
  icon: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="pm-meals__empty">
      <span className="pm-meals__icon">
        <img src={`/account/${icon}.svg`} alt="" />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {href && (
        <a className="pm-button pm-button--yellow" href={href}>
          {action}
          <img src="/account/eb2be.svg" alt="" />
        </a>
      )}
    </div>
  );
}

function MealCard({
  meal,
  host,
  section,
  bookings,
  after,
}: {
  meal: Meal;
  host: boolean;
  section: "upcoming" | "past" | "cancelled";
  bookings: Booking[];
  after: () => void;
}) {
  const [showGuests, setShowGuests] = useState(false);
  const { profile } = useSession();
  const commonInterests = (meal.hostPublicInterests || []).filter((interest) =>
    profile?.publicInterests.includes(interest),
  ).length;
  const moment = new Date(meal.startsAt);
  const active = bookings.filter(
    (booking) =>
      ["pending", "accepted"].includes(booking.status) &&
      (host ? booking.slotId === meal.slotId : booking.id === meal.id),
  );
  const menu =
    meal.hostId && meal.contextId
      ? `#/experience/${encodeURIComponent(meal.hostId)}/${encodeURIComponent(meal.contextId)}`
      : undefined;
  const hostName = [
    meal.hostFirstName,
    meal.hostLastInitial && `${meal.hostLastInitial}.`,
  ]
    .filter(Boolean)
    .join(" ");
  if (section === "upcoming" && !host)
    return (
      <article className="pm-history__upcoming">
        <div className="pm-history__booking">
          <div>
            <span
              className={`pm-history__confirmed${meal.status === "pending" ? " is-pending" : ""}`}
            >
              {meal.status === "accepted" && (
                <img src="/account/447fc.svg" alt="" />
              )}
              {meal.status === "accepted"
                ? "Confirmé"
                : statusLabel[meal.status || "pending"]}
            </span>
            <h3>{meal.title}</h3>
            <p>
              <time dateTime={meal.startsAt}>{date(meal.startsAt)}</time>
            </p>
          </div>
          <div>
            {hostName && (
              <div className="pm-history__host">
                <span aria-hidden="true">
                  {meal.hostFirstName?.slice(0, 1)}
                  {meal.hostLastInitial}
                </span>
                <div>
                  <strong>{hostName}</strong>
                  <p>
                    {meal.hostRating != null && (
                      <>
                        <img src="/account/6c36e.svg" alt="Note moyenne" />
                        {meal.hostRating.toLocaleString("fr-FR", {
                          maximumFractionDigits: 1,
                        })}{" "}
                        ·{" "}
                      </>
                    )}
                    {meal.hostMealsHosted != null &&
                      `${meal.hostMealsHosted} repas partagé${meal.hostMealsHosted === 1 ? "" : "s"} · `}
                    {commonInterests} intérêt{commonInterests === 1 ? "" : "s"}{" "}
                    en commun
                  </p>
                </div>
              </div>
            )}
            {meal.address && (
              <address>
                <strong>Adresse</strong>
                <span>
                  {meal.address.street}, {meal.address.postalCode}{" "}
                  {meal.address.city}
                </span>
                {meal.address.instructions && (
                  <span>{meal.address.instructions}</span>
                )}
              </address>
            )}
            <div className="pm-history__buttons">
              {meal.hostId && (
                <a
                  className="pm-button pm-button--red"
                  href={`#/messages/${encodeURIComponent(meal.hostId)}`}
                >
                  Écrire à {meal.hostFirstName || "l’hôte"}
                </a>
              )}
              {menu && (
                <a className="pm-history__link" href={menu}>
                  Voir le menu
                </a>
              )}
            </div>
          </div>
        </div>
        {meal.id && active[0] && (
          <aside className="pm-history__cancellation">
            <h3>
              {active[0].status === "accepted" &&
              active[0].amountCents > 0 &&
              active[0].paymentIntentStatus !== "paid"
                ? "Ma réservation"
                : "Annulation"}
            </h3>
            <BookingActions booking={active[0]} host={false} after={after} />
            {["pending", "accepted"].includes(meal.status || "") && (
              <details>
                <summary>Partage des allergies</summary>
                <AllergyConsent bookingId={meal.id} />
              </details>
            )}
          </aside>
        )}
      </article>
    );
  return (
    <article className="pm-history__row" id={`meal-${meal.slotId}`}>
      <div
        className={
          host && section === "upcoming" ? "pm-history__meal" : undefined
        }
      >
        {host && section === "upcoming" && (
          <time dateTime={meal.startsAt} className="pm-history__date">
            <span>
              {moment.toLocaleDateString("fr-FR", { weekday: "short" })}
            </span>
            <strong>{moment.getDate()}</strong>
            <span>
              {moment.toLocaleDateString("fr-FR", { month: "short" })}
            </span>
          </time>
        )}
        <div>
          <h3>{meal.title}</h3>
          <p>
            <time dateTime={meal.startsAt}>
              {host && section === "upcoming"
                ? moment.toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : moment.toLocaleDateString("fr-FR", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
            </time>
            {hostName && ` · Hôte : ${hostName}`}
            {section === "cancelled" &&
              ` · ${meal.cancelledBy === "host" ? "Annulée par l’hôte" : meal.cancelledBy === "guest" ? "Annulée par vous" : statusLabel[meal.status || "cancelled"]}`}
            {host &&
              section === "past" &&
              ` · ${meal.confirmedPlaces || 0} invité${meal.confirmedPlaces === 1 ? "" : "s"}`}
          </p>
          {host && section === "upcoming" && (
            <span
              className={`pm-history__status${meal.capacity && (meal.confirmedPlaces || 0) >= meal.capacity ? " is-full" : ""}`}
            >
              {meal.capacity && (meal.confirmedPlaces || 0) >= meal.capacity
                ? "Complet"
                : `Invités : ${meal.confirmedPlaces || 0}/${meal.capacity || 0}`}
            </span>
          )}
        </div>
      </div>
      {host && section === "upcoming" && (
        <details
          className="pm-history__guests"
          onToggle={(event) => setShowGuests(event.currentTarget.open)}
        >
          <summary className="pm-button pm-button--outline">
            Voir les invités
          </summary>
          {showGuests && (
            <>
              <Guests slotId={meal.slotId} />
              {active.map((booking) => (
                <BookingActions
                  key={booking.id}
                  booking={booking}
                  host
                  after={after}
                />
              ))}
            </>
          )}
        </details>
      )}
      {host && section === "past" && (
        <a
          className="pm-history__link"
          href={`#/apres-repas/hote/${meal.slotId}`}
        >
          Bilan du repas
        </a>
      )}
      {!host &&
        section === "past" &&
        meal.id &&
        ["accepted", "completed"].includes(meal.status || "") &&
        (meal.myRating ? (
          <span
            className="pm-history__rating"
            aria-label={`Votre note : ${meal.myRating} sur 5`}
          >
            {Array.from({ length: meal.myRating }, (_, i) => (
              <img key={i} src="/account/6c36e.svg" alt="" />
            ))}
          </span>
        ) : (
          <a
            className="pm-history__link"
            href={`#/apres-repas/invite/${meal.id}`}
          >
            Noter l’hôte
          </a>
        ))}
      {!!meal.refundedCents && (
        <span className="pm-history__refund">
          Remboursé{" "}
          {(meal.refundedCents / 100).toLocaleString("fr-FR", {
            style: "currency",
            currency: "EUR",
          })}
        </span>
      )}
      {section === "past" && active.length > 0 && (
        <details className="pm-history__manage">
          <summary className="pm-history__link">
            {host ? "Gérer les réservations" : "Gérer ma réservation"}
          </summary>
          {active.map((booking) => (
            <BookingActions
              key={booking.id}
              booking={booking}
              host={host}
              after={after}
            />
          ))}
          {!host && meal.id && (
            <details>
              <summary>Partage des allergies</summary>
              <AllergyConsent bookingId={meal.id} />
            </details>
          )}
        </details>
      )}
    </article>
  );
}

function Guests({ slotId }: { slotId: string }) {
  const state = useLoad<{
    guests: { firstName: string; partySize: number }[];
    pendingRequests: number;
  }>(`/me/slots/${encodeURIComponent(slotId)}/guests`);
  if (!state.data)
    return <LoadState error={state.error} retry={state.reload} />;
  return (
    <div className="pm-history__guest-list">
      {state.data.guests.length === 0 ? (
        <p>Aucun invité confirmé.</p>
      ) : (
        <ul>
          {state.data.guests.map((guest, index) => (
            <li key={index}>
              {guest.firstName} · {guest.partySize}{" "}
              {guest.partySize > 1 ? "places" : "place"}
            </li>
          ))}
        </ul>
      )}
      {state.data.pendingRequests > 0 && (
        <p>{state.data.pendingRequests} demandes en attente.</p>
      )}
    </div>
  );
}

function BookingActions({
  booking: b,
  host,
  after,
}: {
  booking: Booking;
  host: boolean;
  after: () => void;
}) {
  const actions =
    b.status === "pending"
      ? host
        ? ["accepted", "declined"]
        : ["cancelled"]
      : b.status === "accepted"
        ? host
          ? Date.parse(b.startsAt) <= Date.now()
            ? ["completed", "cancelled"]
            : ["cancelled"]
          : ["cancelled"]
        : [];
  return (
    <article className="pm-history__booking-controls" data-booking-id={b.id}>
      {host && <h4>{b.counterpartName}</h4>}
      <p>
        {b.partySize} place{b.partySize === 1 ? "" : "s"}
        {host && ` · ${statusLabel[b.status]}`}
      </p>
      {!host && b.paymentIntentStatus === "paid" && (
        <p>
          Paiement enregistré :{" "}
          {(b.amountCents / 100).toLocaleString("fr-FR", {
            style: "currency",
            currency: "EUR",
          })}
          . En cas d’annulation, il sera recrédité sur votre portefeuille.
        </p>
      )}
      {host && actions.length > 0 && (
        <ActionForm
          after={after}
          submit={(data) =>
            api(
              `/bookings/${b.id}/status`,
              json("PATCH", { status: data.get("status") }),
            )
          }
        >
          <label>
            Action
            <select name="status">
              {actions.map((status) => (
                <option value={status} key={status}>
                  {
                    (
                      {
                        accepted: "Accepter",
                        declined: "Refuser",
                        cancelled: "Annuler",
                        completed: "Marquer terminé",
                      } as Record<string, string>
                    )[status]
                  }
                </option>
              ))}
            </select>
          </label>
        </ActionForm>
      )}
      {!host && actions.length > 0 && (
        <details className="pm-history__cancel">
          <summary className="pm-history__link">Annuler</summary>
          <ActionForm
            after={after}
            submitLabel="Confirmer l’annulation"
            success="Réservation annulée."
            submit={() =>
              api(
                `/bookings/${b.id}/status`,
                json("PATCH", { status: "cancelled" }),
              )
            }
          >
            <p>
              Annuler votre réservation pour « {b.contextTitle} » le{" "}
              {date(b.startsAt)} ?
              {b.paymentIntentStatus === "paid" &&
                ` Le paiement de ${(b.amountCents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" })} sera recrédité sur votre portefeuille.`}
            </p>
          </ActionForm>
        </details>
      )}
      {host && b.status === "accepted" && <SharedAllergies bookingId={b.id} />}
      {!host &&
        b.status === "accepted" &&
        b.paymentIntentStatus !== "paid" &&
        b.amountCents > 0 && (
          <ActionForm
            after={after}
            success="Paiement enregistré."
            submitLabel="Payer avec mon portefeuille"
            submit={() =>
              api(`/bookings/${b.id}/payment-intent`, { method: "POST" })
            }
          >
            <p>
              Régler{" "}
              {(b.amountCents / 100).toLocaleString("fr-FR", {
                style: "currency",
                currency: "EUR",
              })}{" "}
              avec le solde de votre portefeuille.
            </p>
          </ActionForm>
        )}
    </article>
  );
}
function AllergyConsent({ bookingId }: { bookingId: string }) {
  const state = useLoad<{ consent: { allergies: string[] } | null }>(
    `/bookings/${bookingId}/allergy-consent`,
  );
  if (!state.data)
    return <LoadState error={state.error} retry={state.reload} />;
  return (
    <ActionForm
      after={state.reload}
      submit={(data) =>
        api(
          `/bookings/${bookingId}/allergy-consent`,
          json("PUT", { consent: data.get("share") === "on" }),
        )
      }
    >
      <label>
        <input
          key={String(!!state.data.consent)}
          type="checkbox"
          name="share"
          defaultChecked={!!state.data.consent}
        />{" "}
        Partager mes allergies avec l'hôte de ce repas une fois la réservation
        acceptée
      </label>
    </ActionForm>
  );
}
function SharedAllergies({ bookingId }: { bookingId: string }) {
  const state = useLoad<{ allergies: string[] | null }>(
    `/bookings/${bookingId}/shared-allergies`,
  );
  if (!state.data)
    return <LoadState error={state.error} retry={state.reload} />;
  return (
    <p>
      {state.data.allergies
        ? `Allergies partagées : ${state.data.allergies.join(", ") || "aucune renseignée"}`
        : "Aucun partage d'allergies autorisé."}
    </p>
  );
}
function MealDraftList() {
  const state = useLoad<{
    items: { id: string; title: string | null; updatedAt: string }[];
  }>("/me/meal-drafts");
  if (!state.data)
    return <LoadState error={state.error} retry={state.reload} />;
  if (!state.data.items.length) return null;
  return (
    <section className="pm-meals__section">
      <h2>Mes brouillons</h2>
      <div className="pm-history__list">
        {state.data.items.map((draft) => (
          <article className="pm-history__row" key={draft.id}>
            <div>
              <h3>{draft.title || "Repas sans titre"}</h3>
              <p>Enregistré le {date(draft.updatedAt)}</p>
            </div>
            <a
              className="pm-button pm-button--outline"
              href={`#/creer-repas/${draft.id}`}
            >
              Reprendre
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}

export function ConnectedLogin() {
  const { user, error, retry, loading } = useSession();
  const [loginError] = useState(() => {
    const code = new URLSearchParams(window.location.search).get("auth_error");
    return code === "email_not_verified"
      ? "Vérifiez votre adresse e-mail : ouvrez le lien reçu d’Auth0, puis reconnectez-vous. Consultez aussi vos courriers indésirables."
      : code === "invalid_login"
        ? "La connexion n’a pas abouti. Le lien a peut-être expiré ou la demande a été annulée. Relancez la connexion pour réessayer."
        : code === "identity_provider_unavailable"
          ? "Le service de connexion est temporairement indisponible. Réessayez dans quelques instants."
          : "";
  });
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("auth_error");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);
  return (
    <div className="app pm-inner-page">
      <HomeHeader />
      <main id="contenu-principal" tabIndex={-1} className="pm-login">
        <header>
          <h1>Connexion</h1>
          <p>Connectez-vous pour retrouver vos hôtes préférés</p>
        </header>
        <section className="pm-form-card" aria-label="Connexion">
          {loading ? (
            <p role="status">Chargement.</p>
          ) : user ? (
            <a className="pm-button" href="#/mon-profil/invite">
              Ouvrir mon profil
            </a>
          ) : (
            <>
              {loginError && <p role="alert">{loginError}</p>}
              {error && (
                <div>
                  <p role="alert">{error}</p>
                  <button className="pm-button" type="button" onClick={retry}>
                    Réessayer
                  </button>
                </div>
              )}
              <div className="pm-login__actions">
                <a className="pm-button" href="/auth/login">
                  Se connecter
                </a>
              </div>
              <p className="pm-login__register">
                Pas encore de compte ? <a href="/auth/register">S'inscrire</a>
              </p>
              <p>
                La connexion et la réinitialisation du mot de passe se font sur
                la page sécurisée Auth0.
              </p>
            </>
          )}
        </section>
      </main>
      <HomeFooter />
    </div>
  );
}
