import { useState, type FormEvent } from "react";
import { api, json, errorMessage } from "../api";
import { useSession } from "../Session";
import { HomeHeader } from "../sections/HomeHeader";
import { HomeFooter } from "../sections/HomeFooter";
import { LoadState, useLoad } from "./ConnectedPages";

type Conversation = { peerId: string; firstName: string; preview: string };
type Message = {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
};

export function MessagesPage({ peer }: { peer?: string }) {
  const state = useLoad<{ items: Conversation[] }>("/conversations");
  const selected = state.data?.items.find((item) => item.peerId === peer);
  return (
    <div className="app pm-inner-page">
      <HomeHeader />
      <main className="pm-messages">
        <aside className="pm-messages__sidebar">
          <h1>Messages</h1>
          {!state.data ? (
            <LoadState error={state.error} retry={state.reload} />
          ) : (
            <nav aria-label="Conversations">
              {state.data.items.length === 0 && (
                <p>
                  Aucune conversation pour le moment. Contactez un hôte depuis
                  son repas.
                </p>
              )}
              {state.data.items.map((item) => (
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
            refreshList={state.reload}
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
  refreshList: () => void;
}) {
  const session = useSession();
  const state = useLoad<{ items: Message[] }>(
    `/conversations/${encodeURIComponent(peer)}/messages`,
  );
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
      refreshList();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="pm-messages__thread"
      aria-label={name ? `Conversation avec ${name}` : "Conversation"}
    >
      <header>
        <span className="pm-messages__avatar" aria-hidden="true">
          {name?.slice(0, 1) || "?"}
        </span>
        <h2>{name || "Conversation"}</h2>
        <button
          type="button"
          className="pm-history__link"
          onClick={state.reload}
        >
          Actualiser
        </button>
      </header>
      <div className="pm-messages__feed" aria-live="polite">
        {!state.data ? (
          <LoadState error={state.error} retry={state.reload} />
        ) : state.data.items.length === 0 ? (
          <p>Commencez la conversation. Votre hôte pourra vous répondre ici.</p>
        ) : (
          state.data.items.map((message) => (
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
              </time>
            </article>
          ))
        )}
      </div>
      <form className="pm-messages__composer" onSubmit={send}>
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
          placeholder={name ? `Écrire à ${name}…` : "Écrire un message…"}
          disabled={busy || !state.data}
        />
        <button
          className="pm-button pm-button--yellow"
          disabled={busy || !body.trim() || !state.data}
          type="submit"
        >
          {busy ? "Envoi…" : "Envoyer"}
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </section>
  );
}
