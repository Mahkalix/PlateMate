import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { api, json, errorMessage } from "../api";
import { useSession } from "../Session";
import { HomeHeader } from "../sections/HomeHeader";
import { HomeFooter } from "../sections/HomeFooter";
import { LoadState, useLoad } from "./ConnectedPages";

type Conversation = {
  peerId: string;
  firstName: string;
  preview: string;
  latestAt: string;
  hasReceived: boolean;
  hasSent: boolean;
};
type ThreadData = {
  items: Message[];
  peer: { firstName: string; isVerified: boolean };
  meal: {
    bookingId: string;
    title: string;
    startsAt: string;
    partySize: number;
    status: string;
    paymentStatus: string;
    amountCents: number;
    isHost: boolean;
  } | null;
};
const bookingLabels: Record<string, string> = {
  pending: "Demande en attente",
  accepted: "Réservation acceptée",
  completed: "Repas terminé",
  cancelled: "Réservation annulée",
};
type Message = {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
};

export function MessagesPage({ peer }: { peer?: string }) {
  const state = useLoad<{ items: Conversation[] }>("/conversations");
  const [box, setBox] = useState<"received" | "sent">("received");
  const conversations =
    state.data?.items.filter((item) =>
      box === "received" ? item.hasReceived !== false : item.hasSent !== false,
    ) || [];
  const selected = state.data?.items.find((item) => item.peerId === peer);
  return (
    <div className="app pm-inner-page">
      <HomeHeader />
      <main id="contenu-principal" tabIndex={-1} className="pm-messages">
        <aside className="pm-messages__sidebar">
          <h1>Messages</h1>
          <div
            className="pm-messages__tabs"
            aria-label="Filtrer les conversations"
          >
            <button
              type="button"
              aria-pressed={box === "received"}
              onClick={() => setBox("received")}
            >
              Reçus
            </button>
            <button
              type="button"
              aria-pressed={box === "sent"}
              onClick={() => setBox("sent")}
            >
              Envoyés
            </button>
          </div>
          {!state.data ? (
            <LoadState error={state.error} retry={state.reload} />
          ) : (
            <nav aria-label="Conversations">
              {conversations.length === 0 && (
                <p>
                  {box === "received"
                    ? "Aucun message reçu pour le moment."
                    : "Aucun message envoyé pour le moment."}{" "}
                  Contactez un hôte depuis son repas.
                </p>
              )}
              {conversations.map((item) => (
                <a
                  key={item.peerId}
                  href={`#/messages/${item.peerId}`}
                  aria-current={item.peerId === peer ? "page" : undefined}
                >
                  <span className="pm-messages__avatar" aria-hidden="true">
                    {item.firstName.slice(0, 1)}
                  </span>
                  <span>
                    <strong>{item.firstName}</strong>
                    {item.latestAt && (
                      <time dateTime={item.latestAt}>
                        {new Date(item.latestAt).toLocaleTimeString("fr-FR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    )}
                    <span className="pm-messages__preview">{item.preview}</span>
                  </span>
                </a>
              ))}
            </nav>
          )}
          <a className="pm-history__link" href="#/explorer">
            Explorer les expériences
          </a>
        </aside>
        {peer ? (
          <Thread
            key={peer}
            peer={peer}
            name={selected?.firstName}
            refreshList={(sent) => {
              state.reload();
              if (sent) setBox("sent");
            }}
          />
        ) : (
          <section className="pm-messages__empty">
            <h2>Vos échanges autour de la table</h2>
            <p>Sélectionnez une conversation pour retrouver vos messages.</p>
          </section>
        )}
      </main>
      <HomeFooter />
    </div>
  );
}

function Thread({
  peer,
  name,
  refreshList,
}: {
  peer: string;
  name?: string;
  refreshList: (sent: boolean) => void;
}) {
  const session = useSession();
  const state = useLoad<ThreadData>(
    `/conversations/${encodeURIComponent(peer)}/messages`,
  );
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const feed = useRef<HTMLDivElement>(null);
  const displayName = state.data?.peer?.firstName || name;
  useEffect(() => {
    const latest = state.data?.items
      .filter((message) => message.senderId === peer && !message.readAt)
      .at(-1);
    if (!latest) return;
    const acknowledge = () => {
      if (document.visibilityState === "visible")
        void api(
          `/conversations/${encodeURIComponent(peer)}/read`,
          json("POST", { through: String(latest.id) }),
        ).catch(() => {
          /* Retried when the thread is refreshed. */
        });
    };
    acknowledge();
    document.addEventListener("visibilitychange", acknowledge);
    return () => document.removeEventListener("visibilitychange", acknowledge);
  }, [state.data, peer]);
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [state.data?.items.length]);
  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !body.trim()) return;
    setBusy(true);
    setError("");
    try {
      await api(
        `/conversations/${encodeURIComponent(peer)}/messages`,
        json("POST", { body: body.trim() }),
      );
      setBody("");
      state.reload();
      refreshList(true);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="pm-messages__thread"
      aria-label={
        displayName ? `Conversation avec ${displayName}` : "Conversation"
      }
    >
      <header>
        <span className="pm-messages__avatar" aria-hidden="true">
          {displayName?.slice(0, 1) || "?"}
        </span>
        <h2>{displayName || "Conversation"}</h2>
        {state.data?.peer?.isVerified && (
          <img src="/ready/527ca.svg" alt="Profil vérifié" />
        )}
        <button
          type="button"
          className="pm-history__link"
          onClick={() => {
            state.reload();
            refreshList(false);
          }}
        >
          Actualiser
        </button>
      </header>
      {state.data?.meal && (
        <a
          className="pm-messages__meal"
          href={`#/mes-repas/${state.data.meal.isHost ? "hote" : "invite"}`}
        >
          <strong>{state.data.meal.title}</strong>
          <span>
            <img src="/explorer/25efc.svg" alt="" />
            {new Date(state.data.meal.startsAt).toLocaleString("fr-FR", {
              dateStyle: "medium",
              timeStyle: "short",
            })}{" "}
            · {state.data.meal.partySize} place
            {state.data.meal.partySize > 1 ? "s" : ""} ·{" "}
            {bookingLabels[state.data.meal.status] || state.data.meal.status}
            {state.data.meal.paymentStatus === "paid"
              ? ` · ${(state.data.meal.amountCents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" })} payés`
              : state.data.meal.paymentStatus === "refunded"
                ? " · Paiement remboursé"
                : state.data.meal.amountCents === 0
                  ? " · Sans contribution"
                  : ""}
          </span>
        </a>
      )}
      <div className="pm-messages__feed" aria-live="polite" ref={feed}>
        {!state.data ? (
          <LoadState error={state.error} retry={state.reload} />
        ) : state.data.items.length === 0 ? (
          <p>Commencez la conversation. Votre hôte pourra vous répondre ici.</p>
        ) : (
          state.data.items.map((message, index) => (
            <Fragment key={message.id}>
              {(index === 0 ||
                new Date(message.createdAt).toDateString() !==
                  new Date(
                    state.data!.items[index - 1].createdAt,
                  ).toDateString()) && (
                <div className="pm-messages__day">
                  <time dateTime={message.createdAt}>
                    {new Date(message.createdAt).toLocaleDateString("fr-FR", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                  </time>
                </div>
              )}
              <article
                key={message.id}
                className={
                  message.senderId === session.user?.id
                    ? "pm-messages__message is-mine"
                    : "pm-messages__message"
                }
              >
                <p>{message.body}</p>
                <time dateTime={message.createdAt}>
                  {new Date(message.createdAt).toLocaleString("fr-FR", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {message.senderId === session.user?.id &&
                    message.readAt &&
                    " · Lu"}
                </time>
              </article>
            </Fragment>
          ))
        )}
      </div>
      <form className="pm-messages__composer" onSubmit={send}>
        <div className="pm-messages__compose-box">
          <label className="pm-sr-only" htmlFor="message-body">
            Votre message
          </label>
          <textarea
            id="message-body"
            name="body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={4000}
            required
            placeholder={
              displayName ? `Écrire à ${displayName}…` : "Écrire un message…"
            }
            disabled={busy || !state.data}
          />
          <button
            className="pm-button pm-button--yellow"
            disabled={busy || !body.trim() || !state.data}
            type="submit"
          >
            {busy ? "Envoi…" : "Envoyer"}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    </section>
  );
}
