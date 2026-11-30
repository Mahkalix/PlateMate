import { useState } from "react";
import { api, errorMessage } from "../api";
import { Shell, LoadState, useLoad } from "./ConnectedPages";

type Entry = {
  kind: string;
  cents: number;
  reference: string;
  createdAt: string;
};
type Settlement = {
  bookingId: string;
  cents: number;
  state: string;
  sourceBookingId?: string;
  kind?: string;
};
const money = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const states: Record<string, string> = {
  awaiting_meal: "Repas à venir",
  pending: "En attente",
  transferring: "Transfert en cours",
  transferred: "Transféré",
  processing: "Versement en cours",
  paid: "Versé",
  failed: "Échec du versement",
};
const kinds: Record<string, string> = {
  credit: "Rechargement",
  debit: "Paiement d’un repas",
  payment: "Paiement d’un repas",
  tip: "Pourboire",
  refund: "Remboursement",
};

export function WalletPage({ host = false }: { host?: boolean }) {
  return (
    <Shell title="Mon portefeuille">
      <h1 className="pm-wallet__title">Mon portefeuille</h1>
      {host ? <HostSettlements /> : <GuestWallet />}
    </Shell>
  );
}

function GuestWallet() {
  const wallet = useLoad<{ balanceCents: number; entries: Entry[] }>(
    "/me/wallet",
  );
  const [limit, setLimit] = useState(8);
  return (
    <>
      {!wallet.data ? (
        <LoadState error={wallet.error} retry={wallet.reload} />
      ) : (
        <>
          <div className="pm-wallet__balance">
            <span>Solde disponible</span>
            <strong>{money(wallet.data.balanceCents)}</strong>
          </div>
          <div className="pm-wallet__layout">
            <section>
              <h2>Historique des opérations</h2>
              {wallet.data.entries.length === 0 ? (
                <p className="pm-wallet__notice">
                  Aucune opération pour le moment. Vos paiements et
                  remboursements apparaîtront ici.
                </p>
              ) : (
                <div className="pm-wallet__table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Opération</th>
                        <th>Montant</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wallet.data.entries
                        .slice(0, limit)
                        .map((entry, index) => (
                          <tr key={`${entry.kind}-${entry.reference}-${index}`}>
                            <td>
                              <time dateTime={entry.createdAt}>
                                {new Date(entry.createdAt).toLocaleDateString(
                                  "fr-FR",
                                )}
                              </time>
                            </td>
                            <td>{kinds[entry.kind] || entry.kind}</td>
                            <td
                              className={
                                entry.cents > 0 ? "is-credit" : undefined
                              }
                            >
                              {money(entry.cents)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
              {limit < wallet.data.entries.length && (
                <button
                  className="pm-history__link"
                  type="button"
                  onClick={() => setLimit((value) => value + 8)}
                >
                  Voir plus
                </button>
              )}
            </section>
            <aside className="pm-wallet__notice">
              <h2>Vos paiements</h2>
              <p>
                Retrouvez le montant de chaque opération et votre solde
                actualisé après un paiement ou un remboursement.
              </p>
              <a className="pm-history__link" href="#/mes-repas/invite">
                Retrouver mes repas
              </a>
            </aside>
          </div>
        </>
      )}
    </>
  );
}

function HostSettlements() {
  const state = useLoad<{ items: Settlement[] }>("/me/host/settlements");
  const bookings = useLoad<{
    items: {
      id: string;
      contextTitle: string;
      startsAt: string;
      partySize: number;
    }[];
  }>("/me/bookings?view=host");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function onboarding() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ url: string }>("/me/host/onboarding", {
        method: "POST",
      });
      const destination = new URL(result.url);
      if (
        destination.protocol !== "https:" ||
        destination.hostname !== "connect.stripe.com"
      )
        throw new Error("Lien Stripe indisponible.");
      window.location.assign(destination.href);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }
  return (
    <>
      {state.data && (
        <div className="pm-wallet__balances">
          {[
            [
              "En attente",
              state.data.items
                .filter((item) =>
                  ["awaiting_meal", "pending", "processing"].includes(
                    item.state,
                  ),
                )
                .reduce((sum, item) => sum + item.cents, 0),
            ],
            [
              "Transféré vers Stripe",
              state.data.items
                .filter((item) => item.state === "transferred")
                .reduce((sum, item) => sum + item.cents, 0),
            ],
            [
              "Déjà versé",
              state.data.items
                .filter((item) => item.state === "paid")
                .reduce((sum, item) => sum + item.cents, 0),
            ],
          ].map(([label, cents], index) => (
            <div
              className={`pm-wallet__balance pm-wallet__balance--${index}`}
              key={label}
            >
              <span>{label}</span>
              <strong>{money(Number(cents))}</strong>
            </div>
          ))}
        </div>
      )}
      <section className="pm-wallet__layout">
        <div>
          <h2>Historique des repas</h2>
          {!state.data || !bookings.data ? (
            <LoadState
              error={state.error || bookings.error}
              retry={() => {
                state.reload();
                bookings.reload();
              }}
            />
          ) : state.data.items.length === 0 ? (
            <p className="pm-wallet__notice">Aucun versement pour le moment.</p>
          ) : (
            <div className="pm-wallet__table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Repas</th>
                    <th>Invités</th>
                    <th>Pour vous</th>
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {state.data.items.map((item) => {
                    const booking = bookings.data?.items.find(
                      (booking) =>
                        booking.id === (item.sourceBookingId || item.bookingId),
                    );
                    return (
                      <tr key={`${item.bookingId}-${item.state}`}>
                        <td>
                          {booking
                            ? new Date(booking.startsAt).toLocaleDateString(
                                "fr-FR",
                              )
                            : "—"}
                        </td>
                        <td>
                          {item.kind === "tip" && <span>Pourboire · </span>}
                          {booking?.contextTitle ||
                            `Réservation ${item.bookingId.slice(0, 8)}`}
                        </td>
                        <td>{booking?.partySize ?? "—"}</td>
                        <td>{money(item.cents)}</td>
                        <td>
                          <span
                            className={`pm-wallet__status ${item.state === "paid" ? "is-paid" : ""}`}
                          >
                            {states[item.state] || item.state}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <aside className="pm-wallet__notice">
          <h2>Compte de versement</h2>
          <p>
            Configurez votre compte de versement avec Stripe pour recevoir les
            revenus de vos repas.
          </p>
          <button
            className="pm-button pm-button--outline"
            type="button"
            disabled={busy}
            onClick={onboarding}
          >
            {busy ? "Ouverture…" : "Configurer mon compte"}
          </button>
          {error && <p role="alert">{error}</p>}
        </aside>
      </section>
    </>
  );
}
