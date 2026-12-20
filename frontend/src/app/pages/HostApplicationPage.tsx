import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { api, errorMessage, json, ApiError } from "../api";
import { useSession } from "../Session";
import { HomeHeader } from "../sections/HomeHeader";
import { HomeFooter } from "../sections/HomeFooter";
import { LoadState, useLoad } from "./ConnectedPages";
import { clearHostIntent } from "../navigation";

type Details = {
  firstName: string;
  lastName: string;
  city: string;
  languages: string[];
  description: string;
  capacity: number | null;
  priceCents: number | null;
  days: string[];
  additionalInformation: string;
};
type Application = {
  details: Details;
  step: number;
  submittedAt: string | null;
};
type ApplicationError = {
  message: string;
  group?: "languages" | "days";
};
const languages = [
  "Français",
  "Arabe",
  "Anglais",
  "Allemand",
  "Espagnol",
  "Italien",
];
const days = [
  "Lundi",
  "Vendredi",
  "Mardi",
  "Samedi",
  "Mercredi",
  "Dimanche",
  "Jeudi",
];
const titles = [
  "Parlez-nous de vous",
  "Informations pratiques",
  "Vérification et paiement",
];
const subtitles = [
  "Ces informations aideront les invités à mieux vous connaître",
  "Définissez vos disponibilités et tarifs",
  "Dernière étape pour préparer votre profil d’hôte",
];

export function HostApplicationPage() {
  const state = useLoad<{ application: Application | null }>(
    "/me/host-application",
  );
  useEffect(() => {
    clearHostIntent();
  }, []);
  return (
    <div className="app pm-inner-page">
      <HomeHeader accountRole="hote" />
      <main
        id="contenu-principal"
        tabIndex={-1}
        className="pm-wizard pm-wizard--host pm-host-application"
      >
        <nav className="pm-breadcrumb" aria-label="Fil d’Ariane">
          <a href="#/devenir-hote">Devenir hôte</a>
          <span aria-hidden="true">/</span>
          <span>Candidature</span>
        </nav>
        {!state.data ? (
          <LoadState error={state.error} retry={state.reload} />
        ) : (
          <ApplicationForm initial={state.data.application} />
        )}
      </main>
      <HomeFooter />
    </div>
  );
}

function ApplicationForm({ initial }: { initial: Application | null }) {
  const session = useSession();
  const profile = session.profile!;
  const [values, setValues] = useState<Details>(
    () =>
      initial?.details ?? {
        firstName: profile.firstName,
        lastName: profile.lastName,
        city: profile.city,
        languages: profile.languages,
        description: profile.description || "",
        capacity: null,
        priceCents: null,
        days: [],
        additionalInformation: "",
      },
  );
  const [step, setStep] = useState(
    initial?.submittedAt ? 4 : initial?.step || 1,
  );
  const [otherLanguage, setOtherLanguage] = useState(() =>
    values.languages
      .filter(
        (item) =>
          !languages.some((label) => label.toLocaleLowerCase("fr") === item),
      )
      .join(", "),
  );
  const [price, setPrice] = useState(() =>
    values.priceCents === null ? "" : String(values.priceCents / 100),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApplicationError | null>(null);
  const [acceptTerms, setAcceptTerms] = useState(false),
    [acceptCharter, setAcceptCharter] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const choices = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    heading.current?.focus();
    window.scrollTo(0, 0);
  }, [step]);
  useEffect(() => {
    if (!error?.group || !choices.current) return;
    choices.current.querySelector("input")?.focus({ preventScroll: true });
    choices.current.scrollIntoView({ block: "center" });
  }, [error]);
  function change<K extends keyof Details>(key: K, value: Details[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    if (!error?.group || error.group === key) setError(null);
  }
  function toggle(key: "languages" | "days", value: string) {
    const tag = value.toLocaleLowerCase("fr");
    change(
      key,
      values[key].includes(tag)
        ? values[key].filter((item) => item !== tag)
        : [...values[key], tag],
    );
  }
  async function stripe() {
    const result = await api<{ url: string }>(
      "/me/host/onboarding",
      json("POST", { returnTo: "application" }),
    );
    const destination = new URL(result.url);
    if (
      destination.protocol !== "https:" ||
      destination.hostname !== "connect.stripe.com"
    )
      throw new ApiError(502, "stripe_link_unavailable");
    window.location.assign(destination.href);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const details = {
      ...values,
      priceCents: price === "" ? null : Math.round(Number(price) * 100),
      languages: [
        ...new Set([
          ...values.languages.filter((item) =>
            languages.some((label) => label.toLocaleLowerCase("fr") === item),
          ),
          ...otherLanguage
            .split(",")
            .map((item) => item.trim().toLocaleLowerCase("fr"))
            .filter(Boolean),
        ]),
      ],
    };
    setValues(details);
    if (step === 1 && !details.languages.length) {
      setError({
        group: "languages",
        message: "Choisissez au moins une langue.",
      });
      return;
    }
    if (step === 2 && !values.days.length) {
      setError({
        group: "days",
        message: "Choisissez au moins un jour disponible.",
      });
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (step < 3) {
        await api(
          "/me/host-application",
          json("PUT", { details, step: step + 1 }),
        );
        setStep(step + 1);
      } else {
        await api(
          "/me/host-application/submit",
          json("POST", { details, acceptTerms, acceptCharter }),
        );
        session.setProfile({
          ...profile,
          firstName: values.firstName.trim(),
          lastName: values.lastName.trim(),
          city: values.city.trim(),
          languages: details.languages,
          description: values.description.trim(),
        });
        setStep(4);
      }
    } catch (cause) {
      setError({ message: errorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }
  function textField(
    key: "firstName" | "lastName" | "city",
    label: string,
    placeholder?: string,
  ) {
    return (
      <label className="pm-field">
        {label} *
        <input
          name={key}
          value={values[key]}
          required
          maxLength={80}
          placeholder={placeholder}
          autoComplete={
            key === "firstName"
              ? "given-name"
              : key === "lastName"
                ? "family-name"
                : "address-level2"
          }
          onChange={(event) => change(key, event.target.value)}
        />
      </label>
    );
  }
  const choiceError = error?.group && (
    <p id="application-error" className="pm-form-error" role="alert">
      {error.message}
    </p>
  );
  return (
    <>
      <ol className="pm-stepper" aria-label="Étapes de la candidature">
        {[1, 2, 3, 4].map((number) => (
          <li
            key={number}
            className={step >= number ? "is-complete" : ""}
            aria-current={step === number ? "step" : undefined}
          >
            <span>
              {number === 4 ? (
                <img
                  src={`/ready/${step === 4 ? "7e0cb" : "ba7b9"}.svg`}
                  alt="Confirmation"
                />
              ) : (
                number
              )}
            </span>
          </li>
        ))}
      </ol>
      {step < 4 ? (
        <form
          className={`pm-form-card pm-form-card--step-${step}`}
          onSubmit={submit}
        >
          <header>
            <h1 ref={heading} tabIndex={-1}>
              {titles[step - 1]}
            </h1>
            <p>{subtitles[step - 1]}</p>
          </header>
          <fieldset disabled={busy} className="pm-host-application__fields">
            {step === 1 && (
              <>
                <div className="pm-field-row">
                  {textField("firstName", "Prénom", "Ex. Amina")}
                  {textField("lastName", "Nom", "Ex. Kali")}
                </div>
                {textField("city", "Ville", "Ex. Grenoble")}
                <fieldset
                  ref={choices}
                  className="pm-choices"
                  data-required-group="languages"
                  aria-describedby={
                    error?.group === "languages"
                      ? "application-error"
                      : undefined
                  }
                >
                  <legend>
                    Langues parlées <span>*</span>
                  </legend>
                  {choiceError}
                  <div>
                    {languages.map((label) => (
                      <label key={label}>
                        <input
                          type="checkbox"
                          checked={values.languages.includes(
                            label.toLocaleLowerCase("fr"),
                          )}
                          onChange={() => toggle("languages", label)}
                        />
                        {label}
                      </label>
                    ))}
                    <label className="pm-host-application__other">
                      Autre
                      <input
                        name="otherLanguage"
                        maxLength={80}
                        aria-label="Autre langue"
                        value={otherLanguage}
                        onChange={(event) => {
                          setOtherLanguage(event.target.value);
                          if (/[^\s,]/.test(event.target.value)) setError(null);
                        }}
                      />
                    </label>
                  </div>
                </fieldset>
                <label className="pm-field">
                  Présentez-vous *
                  <textarea
                    name="description"
                    value={values.description}
                    minLength={100}
                    maxLength={1000}
                    required
                    placeholder="Parlez de votre passion pour la cuisine, votre histoire, ce qui vous motive à partager votre table…"
                    onChange={(event) =>
                      change("description", event.target.value)
                    }
                  />
                  <small>
                    Minimum 100 caractères · {values.description.trim().length}
                    /1000
                  </small>
                </label>
              </>
            )}
            {step === 2 && (
              <>
                <div className="pm-field-row">
                  <label className="pm-field">
                    Capacité maximale *
                    <input
                      name="capacity"
                      type="number"
                      min={1}
                      max={100}
                      step={1}
                      value={values.capacity ?? ""}
                      required
                      placeholder="Ex. 3"
                      onChange={(event) =>
                        change(
                          "capacity",
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                        )
                      }
                    />
                  </label>
                  <label className="pm-field">
                    Prix par personne (moyenne) *
                    <input
                      name="price"
                      type="number"
                      min={0}
                      max={1000}
                      step="0.01"
                      value={price}
                      placeholder="€"
                      required
                      onChange={(event) => setPrice(event.target.value)}
                    />
                  </label>
                </div>
                <fieldset
                  ref={choices}
                  className="pm-choices"
                  data-required-group="days"
                  aria-describedby={
                    error?.group === "days" ? "application-error" : undefined
                  }
                >
                  <legend>
                    Jours disponibles <span>*</span>
                  </legend>
                  {choiceError}
                  <div>
                    {days.map((label) => (
                      <label key={label}>
                        <input
                          type="checkbox"
                          checked={values.days.includes(
                            label.toLocaleLowerCase("fr"),
                          )}
                          onChange={() => toggle("days", label)}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="pm-field">
                  Informations supplémentaires
                  <textarea
                    name="additionalInformation"
                    value={values.additionalInformation}
                    maxLength={1000}
                    placeholder="Accès, parking, informations importantes pour les invités…"
                    onChange={(event) =>
                      change("additionalInformation", event.target.value)
                    }
                  />
                </label>
              </>
            )}
            {step === 3 && (
              <>
                <div className="pm-field">
                  <label>Pièce d’identité et vérification</label>
                  <button
                    className="pm-upload pm-host-application__stripe"
                    name="action"
                    value="stripe"
                    type="submit"
                  >
                    <span className="pm-upload__icon">
                      <img src="/ready/9df3c.svg" alt="" />
                    </span>
                    <strong>Vérifier mon identité sur Stripe</strong>
                    <small>
                      Vos justificatifs sont transmis directement à Stripe.
                    </small>
                  </button>
                </div>
                <div className="pm-field">
                  <label>Coordonnées bancaires</label>
                  <button
                    type="submit"
                    name="action"
                    value="stripe"
                    className="pm-host-application__bank"
                  >
                    Renseigner mon compte sur Stripe
                  </button>
                  <small>
                    Pour recevoir vos versements de test, sur l’interface
                    sécurisée de Stripe.
                  </small>
                </div>
                <section className="pm-fees">
                  <h2>Récapitulatif des frais</h2>
                  <dl>
                    <div>
                      <dt>Commission PlateMate</dt>
                      <dd>15 %</dd>
                    </div>
                    <div>
                      <dt>Frais de transaction</dt>
                      <dd>Inclus</dd>
                    </div>
                  </dl>
                  <small>
                    Exemple : pour un repas à 25 €/personne avec 4 invités, vous
                    recevez <span>85 €</span>.
                  </small>
                </section>
                <div className="pm-consents">
                  <label>
                    <input
                      name="acceptTerms"
                      type="checkbox"
                      required
                      checked={acceptTerms}
                      onChange={(event) => setAcceptTerms(event.target.checked)}
                    />
                    <span>
                      J’accepte les{" "}
                      <a href="#/cgu" target="_blank" rel="noopener">
                        conditions d’utilisation
                      </a>{" "}
                      et j’ai pris connaissance de la{" "}
                      <a
                        href="#/confidentialite"
                        target="_blank"
                        rel="noopener"
                      >
                        politique de confidentialité
                      </a>
                      . *
                    </span>
                  </label>
                  <label>
                    <input
                      name="acceptCharter"
                      type="checkbox"
                      required
                      checked={acceptCharter}
                      onChange={(event) =>
                        setAcceptCharter(event.target.checked)
                      }
                    />
                    <span>
                      J’accepte la{" "}
                      <a href="#/charte-hote" target="_blank" rel="noopener">
                        charte de l’hôte
                      </a>{" "}
                      et m’engage à respecter les règles de sécurité et
                      d’hygiène. *
                    </span>
                  </label>
                </div>
              </>
            )}
          </fieldset>
          <div className="pm-form-action-group">
            <div className="pm-form-actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  if (step === 1) window.location.hash = "#/devenir-hote";
                  else setStep(step - 1);
                }}
              >
                <img
                  src={`/ready/${step === 1 ? "20adb" : "b64e3"}.svg`}
                  alt=""
                />
                Retour
              </button>
              <button
                type="submit"
                className="pm-button pm-button--red"
                disabled={busy}
              >
                {busy
                  ? "Enregistrement…"
                  : step === 3
                    ? "Confirmer"
                    : "Continuer"}
                <img src="/ready/5b5e3.svg" alt="" />
              </button>
            </div>
            {step === 3 && (
              <p className="pm-verification-delay">
                Après confirmation, vos informations seront enregistrées. La
                vérification bancaire est assurée par Stripe.
              </p>
            )}
          </div>
          {error && !error.group && (
            <p className="pm-form-error" role="alert">
              {error.message}
            </p>
          )}
        </form>
      ) : (
        <>
          <section className="pm-form-card pm-confirmation">
            <span className="pm-confirmation__icon">
              <img src="/ready/29bf5.svg" alt="" />
            </span>
            <div className="pm-confirmation__heading">
              <h1 ref={heading} tabIndex={-1}>
                Candidature enregistrée !
              </h1>
              <p>
                Merci {values.firstName}, vos informations pour devenir hôte
                sont enregistrées sur PlateMate.
              </p>
            </div>
            <div className="pm-confirmation__body">
              <VerificationStatus>
                {(payoutsEnabled) => (
                  <>
                    <div className="pm-next-steps">
                      <h2>Prochaines étapes</h2>
                      <div>
                        <span>1</span>
                        <div>
                          <strong>Vos informations sont enregistrées</strong>
                          <p>Retrouvez-les dans votre espace hôte.</p>
                        </div>
                      </div>
                      <div>
                        <span>2</span>
                        <div>
                          <strong>
                            {payoutsEnabled
                              ? "Compte Stripe prêt"
                              : "Vérification de votre compte"}
                          </strong>
                          <p>
                            {payoutsEnabled
                              ? "Vos versements de test sont activés."
                              : "Complétez les informations demandées par Stripe."}
                          </p>
                        </div>
                      </div>
                      <div>
                        <span>3</span>
                        <div>
                          <strong>Publiez votre première expérience</strong>
                          <p>Préparez votre menu et vos créneaux.</p>
                        </div>
                      </div>
                    </div>
                    <div className="pm-confirmation__actions">
                      <button
                        className={`pm-button pm-button--${payoutsEnabled ? "outline" : "red"}`}
                        disabled={busy}
                        type="button"
                        onClick={async () => {
                          if (busy) return;
                          setBusy(true);
                          setError(null);
                          try {
                            await stripe();
                          } catch (cause) {
                            setError({ message: errorMessage(cause) });
                            setBusy(false);
                          }
                        }}
                      >
                        {busy
                          ? "Ouverture…"
                          : payoutsEnabled
                            ? "Modifier mon compte Stripe"
                            : "Compléter mon compte Stripe"}
                      </button>
                      <a
                        className={`pm-button pm-button--${payoutsEnabled ? "red" : "outline"}`}
                        href="#/creer-repas"
                      >
                        Créer mon premier repas
                      </a>
                      <a href="#accueil" className="pm-history__link">
                        Retour à l’accueil
                      </a>
                      <button
                        type="button"
                        className="pm-history__link"
                        disabled={busy}
                        onClick={() => {
                          setError(null);
                          setStep(1);
                        }}
                      >
                        Modifier mes informations
                      </button>
                    </div>
                  </>
                )}
              </VerificationStatus>
            </div>
            <p className="pm-confirmation__help">
              Une question ?{" "}
              <a href="mailto:weareplatemate@gmail.com">Contactez PlateMate</a>
            </p>
            {error && <p role="alert">{error.message}</p>}
          </section>
        </>
      )}
    </>
  );
}

function VerificationStatus({
  children,
}: {
  children: (payoutsEnabled: boolean) => ReactNode;
}) {
  const state = useLoad<{ payoutsEnabled: boolean }>("/me/host/payout-account");
  return state.data ? (
    <>
      <p>
        {state.data.payoutsEnabled
          ? "Stripe autorise les versements sur votre compte."
          : "La vérification Stripe reste à compléter pour recevoir vos versements."}
      </p>
      {children(state.data.payoutsEnabled)}
    </>
  ) : (
    <LoadState error={state.error} retry={state.reload} />
  );
}
