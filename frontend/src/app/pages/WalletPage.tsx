import { useState } from "react";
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
