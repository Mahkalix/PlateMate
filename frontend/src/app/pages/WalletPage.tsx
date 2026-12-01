import { useEffect, useState } from "react";
import { WalletTopUp, clearTopUpAttempt } from "../components/WalletTopUp";
import { useSession } from "../Session";
import { api } from "../api";
import { HostSettlements } from "./HostWallet";
import { Shell, LoadState, useLoad } from "./ConnectedPages";

type Entry = {
  kind: string;
  cents: number;
  reference: string;
  createdAt: string;
};
const money = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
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
      {host ? <HostWalletAccess /> : <GuestWallet />}
    </Shell>
  );
}

function HostWalletAccess() {
  const account = useLoad<{ isHost: boolean }>("/me/account-summary");
  if (!account.data)
    return <LoadState error={account.error} retry={account.reload} />;
  if (account.data.isHost) return <HostSettlements />;
  return (
    <section className="pm-wallet__notice">
      <h2>Préparez votre espace hôte</h2>
      <p>
        Présentez votre table pour devenir hôte. Vous pourrez ensuite configurer
        votre compte Stripe et retrouver ici les revenus de vos repas.
      </p>
      <p>
        <a className="pm-button pm-button--red" href="#/candidature">
          Commencer ma candidature
        </a>
      </p>
      <a className="pm-history__link" href="#/portefeuille/invite">
        Voir mon portefeuille invité
      </a>
    </section>
  );
}

function GuestWallet() {
  const { user } = useSession();
  const wallet = useLoad<{ balanceCents: number; entries: Entry[] }>(
    "/me/wallet",
  );
  const [limit, setLimit] = useState(8);
  const [paymentReturn, setPaymentReturn] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      status: params.get("wallet_topup"),
      id: params.get("checkout_request"),
    };
  });
  const returnStatus = paymentReturn.status;
  useEffect(() => {
    if (returnStatus) {
      const url = new URL(window.location.href);
      url.searchParams.delete("wallet_topup");
      url.searchParams.delete("checkout_request");
      window.history.replaceState(
        null,
        "",
        url.pathname + url.search + url.hash,
      );
    }
    if (
      returnStatus !== "success" ||
      !paymentReturn.id ||
      !/^[0-9a-f-]{36}$/i.test(paymentReturn.id)
    )
      return;
    let active = true;
    async function check() {
      try {
        const status = await api<{ credited: boolean }>(
          `/me/wallet/checkouts/${paymentReturn.id}`,
        );
        if (active && status.credited) {
          clearTopUpAttempt(user!.id, paymentReturn.id!);
          wallet.reload();
          setPaymentReturn((current) => ({ ...current, status: "credited" }));
        }
      } catch {
        /* The refresh button remains available if confirmation is delayed. */
      }
    }
    void check();
    const timer = window.setInterval(() => {
      void check();
    }, 3000);
    const stop = window.setTimeout(() => window.clearInterval(timer), 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearTimeout(stop);
    };
  }, [returnStatus, paymentReturn.id, user, wallet.reload]);
  return (
    <>
      {!wallet.data ? (
        <LoadState error={wallet.error} retry={wallet.reload} />
      ) : (
        <>
          {returnStatus === "credited" && (
            <p className="pm-wallet__feedback" role="status">
              Rechargement confirmé. Votre solde est actualisé.
            </p>
          )}
          {returnStatus === "success" && (
            <p className="pm-wallet__feedback" role="status">
              Retour de Stripe : votre solde sera actualisé après confirmation
              du rechargement.{" "}
              <button
                type="button"
                className="pm-history__link"
                onClick={wallet.reload}
              >
                Actualiser mon solde
              </button>
            </p>
          )}
          {returnStatus === "cancel" && (
            <p className="pm-wallet__feedback" role="status">
              Vous avez quitté le rechargement. Vous pouvez reprendre le
              paiement ou choisir un autre montant.
            </p>
          )}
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
              <WalletTopUp
                key={returnStatus === "credited" ? paymentReturn.id : "topup"}
                onComplete={(id) => {
                  setPaymentReturn({ status: "success", id });
                }}
              />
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
