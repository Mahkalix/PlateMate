import { useMobile } from "../useMobile";
import { useEffect, useState } from "react";
import { api, publicApi, errorMessage } from "../api";
import { useSession } from "../Session";
import { TableCard } from "./TableCard";

type Card = {
  hostId: string;
  contextId: string;
  contextTitle: string;
  firstName: string;
  city: string;
  kind: string;
  ambience: string;
  score: number;
  coverImage?: string | null;
  portrait?: string;
  demo?: boolean;
  publicInterests?: string[];
};
type Page = { items: Card[]; total: number; nextOffset: number | null };

function LockedPreview({ items }: { items: Card[] }) {
  return (
    <a
      className="pm-explorer__locked"
      href="#/connexion"
      aria-label="Se connecter pour découvrir plus d’expériences"
    >
      <span className="pm-explorer__cards" aria-hidden="true">
        {items.map((item) => (
          <img
            key={item.contextId}
            src={item.coverImage || "/ready/fabb4.svg"}
            alt=""
          />
        ))}
      </span>
      <span className="pm-explorer__lock" aria-hidden="true" />
    </a>
  );
}

export function ExperienceCards({
  featured = false,
  filters = "",
  onTotalChange,
}: {
  featured?: boolean;
  filters?: string;
  onTotalChange?: (total: number | null) => void;
}) {
  const { user, profile, loading } = useSession();
  const mobile = useMobile();
  const limit = featured ? 5 : (user ? 8 : 4) / (mobile ? 2 : 1);
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    key: string;
    data?: Page;
    error?: string;
  }>({ key: "" });
  const personalized = !!user && !!profile;
  const key = JSON.stringify([
    user?.id,
    profile,
    offset,
    attempt,
    limit,
    filters,
  ]);
  useEffect(() => {
    if (loading) return;
    let active = true;
    const path = `${personalized ? "" : "/public"}/explorer?offset=${offset}&limit=${limit}&${filters}`;
    const request = personalized ? api<Page>(path) : publicApi<Page>(path);
    request
      .then((data) => {
        if (active) setState({ key, data });
      })
      .catch((error) => {
        if (active) setState({ key, error: errorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [key, loading, personalized, offset, limit, filters]);
  useEffect(() => {
    setOffset(0);
  }, [user?.id, profile, filters, limit]);
  const current = state.key === key ? state : null;
  useEffect(() => {
    onTotalChange?.(current?.data?.total ?? null);
  }, [current?.data?.total, onTotalChange]);
  const nextOffset = current?.data?.nextOffset;
  return (
    <div className="pm-suggestions" id={featured ? "cartes" : undefined}>
      {loading || !current ? (
        <p role="status">Chargement des tables…</p>
      ) : current.error ? (
        <div role="alert">
          <p>{current.error}</p>
          <button
            className="pm-button pm-button--outline"
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Réessayer
          </button>
        </div>
      ) : !current.data?.items.length ? (
        <div className="pm-suggestions__empty" role="status">
          <p>
            {filters
              ? "Aucun repas ne correspond à ces filtres. Essayez une autre recherche."
              : personalized
                ? "Aucune table compatible avec votre profil pour le moment."
                : "Aucune table disponible pour le moment."}
          </p>
          {offset > 0 ? (
            <button
              type="button"
              className="pm-button pm-button--outline"
              onClick={() => setOffset(0)}
            >
              Revenir à la première page
            </button>
          ) : (
            filters && (
              <button
                type="reset"
                form="explorer-search"
                className="pm-button pm-button--outline"
              >
                Effacer les filtres
              </button>
            )
          )}
        </div>
      ) : (
        <>
          <div className="pm-suggestions__grid">
            {current.data.items.map((card) => (
              <TableCard
                key={card.contextId}
                host={card.firstName}
                title={card.contextTitle}
                photoUrl={card.coverImage}
                portrait={card.portrait}
                demo={card.demo}
                city={card.city}
                interests={card.publicInterests || []}
                variant="outline"
                mobileDetails={
                  featured
                    ? undefined
                    : user
                      ? "Voir l’expérience"
                      : "Se connecter"
                }
                href={
                  user
                    ? `#/experience/${card.hostId}/${card.contextId}`
                    : "#/connexion"
                }
              />
            ))}
          </div>
          {!featured && !user && nextOffset != null && (
            <LockedPreview items={current.data.items} />
          )}
          {!featured && !user && (
            <a
              className="pm-explorer__login pm-button pm-button--red"
              href="#/connexion"
            >
              Se connecter <span aria-hidden="true">→</span>
            </a>
          )}
          {!featured && !!user && (offset > 0 || nextOffset != null) && (
            <nav
              className="pm-explorer__pagination"
              aria-label="Pages des tables"
            >
              {offset > 0 && (
                <button
                  className="pm-button pm-button--outline"
                  onClick={() => setOffset(Math.max(0, offset - limit))}
                >
                  Précédent
                </button>
              )}
              {nextOffset != null && (
                <button
                  className="pm-button pm-button--red"
                  type="button"
                  onClick={() => setOffset(nextOffset)}
                >
                  Voir plus <span aria-hidden="true">{mobile ? "↓" : "+"}</span>
                </button>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
