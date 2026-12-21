import { useState, type FormEvent } from "react";
import { api, ApiError, errorMessage, json } from "../api";
import { courseLabels } from "../meal";
import { HomeHeader } from "../sections/HomeHeader";
import { HomeFooter } from "../sections/HomeFooter";
import { LoadState, useLoad } from "./ConnectedPages";

const reviewCriteria = {
  cuisine: "Cuisine",
  welcome: "Accueil",
  accuracy: "Annonce fidèle",
  ambience: "Ambiance",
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
  portrait?: string;
  demo?: boolean;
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
  mealsHosted?: number;
  publicInterests?: string[];
  supportedDiets?: string[];
  reviewAverages?: Partial<Record<keyof typeof reviewCriteria, number>>;
  contributionCents?: number;
  slots?: {
    id: string;
    startsAt: string;
    remainingPlaces: number;
  }[];
};
const money = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 0,
  });

function ExperienceHost({ card }: { card: Card }) {
  return (
    <section className="pm-experience__section pm-experience__host-section">
      <h2>Votre hôte</h2>
      <div className="pm-experience__host">
        <span className="pm-experience__stamp" aria-hidden="true">
          Hôte
        </span>
        <div>
          <span className="pm-messages__avatar" aria-hidden="true">
            {card.portrait ? (
              <img
                src={card.portrait}
                className="pm-experience__portrait"
                alt=""
              />
            ) : (
              card.firstName.slice(0, 1)
            )}
            {card.isVerified && (
              <img
                className="pm-experience__badge"
                src="/experience/verified.svg"
                alt=""
              />
            )}
          </span>
          <h3>{card.firstName}</h3>
        </div>
        {!card.demo && (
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
            {(card.mealsHosted != null || card.guestsWelcomed != null) && (
              <div>
                <dt>
                  {card.mealsHosted != null
                    ? "Repas organisés"
                    : "Invités accueillis"}
                </dt>
                <dd>{card.mealsHosted ?? card.guestsWelcomed}</dd>
              </div>
            )}
          </dl>
        )}
      </div>
      <dl className="pm-experience__about">
        {!!card.languages?.length && (
          <div>
            <dt>
              <img src="/experience/language.svg" alt="" />
              Langues
            </dt>
            <dd>{card.languages.join(", ")}</dd>
          </div>
        )}
        <div>
          <dt>
            <img src="/experience/cuisine.png" alt="" />
            Cuisine
          </dt>
          <dd>
            {card.kind} · {card.ambience}
          </dd>
        </div>
        {!!card.publicInterests?.length && (
          <div>
            <dt>
              <img src="/experience/interests.svg" alt="" />
              Centres d’intérêt
            </dt>
            <dd>{card.publicInterests.join(", ")}</dd>
          </div>
        )}
      </dl>
      {card.description && <p>{card.description}</p>}
      {!card.demo && (
        <a
          className="pm-button pm-button--outline"
          href={`#/messages/${encodeURIComponent(card.hostId)}`}
        >
          Contacter
        </a>
      )}
    </section>
  );
}

function ExperienceFacts({ card }: { card: Card }) {
  const allergens = [...new Set(card.menu?.flatMap((dish) => dish.allergens))];
  const rules = card.houseRules
    ?.map(
      (rule) =>
        ({
          pets: "Animaux acceptés",
          smoking: "Fumeur accepté",
          accessible: "Accessible aux personnes à mobilité réduite",
        })[rule],
    )
    .filter(Boolean);
  return (
    <section className="pm-experience__section pm-experience__practical">
      <h2>À savoir avant de venir</h2>
      <div className="pm-experience__facts">
        <div>
          <h3>
            <img src="/experience/guest.svg" alt="" />
            Lieu et accès
          </h3>
          <p>
            {[card.neighborhood, card.city].filter(Boolean).join(", ")}.
            L’adresse exacte s’affichera dans Mes repas après acceptation de la
            demande.
          </p>
          {!!rules?.length && <p>{rules.join(" · ")}</p>}
        </div>
        <div>
          <h3>
            <img src="/experience/menu.svg" alt="" />
            Le repas
          </h3>
          <p>
            {(card.menu?.length && card.mealDescription) ||
              [card.kind, card.ambience].filter(Boolean).join(" · ")}
          </p>
          {!!card.themes?.length && <p>À table : {card.themes.join(", ")}.</p>}
        </div>
        <div>
          <h3>
            <img src="/experience/diet.svg" alt="" />
            Régimes et allergènes
          </h3>
          {!!card.supportedDiets?.length && (
            <p>Régimes proposés : {card.supportedDiets.join(", ")}.</p>
          )}
          {!!allergens.length && (
            <p>Allergènes signalés : {allergens.join(", ")}.</p>
          )}
          <p>Une allergie ? Contactez {card.firstName} avant de réserver.</p>
        </div>
        <div>
          <h3>
            <img src="/experience/cancel.svg" alt="" />
            Annulation
          </h3>
          <p>
            Vous pouvez annuler depuis Mes repas.
            {!!card.contributionCents &&
              " Si vous avez déjà payé, le montant est recrédité sur votre portefeuille."}
          </p>
        </div>
      </div>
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
                      {!!state.data.menu?.length && "Menu unique · "}
                      {money(state.data.contributionCents)} par personne
                    </strong>
                  )}
                </div>
                {!state.data.menu?.length && state.data.mealDescription && (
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
                          <h3>
                            {dish.title}
                            {!!dish.diets?.length && (
                              <span className="pm-experience__diets">
                                {dish.diets.map((label) => (
                                  <span key={label} title={label}>
                                    {/^(végétarien(ne)?|vegetarian|vegetarien(ne)?)$/i.test(
                                      label,
                                    ) ? (
                                      <>
                                        <span aria-hidden="true">V</span>
                                        <span className="pm-sr-only">
                                          Végétarien
                                        </span>
                                      </>
                                    ) : (
                                      label
                                    )}
                                  </span>
                                ))}
                              </span>
                            )}
                          </h3>
                          {dish.description && <p>{dish.description}</p>}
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
                {!state.data.demo && (
                  <p>
                    Pour toute question sur le menu ou les allergènes,{" "}
                    <a
                      className="pm-history__link"
                      href={`#/messages/${encodeURIComponent(hostId)}`}
                    >
                      contactez l’hôte
                    </a>
                    .
                  </p>
                )}
              </section>
              {state.data.demo ? (
                <aside
                  className="pm-ticket"
                  aria-label="Table de démonstration"
                >
                  <h2>Table démo</h2>
                  <div className="pm-ticket__meal">
                    <div>
                      <span>Chez</span> {state.data.firstName}
                    </div>
                    <div>
                      <span>Ville</span> {state.data.city}
                    </div>
                    <strong>{state.data.contextTitle}</strong>
                  </div>
                  <p>
                    Ce repas et son hôte sont fictifs. La réservation et la
                    messagerie sont désactivées.
                  </p>
                  <a className="pm-history__link" href="#/explorer">
                    Explorer les autres tables
                  </a>
                </aside>
              ) : (
                <>
                  <BookingTicket
                    key={contextId}
                    card={state.data}
                    refresh={state.reload}
                  />
                  <ExperienceReviews
                    hostId={hostId}
                    rating={state.data.averageRating}
                    count={state.data.reviewCount}
                    averages={state.data.reviewAverages}
                  />
                  <ExperienceFacts card={state.data} />
                </>
              )}
              <ExperienceHost card={state.data} />
            </div>
          </div>
        )}
      </main>
      <HomeFooter />
    </div>
  );
}

function slotLabel(value: string) {
  const date = new Date(value);
  const zone = { timeZone: "Europe/Paris" };
  const year = new Intl.DateTimeFormat("fr-FR", { ...zone, year: "numeric" });
  const day = date
    .toLocaleDateString("fr-FR", {
      ...zone,
      weekday: "short",
      day: "2-digit",
      month: "short",
      year:
        year.format(date) !== year.format(new Date()) ? "numeric" : undefined,
    })
    .replaceAll(".", "");
  const time = date
    .toLocaleTimeString("fr-FR", {
      ...zone,
      hour: "2-digit",
      minute: "2-digit",
    })
    .replace(":", "h");
  return day + " · " + time;
}

function BookingTicket({ card, refresh }: { card: Card; refresh: () => void }) {
  const available =
    card.slots?.filter((slot) => slot.remainingPlaces > 0) ?? [];
  const [selectedId, setSelectedId] = useState(available[0]?.id || "");
  const [partySize, setPartySize] = useState(1);
  const [sent, setSent] = useState<
    Record<string, { id: string; size: number }>
  >({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const selected = available.find((slot) => slot.id === selectedId);
  const limit = Math.min(100, selected?.remainingPlaces ?? 0);
  const price = card.contributionCents;
  const receipt = sent[selectedId];
  const size = receipt?.size ?? partySize;
  const validSize = Number.isInteger(size) && size >= 1 && size <= limit;
  const refreshNeeded =
    error instanceof ApiError &&
    ["slot_full", "not_found"].includes(error.code);
  function changeSize(value: number) {
    setPartySize(value);
    setError(null);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || receipt || !selected || !validSize || price == null) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ id: string }>(
        "/bookings",
        json("POST", { slotId: selected.id, partySize }),
      );
      setSent((current) => ({
        ...current,
        [selected.id]: { id: result.id, size: partySize },
      }));
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside className="pm-ticket" aria-label="Réservation">
      <h2>PlateMate</h2>
      <div className="pm-ticket__meal">
        <div>
          <span>{receipt ? "Demande n°" : "Réf. repas"}</span>
          <span title={receipt?.id ?? card.contextId}>
            {(receipt?.id ?? card.contextId).slice(0, 8)}
          </span>
        </div>
        <div>
          <span>Table</span> Chez {card.firstName}
        </div>
        <strong>{card.contextTitle}</strong>
      </div>
      {!selected || price == null ? (
        <p role="status">
          {!selected ? "Aucun créneau disponible." : "Tarif indisponible."}
        </p>
      ) : (
        <form className="pm-form-card" onSubmit={submit}>
          <fieldset disabled={busy}>
            <fieldset className="pm-ticket__dates">
              <legend>
                Choisir une date <span>Heure de Paris</span>
              </legend>
              {available.map((slot) => (
                <label key={slot.id}>
                  <input
                    type="radio"
                    name="slot"
                    value={slot.id}
                    checked={selectedId === slot.id}
                    onChange={() => {
                      setSelectedId(slot.id);
                      changeSize(
                        Math.min(
                          Math.max(1, Math.trunc(partySize)),
                          slot.remainingPlaces,
                          100,
                        ),
                      );
                    }}
                  />
                  <time dateTime={slot.startsAt}>
                    {slotLabel(slot.startsAt)}
                  </time>
                  <small>
                    {slot.remainingPlaces} <span aria-hidden="true">pl.</span>
                    <span className="pm-sr-only">
                      {slot.remainingPlaces === 1
                        ? "place disponible"
                        : "places disponibles"}
                    </span>
                  </small>
                </label>
              ))}
            </fieldset>
            <div className="pm-ticket__guests">
              <label htmlFor="party-size">Invités</label>
              <button
                type="button"
                aria-label="Retirer un invité"
                disabled={!!receipt || size <= 1}
                onClick={() => changeSize(Math.min(limit, Math.ceil(size) - 1))}
              >
                −
              </button>
              <input
                id="party-size"
                name="partySize"
                type="number"
                inputMode="numeric"
                min={1}
                max={limit}
                value={size || ""}
                required
                readOnly={!!receipt}
                aria-describedby={!validSize ? "guest-limit" : undefined}
                onChange={(event) => changeSize(Number(event.target.value))}
              />
              <button
                type="button"
                aria-label="Ajouter un invité"
                disabled={!!receipt || size >= limit}
                onClick={() => changeSize(Math.max(1, Math.floor(size) + 1))}
              >
                +
              </button>
            </div>
            {!validSize && (
              <p id="guest-limit" role="alert">
                {limit === 1
                  ? "Une seule place est disponible."
                  : "Choisissez entre 1 et " + limit + " invités."}
              </p>
            )}
            <div className="pm-ticket__line">
              <span>
                {validSize ? size + " × menu" : "Menu"} à {money(price)}
              </span>
              <strong>{validSize ? money(price * size) : "À préciser"}</strong>
            </div>
            <div className="pm-ticket__total" aria-live="polite">
              <span>Total</span>
              <strong>{validSize ? money(price * size) : "À préciser"}</strong>
            </div>
            <button
              type="submit"
              className="pm-button"
              disabled={!!receipt || !validSize}
            >
              {busy
                ? "Envoi…"
                : receipt
                  ? "Demande envoyée"
                  : "Réserver ce repas"}
            </button>
            {!receipt && (
              <p className="pm-ticket__help">
                {price === 0
                  ? "Repas gratuit, sur confirmation de l’hôte."
                  : "Aucun débit avant confirmation de l’hôte."}
              </p>
            )}
          </fieldset>
          {receipt && (
            <p role="status">
              Demande envoyée à l’hôte. Retrouvez-la dans Mes repas.
            </p>
          )}
          {!!error && <p role="alert">{errorMessage(error)}</p>}
        </form>
      )}
      {(!selected || price == null || refreshNeeded) && (
        <button type="button" className="pm-history__link" onClick={refresh}>
          Actualiser les disponibilités
        </button>
      )}
      <a
        className="pm-history__link pm-ticket__requests"
        href="#/mes-repas/invite"
      >
        Voir mes demandes
      </a>
    </aside>
  );
}

function reviewDate(value: string) {
  const date = new Date(value);
  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  const relative = new Intl.RelativeTimeFormat("fr-FR", { numeric: "auto" });
  if (days >= 0 && days < 7) return relative.format(-days, "day");
  if (days >= 7 && days < 28)
    return relative.format(-Math.floor(days / 7), "week");
  return date.toLocaleDateString("fr-FR", { dateStyle: "medium" });
}

function ExperienceReviews({
  hostId,
  rating,
  count,
  averages,
}: {
  hostId: string;
  rating?: number | null;
  count?: number;
  averages?: Card["reviewAverages"];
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
    `/profiles/${encodeURIComponent(hostId)}/reviews?role=host&sort=${sort}&offset=${offset}&limit=4`,
  );
  return (
    <section className="pm-experience__section pm-experience__feedback">
      <div className="pm-experience__review-heading">
        <h2>
          {rating != null ? (
            <>
              {rating.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}{" "}
              <small>· {count || 0} avis</small>
            </>
          ) : (
            "Les avis"
          )}
        </h2>
        <label>
          <img src="/experience/sort.svg" alt="" />{" "}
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
      {averages && (
        <dl className="pm-experience__averages">
          {(Object.keys(reviewCriteria) as (keyof typeof reviewCriteria)[]).map(
            (key) => {
              const value = averages[key];
              return (
                value != null && (
                  <div key={key}>
                    <dt>{reviewCriteria[key]}</dt>
                    <dd>
                      {value.toLocaleString("fr-FR", {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      })}
                    </dd>
                  </div>
                )
              );
            },
          )}
        </dl>
      )}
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
                      <time
                        dateTime={review.createdAt}
                        title={new Date(review.createdAt).toLocaleDateString(
                          "fr-FR",
                          { dateStyle: "long" },
                        )}
                      >
                        {reviewDate(review.createdAt)}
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
                Voir plus d’avis <img src="/experience/arrow.svg" alt="" />
              </button>
            )}
          </nav>
        </>
      )}
    </section>
  );
}
