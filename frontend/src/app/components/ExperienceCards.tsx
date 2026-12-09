import { useEffect, useState } from "react";
import { api, publicApi, errorMessage } from "../api";
import { useSession } from "../Session";
import { TableCard } from "./TableCard";
import { Featured } from "./Featured";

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
  publicInterests?: string[];
};
type Page = { items: Card[]; total: number; nextOffset: number | null };

const discoveryTables = [
  {
    title: "Nuit libanaise",
    host: "Amina",
    kind: "Cuisine libanaise",
    ambience: "Conviviale",
    photo: "BackgroundImage",
    portrait: "Image25",
  },
  {
    title: "La French Touch",
    host: "Jean-Marc",
    kind: "Cuisine française",
    ambience: "Calme et détendue",
    photo: "BackgroundImage4",
    portrait: "Image28",
  },
  {
    title: "American Night",
    host: "Troy",
    kind: "Cuisine américaine",
    ambience: "Animée",
    photo: "BackgroundImage3",
    portrait: "Image27",
  },
  {
    title: "La French Touch",
    host: "Usain",
    kind: "Cuisine familiale",
    ambience: "Grande tablée",
    photo: "BackgroundImage2",
    portrait: "Image26",
  },
];

function LockedPreview() {
  return (
    <a
      className="pm-explorer__locked"
      href="#/connexion"
      aria-label="Se connecter pour découvrir plus d’expériences"
    >
      <span className="pm-explorer__cards" aria-hidden="true">
        {[0, 2, 1, 3].map((index) => (
          <img
            key={index}
            src={`/home/${discoveryTables[index].photo}.webp`}
            alt=""
          />
        ))}
      </span>
      <span className="pm-explorer__lock" aria-hidden="true" />
    </a>
  );
}
function DiscoveryCards({
  featured,
  signedIn,
}: {
  featured: boolean;
  signedIn: boolean;
}) {
  if (featured) return <Featured />;
  return (
    <div className="pm-suggestions" id={featured ? "cartes" : undefined}>
      <div className="pm-discovery-cards">
        {(signedIn ? [0, 2, 1, 3, 0, 2, 1, 3] : [0, 2, 1, 3]).map(
          (index, position) => {
            const table = discoveryTables[index];
            return (
              <TableCard
                key={position}
                host={table.host}
                title={table.title}
                photo={table.photo}
                portrait={table.portrait}
                variant={featured ? "filled" : "outline"}
                href={signedIn ? "#/devenir-hote" : "#/connexion"}
              />
            );
          },
        )}
      </div>
      {!signedIn && <LockedPreview />}
      <details className="pm-explorer__more">
        <summary className="pm-button pm-button--red">
          Voir plus <span aria-hidden="true" />
        </summary>
        <p className="pm-explorer__notice">
          Exemples de tables, présentés à titre d’inspiration. Aucun repas
          disponible pour le moment.
        </p>
      </details>
    </div>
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
    featured,
    filters,
  ]);
  useEffect(() => {
    if (loading) return;
    let active = true;
    const path = `${personalized ? "" : "/public"}/explorer?offset=${offset}&limit=${featured || !user ? 4 : 8}&${filters}`;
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
  }, [key, loading, personalized, offset, featured, filters]);
  useEffect(() => {
    setOffset(0);
  }, [user?.id, profile, filters]);
  const current = state.key === key ? state : null;
  useEffect(() => {
    onTotalChange?.(current?.data?.total ?? null);
  }, [current?.data?.total, onTotalChange]);
  if (filters && current?.data?.items.length === 0)
    return (
      <p role="status">
        Aucun repas ne correspond à ces filtres. Essayez une autre recherche.
      </p>
    );
  if (
    (!user && !current?.data?.items.length) ||
    current?.data?.items.length === 0
  )
    return <DiscoveryCards featured={featured} signedIn={!!user} />;
  return (
    <div className="pm-suggestions" id={featured ? "cartes" : undefined}>
      {loading || !current ? (
        <p role="status">Chargement des tables…</p>
      ) : current.error ? (
        <div role="alert">
          <p>{current.error}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Réessayer
          </button>
        </div>
      ) : (
        <>
          {!current.data?.items.length && (
            <p>
              Aucune table {personalized ? "compatible avec votre profil " : ""}
              pour le moment. Revenez bientôt découvrir les prochains repas.
            </p>
          )}
          <div className="pm-suggestions__grid">
            {current.data?.items.map((card) => (
              <TableCard
                key={card.contextId}
                host={card.firstName}
                title={card.contextTitle}
                photoUrl={card.coverImage}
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
          {!featured && !user && current.data?.nextOffset != null && (
            <LockedPreview />
          )}
          {!featured && !!user && (
            <nav
              className="pm-explorer__pagination"
              aria-label="Pages des tables"
            >
              {offset > 0 && (
                <button onClick={() => setOffset(Math.max(0, offset - 8))}>
                  Précédent
                </button>
              )}
              {current.data?.nextOffset != null && (
                <button
                  className="pm-button pm-button--red"
                  type="button"
                  onClick={() => setOffset(current.data!.nextOffset!)}
                >
                  Voir plus <span aria-hidden="true">+</span>
                </button>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
