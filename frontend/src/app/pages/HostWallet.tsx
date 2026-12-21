import { useState } from "react";
import { api, errorMessage } from "../api";
import { LoadState, useLoad } from "./ConnectedPages";

type Settlement = {
  bookingId: string;
  cents: number;
  state: string;
  sourceBookingId?: string;
  kind?: string;
};
type Booking = {
  id: string;
  slotId: string;
  contextTitle: string;
  startsAt: string;
  partySize: number;
  status: string;
};
type PayoutAccount = {
  configured: boolean;
  payoutsEnabled: boolean;
  availableCents: number;
  bank: { country: string; last4: string; holder: string | null } | null;
};
type Row = {
  id: string;
  title: string;
  startsAt?: string;
  guests: number;
  cents: number;
  state: string;
};
const money = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const states: Record<string, string> = {
  awaiting_meal: "Repas à venir",
  pending: "En attente",
  transferred: "Disponible sur Stripe",
  processing: "Versement en cours",
  payout_requested: "Versement demandé",
  paid: "Versé",
  failed: "Échec du versement",
  cancelled: "Annulé",
};
const priority = [
  "failed",
  "processing",
  "payout_requested",
  "pending",
  "awaiting_meal",
  "transferred",
  "paid",
  "cancelled",
];
const localDate = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

function mealRows(items: Settlement[], bookings: Booking[]) {
  const rows = new Map<string, Row>();
  for (const item of items) {
    const booking = bookings.find(
      (b) => b.id === (item.sourceBookingId || item.bookingId),
    );
    const id = booking?.slotId || item.bookingId;
    const row = rows.get(id) || {
      id,
      title:
        booking?.contextTitle || `Réservation ${item.bookingId.slice(0, 8)}`,
      startsAt: booking?.startsAt,
      guests: 0,
      cents: 0,
      state: item.state,
    };
    row.cents += item.cents;
    if (item.kind !== "tip") row.guests += booking?.partySize || 0;
    if (priority.indexOf(item.state) < priority.indexOf(row.state))
      row.state = item.state;
    rows.set(id, row);
  }
  for (const booking of bookings.filter((b) => b.status === "cancelled")) {
    if (!rows.has(booking.slotId))
      rows.set(booking.slotId, {
        id: booking.slotId,
        title: booking.contextTitle,
        startsAt: booking.startsAt,
        guests: 0,
        cents: 0,
        state: "cancelled",
      });
  }
  return [...rows.values()].sort((a, b) =>
    (b.startsAt || "").localeCompare(a.startsAt || ""),
  );
}

export function HostSettlements() {
  const state = useLoad<{ items: Settlement[] }>("/me/host/settlements");
  const bookings = useLoad<{ items: Booking[] }>("/me/bookings?view=host");
  const account = useLoad<PayoutAccount>("/me/host/payout-account");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filters, setFilters] = useState(false);
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState(6);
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
  async function transfer() {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<{ queuedCents: number }>("/me/host/payouts", {
        method: "POST",
      });
      setNotice(
        result.queuedCents
          ? `Le versement de ${money(result.queuedCents)} a été demandé. Son statut sera actualisé après traitement par Stripe.`
          : "Aucun nouveau montant disponible à transférer.",
      );
      account.reload();
      state.reload();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/me/host/settlements/refresh", { method: "POST" });
      account.reload();
      state.reload();
      bookings.reload();
      setNotice(
        "Actualisation demandée. Les versements seront mis à jour après traitement par Stripe.",
      );
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  const rows = mealRows(
    state.data?.items || [],
    bookings.data?.items || [],
  ).filter(
    (row) =>
      (!status || row.state === status) &&
      (!from || localDate(row.startsAt) >= from) &&
      (!to || localDate(row.startsAt) <= to),
  );
  const available = account.data?.availableCents;
  const sum = (statuses: string[]) =>
    (state.data?.items || [])
      .filter((item) => statuses.includes(item.state))
      .reduce((total, item) => total + item.cents, 0);
  const pending = Math.max(
    0,
    sum([
      "pending",
      "awaiting_meal",
      "processing",
      "payout_requested",
      "transferred",
      "failed",
    ]) - (available || 0),
  );
  return (
    <>
      {state.data && (
        <div className="pm-wallet__balances">
          <div className="pm-wallet__balance pm-wallet__balance--0">
            <span>En attente</span>
            <strong>{money(pending)}</strong>
          </div>
          <div className="pm-wallet__balance pm-wallet__balance--1">
            <span>Disponible</span>
            <strong>{available === undefined ? "…" : money(available)}</strong>
            <button
              className="pm-button pm-button--outline"
              type="button"
              disabled={busy || available === undefined || available < 100}
              onClick={transfer}
            >
              {busy ? "Traitement…" : "Transférer vers ma banque"}
            </button>
            {available !== undefined && available > 0 && available < 100 && (
              <p>
                Le minimum de versement est de 1 €. Vos revenus seront regroupés
                avec les prochains montants disponibles.
              </p>
            )}
          </div>
          <div className="pm-wallet__balance pm-wallet__balance--2">
            <span>Déjà versé</span>
            <strong>{money(sum(["paid"]))}</strong>
          </div>
        </div>
      )}
      {notice && (
        <p className="pm-wallet__feedback" role="status">
          {notice}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <section className="pm-wallet__layout">
        <div>
          <div className="pm-wallet__history-heading">
            <h2>Historique des repas</h2>
            <button
              type="button"
              className="pm-history__link"
              disabled={busy}
              onClick={refresh}
            >
              Actualiser
            </button>
            <button
              className="pm-wallet__filter-button"
              type="button"
              aria-expanded={filters}
              aria-controls="wallet-filters"
              onClick={() => setFilters(!filters)}
            >
              <img src="/wallet/0c500.svg" alt="" />
              Filtres
            </button>
          </div>
          {filters && (
            <div id="wallet-filters" className="pm-wallet__filters">
              <label>
                Statut
                <select
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value);
                    setLimit(6);
                  }}
                >
                  <option value="">Tous les statuts</option>
                  {Object.entries(states).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Du
                <input
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(event) => {
                    setFrom(event.target.value);
                    setLimit(6);
                  }}
                />
              </label>
              <label>
                Au
                <input
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(event) => {
                    setTo(event.target.value);
                    setLimit(6);
                  }}
                />
              </label>
              <button
                type="button"
                className="pm-history__link"
                onClick={() => {
                  setStatus("");
                  setFrom("");
                  setTo("");
                  setLimit(6);
                }}
              >
                Réinitialiser
              </button>
            </div>
          )}
          {!state.data || !bookings.data ? (
            <LoadState
              error={state.error || bookings.error}
              retry={() => {
                state.reload();
                bookings.reload();
              }}
            />
          ) : rows.length === 0 ? (
            <p className="pm-wallet__notice">
              {status || from || to
                ? "Aucun repas ne correspond à ces filtres."
                : "Aucun versement pour le moment."}
            </p>
          ) : (
            <div className="pm-wallet__table-scroll pm-wallet__history-table">
              <table role="table" aria-label="Historique des repas">
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col" role="columnheader">
                      Date
                    </th>
                    <th scope="col" role="columnheader">
                      Repas
                    </th>
                    <th scope="col" role="columnheader">
                      Invités
                    </th>
                    <th scope="col" role="columnheader">
                      Pour vous
                    </th>
                    <th scope="col" role="columnheader">
                      Statut
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {rows.slice(0, limit).map((row) => (
                    <tr key={row.id} role="row">
                      <td role="cell">
                        {row.startsAt ? (
                          <span className="pm-wallet__date">
                            <img src="/wallet/62574.svg" alt="" />
                            <time dateTime={row.startsAt}>
                              {new Date(row.startsAt).toLocaleDateString(
                                "fr-FR",
                                { day: "numeric", month: "short" },
                              )}
                            </time>
                          </span>
                        ) : (
                          "Date indisponible"
                        )}
                      </td>
                      <td role="cell">{row.title}</td>
                      <td role="cell">
                        {row.guests}
                        <span className="pm-wallet__guest-label">
                          {" "}
                          {row.guests === 1 ? "invité" : "invités"}
                        </span>
                      </td>
                      <td role="cell">{money(row.cents)}</td>
                      <td role="cell">
                        <span
                          className={`pm-wallet__status ${row.state === "paid" ? "is-paid" : row.state === "failed" || row.state === "cancelled" ? "is-error" : ""}`}
                        >
                          {states[row.state] || row.state}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {limit < rows.length && (
            <button
              className="pm-history__link pm-wallet__more"
              type="button"
              onClick={() => setLimit((value) => value + 6)}
            >
              Voir plus
              <img src="/wallet/d03c1.svg" alt="" />
            </button>
          )}
        </div>
        <aside className="pm-wallet__aside">
          <section className="pm-wallet__notice">
            <h2>Compte de versement</h2>
            {!account.data ? (
              <LoadState error={account.error} retry={account.reload} />
            ) : (
              <>
                {account.data.payoutsEnabled ? (
                  <p className="pm-wallet__verified">
                    <img src="/wallet/c3ba6.svg" alt="" />
                    Versements activés par Stripe
                  </p>
                ) : (
                  <p>
                    {account.data.configured
                      ? "Complétez les informations demandées par Stripe pour recevoir vos versements."
                      : "Configurez votre compte avec Stripe pour recevoir les revenus de vos repas."}
                  </p>
                )}
                <button
                  type="button"
                  className="pm-history__link"
                  disabled={busy}
                  onClick={onboarding}
                >
                  {busy
                    ? "Ouverture…"
                    : account.data.configured
                      ? "Modifier le compte"
                      : "Configurer mon compte"}
                </button>
                {account.data.bank && (
                  <div className="pm-wallet__bank">
                    <span>
                      <img src="/wallet/867c5.svg" alt="" />
                    </span>
                    <div>
                      <strong>
                        Compte {account.data.bank.country} ••••{" "}
                        {account.data.bank.last4}
                      </strong>
                      {account.data.bank.holder && (
                        <p>{account.data.bank.holder}</p>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
          <section className="pm-wallet__notice pm-wallet__how">
            <h2>Comment ça marche ?</h2>
            <p>
              Les fonds deviennent disponibles à partir de 48 h après le repas,
              déduction faite de la commission PlateMate de 15 %, dès leur
              disponibilité sur Stripe. Transférez ensuite votre solde vers
              votre compte bancaire.
            </p>
            <ol>
              <li>L’invité réserve et paie en ligne</li>
              <li>Le repas a lieu et tout se passe bien</li>
              <li>Solde disponible à partir de 48 h après le repas</li>
            </ol>
          </section>
        </aside>
      </section>
    </>
  );
}
