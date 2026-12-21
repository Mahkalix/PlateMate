export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

let session: { accessToken: string; userId: string } | null = null;
let refreshing: Promise<boolean> | null = null;
let generation = 0;
export function clearSession() {
  generation++;
  session = null;
  window.dispatchEvent(new Event("session-ended"));
}

export async function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing;
  const current = generation;
  refreshing = (async () => {
    const response = await fetch("/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    if (generation !== current) return false;
    if (response.status === 401) {
      clearSession();
      return false;
    }
    if (response.status === 429) throw new ApiError(429, "too_many_requests");
    if (!response.ok)
      throw new ApiError(response.status, "session_unavailable");
    const data = await response.json();
    if (generation !== current) return false;
    if (
      typeof data?.accessToken !== "string" ||
      !data.accessToken ||
      typeof data.userId !== "string" ||
      !data.userId
    )
      throw new ApiError(502, "invalid_response");
    // Another tab can replace the shared cookie while this form is open.
    if (session && session.userId !== data.userId) {
      clearSession();
      return false;
    }
    session = { accessToken: data.accessToken, userId: data.userId };
    return true;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (!path.startsWith("/") || path.startsWith("//"))
    throw new Error("Invalid API path");
  const current = generation;
  if (!session && (current !== 0 || !(await refreshSession())))
    throw new ApiError(401, "unauthorized");
  const request = () => {
    if (!session || current !== generation)
      throw new ApiError(401, "unauthorized");
    return fetch(`/api${path}`, {
      ...options,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
        Authorization: `Bearer ${session.accessToken}`,
      },
    });
  };
  let usedSession = session;
  let response = await request();
  if (response.status === 401) {
    if (session === usedSession && !(await refreshSession()))
      throw new ApiError(401, "unauthorized");
    usedSession = session;
    response = await request();
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    if (response.status === 401 && session === usedSession) clearSession();
    throw new ApiError(response.status, body.error || "request_failed");
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message === "public_interests")
    return "Les centres d’intérêt publics doivent faire partie de vos affinités.";
  if (error instanceof Error && error.message === "consent_required")
    return "Votre accord est nécessaire pour conserver les préférences alimentaires. Sinon, videz ces champs.";
  if (error instanceof ApiError) {
    const messages: Record<string, string> = {
      invalid_input: "Vérifiez les champs du formulaire.",
      host_required: "Créez votre profil hôte pour accéder à cette rubrique.",
      profile_required: "Complétez d’abord votre profil.",
      profile_unavailable:
        "Connexion au profil interrompue. Vérifiez vos informations enregistrées avant de réessayer.",
      profile_required_or_already_host:
        "Un profil complet est nécessaire, ou vous êtes déjà hôte. Rechargez votre compte.",
      unauthorized: "Votre session a expiré. Reconnectez-vous.",
      not_found: "Cet élément n’est plus disponible.",
      insufficient_balance:
        "Le solde de votre portefeuille est insuffisant. Le paiement n’a pas été effectué.",
      payment_required:
        "Le paiement de ce repas doit être réglé avant de le terminer.",
      slot_full: "Ce créneau est complet. Choisissez une autre date.",
      slot_not_started: "Ce repas n’a pas encore commencé.",
      meal_not_completed:
        "Confirmez votre réservation et attendez la fin du repas pour donner votre avis.",
      review_window_closed:
        "Le délai de 14 jours pour publier un avis est dépassé.",
      review_already_published: "Votre avis est déjà publié.",
      payout_account_required:
        "Configurez votre compte de versement avec Stripe.",
      stripe_link_unavailable:
        "Lien Stripe indisponible. Réessayez depuis votre portefeuille.",
      stripe_test_unavailable:
        "Les paiements de test Stripe ne sont pas encore configurés.",
      stripe_onboarding_unavailable:
        "La création du compte Stripe est momentanément indisponible. Réessayez ; vos informations sont conservées.",
      checkout_unconfigured:
        "Le rechargement est indisponible pour le moment. Réessayez plus tard.",
      topup_expired:
        "La session de rechargement a expiré. Réessayez pour en ouvrir une nouvelle.",
      payout_account_incomplete:
        "Complétez les informations demandées par Stripe avant un versement.",
      payout_minimum:
        "Le minimum de versement est de 1 €. Attendez que vos revenus disponibles atteignent ce montant.",
      already_booked:
        "Vous avez déjà une demande pour ce créneau. Consultez Mes repas.",
      profile_consent_required:
        "Autorisez d’abord le traitement de vos préférences alimentaires dans votre profil.",
      financial_operation_pending:
        "Une opération financière est en cours. Vérifiez vos réservations et votre portefeuille avant de réessayer de supprimer votre compte.",
      booking_no_longer_eligible:
        "Les préférences alimentaires de l’invité ne sont plus compatibles avec ce repas.",
      too_many_requests: "Trop de demandes. Réessayez dans une minute.",
    };
    return (
      messages[error.code] ||
      (error.status === 409
        ? "Cette action n’est plus possible. Actualisez les données et réessayez."
        : "Le serveur n’a pas pu traiter la demande. Réessayez.")
    );
  }
  return "Connexion au serveur impossible. Vérifiez que l’API est démarrée.";
}

export async function publicApi<T>(path: string): Promise<T> {
  if (!path.startsWith("/public/") || path.includes(".."))
    throw new Error("Invalid public API path");
  const response = await fetch(`/api${path}`, {
    // Vercel protects the preview with a same-origin cookie.
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) throw new ApiError(response.status, "request_failed");
  return response.json();
}
