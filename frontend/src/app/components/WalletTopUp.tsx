import { useState, type FormEvent } from "react";
import { api, json, errorMessage, ApiError } from "../api";
import { useSession } from "../Session";
type Attempt = { requestId: string; amountCents: number };
function savedAttempt(key: string): Attempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    return value &&
      typeof value.requestId === "string" &&
      /^[0-9a-f-]{36}$/i.test(value.requestId) &&
      Number.isInteger(value.amountCents) &&
      value.amountCents >= 50 &&
      value.amountCents <= 100000
      ? value
      : null;
  } catch {
    return null;
  }
}
export function WalletTopUp({
  onComplete,
}: {
  onComplete: (requestId: string) => void;
}) {
  const { user } = useSession();
  const key = `platemate.topup.${user!.id}`;
  const [pending, setPending] = useState(() => savedAttempt(key));
  const [amount, setAmount] = useState(() =>
    pending ? String(pending.amountCents / 100) : "25",
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  function remember(value: Attempt | null) {
    setPending(value);
    try {
      if (value) sessionStorage.setItem(key, JSON.stringify(value));
      else sessionStorage.removeItem(key);
    } catch {
      /* Retry remains available while this page stays open. */
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const cents = Math.round(Number(amount) * 100);
    const request =
      pending?.amountCents === cents
        ? pending
        : { requestId: crypto.randomUUID(), amountCents: cents };
    remember(request);
    try {
      const result = await api<{ status: "open" | "complete"; url?: string }>(
        "/me/wallet/checkout",
        json("POST", request),
      );
      if (result.status === "complete") {
        remember(null);
        onComplete(request.requestId);
        setBusy(false);
        return;
      }
      const destination = new URL(result.url!);
      if (
        destination.protocol !== "https:" ||
        destination.hostname !== "checkout.stripe.com"
      )
        throw new ApiError(502, "stripe_link_unavailable");
      window.location.assign(destination.href);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "topup_expired")
        remember(null);
      setError(errorMessage(cause));
      setBusy(false);
    }
  }
  return (
    <form className="pm-wallet__topup" onSubmit={submit}>
      <h2>Recharger mon portefeuille</h2>
      <p>
        Choisissez un montant, puis poursuivez sur la page sécurisée Stripe.
      </p>
      <label>
        Montant du rechargement (€)
        <input
          name="topupAmount"
          type="number"
          min="0.50"
          max={1000}
          step="0.01"
          required
          value={amount}
          disabled={busy}
          onChange={(event) => setAmount(event.target.value)}
        />
      </label>
      <small>De 0,50 € à 1 000 € · Mode test</small>
      <button
        type="submit"
        className="pm-button pm-button--red"
        disabled={busy}
      >
        {busy ? "Ouverture de Stripe…" : "Continuer avec Stripe"}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
export function clearTopUpAttempt(userId: string, requestId: string) {
  const key = `platemate.topup.${userId}`;
  if (savedAttempt(key)?.requestId === requestId)
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* The ledger remains authoritative. */
    }
}
