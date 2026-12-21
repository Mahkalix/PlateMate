import { useMobile } from "../useMobile";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, json, errorMessage, ApiError } from "../api";
import { HomeHeader } from "../sections/HomeHeader";
import { HomeFooter } from "../sections/HomeFooter";
import { LoadState, useLoad } from "./ConnectedPages";
import { useSession } from "../Session";

type FeedbackData = {
  title: string;
  startsAt: string;
  partySize: number;
  hostId: string;
  hostName: string;
  slotId: string;
  canReview: boolean;
  paymentRequired: boolean;
  rating: number | null;
  comment: string | null;
  feedback: { tipCents: number; privateMessage: string } | null;
};
const criteria = {
  cuisine: "La cuisine",
  welcome: "L’accueil",
  ambience: "L’ambiance",
  accuracy: "Conforme à l’annonce",
};
const tags = [
  "Cuisine généreuse",
  "Hôte chaleureux",
  "Belles rencontres",
  "J’ai appris des choses",
  "Lieu agréable",
  "Bien adapté à mon régime",
];
const feedbackSteps = [
  "Confirmer le repas",
  "Votre note",
  "Racontez",
  "Pourboire",
];
const money = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

export function AfterMealPage({ host, id }: { host: boolean; id: string }) {
  return (
    <div className="app pm-inner-page">
      <HomeHeader accountRole={host ? "hote" : "invite"} />
      <main
        id="contenu-principal"
        tabIndex={-1}
        className={host ? "pm-after pm-after--host" : "pm-after"}
      >
        {host ? (
          <HostAfterMeal key={id} id={id} />
        ) : (
          <GuestAfterMeal key={id} id={id} />
        )}
      </main>
      <HomeFooter />
    </div>
  );
}

function MealHeading({
  title,
  startsAt,
  people,
  name,
}: {
  title: string;
  startsAt: string;
  people: number;
  name?: string;
}) {
  return (
    <header className="pm-after__heading">
      <h1>Après le repas</h1>
      <h2>{title}</h2>
      <p>
        {name && (
          <span>
            <img src="/aftermeal/4c9c7.svg" alt="" />
            Avec {name}
          </span>
        )}
        <span>
          <img src="/aftermeal/62574.svg" alt="" />
          <time dateTime={startsAt}>
            {new Date(startsAt).toLocaleDateString("fr-FR", {
              weekday: "short",
              day: "numeric",
              month: "short",
            })}
          </time>
        </span>
        <span>
          <img src="/aftermeal/1150b.svg" alt="" />
          {new Date(startsAt).toLocaleTimeString("fr-FR", {
            hour: "2-digit",
            minute: "2-digit",
          })}{" "}
          · {people} {people > 1 ? "invités" : "invité"}
        </span>
      </p>
    </header>
  );
}

function StarInput({
  name,
  value,
  onChange,
  global = false,
}: {
  name: string;
  value: number;
  onChange: (value: number) => void;
  global?: boolean;
}) {
  return (
    <fieldset className={`pm-stars${global ? " pm-stars--global" : ""}`}>
      <legend className="pm-sr-only">
        {global ? "Note globale" : criteria[name as keyof typeof criteria]}
      </legend>
      {[1, 2, 3, 4, 5].map((number) => (
        <label key={number} className={number <= value ? "is-selected" : ""}>
          <input
            type="radio"
            name={name}
            value={number}
            checked={value === number}
            onChange={() => onChange(number)}
            required={global}
            aria-label={`${number} sur 5`}
          />
          <img src={`/aftermeal/${global ? "7c6ed" : "dd8b5"}.svg`} alt="" />
        </label>
      ))}
      {global && (
        <span aria-hidden="true">{value ? `${value}/5` : "Note globale"}</span>
      )}
    </fieldset>
  );
}

function GuestAfterMeal({ id }: { id: string }) {
  const state = useLoad<FeedbackData>(
    `/me/bookings/${encodeURIComponent(id)}/aftermeal`,
  );
  const [attendance, setAttendance] = useState<"confirmed" | "problem" | null>(
    null,
  );
  const [rating, setRating] = useState(0);
  const [detailRatings, setDetailRatings] = useState<Record<string, number>>(
    {},
  );
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [privateMessage, setPrivateMessage] = useState("");
  const [tip, setTip] = useState(0);
  const [customTip, setCustomTip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [published, setPublished] = useState(false);
  const [report, setReport] = useState(false);
  const mobile = useMobile();
  const [step, setStep] = useState(1);
  const stepHeading = useRef<HTMLDivElement>(null);
  const confirmation = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const target = published ? confirmation.current : stepHeading.current;
    if (target) {
      target.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [step, published]);
  function goToStep(next: number) {
    setError("");
    setStep(next);
  }
  const hasReview = Boolean(comment.trim() || selectedTags.length);
  const lastStep = step === feedbackSteps.length;
  const progress =
    Number(attendance === "confirmed") + Number(rating > 0) + Number(hasReview);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || attendance !== "confirmed") return;
    if ((!mobile || step >= 3) && !hasReview) {
      if (mobile && step !== 3) setStep(3);
      setError("Choisissez au moins un mot-clé ou écrivez un avis.");
      event.currentTarget
        .querySelector<HTMLTextAreaElement>("[name=comment]")
        ?.focus();
      return;
    }
    if (mobile && !lastStep) {
      goToStep(step + 1);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(
        `/bookings/${encodeURIComponent(id)}/feedback`,
        json("POST", {
          attendance,
          rating,
          criteria: detailRatings,
          comment,
          privateMessage,
          tags: selectedTags,
          tipCents: tip,
        }),
      );
      setPublished(true);
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.code === "review_already_published"
      )
        state.reload();
      else setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  if (!state.data)
    return <LoadState error={state.error} retry={state.reload} />;
  const data = state.data;
  return (
    <>
      <MealHeading
        title={data.title}
        startsAt={data.startsAt}
        people={data.partySize}
        name={data.hostName}
      />
      {published || data.rating ? (
        <section className="pm-after__thanks">
          <h2 ref={confirmation} tabIndex={-1}>
            Merci pour votre avis !
          </h2>
          <p>
            Votre retour aide les prochains invités à découvrir cette table.
          </p>
          {data.rating && <p>Votre note : {data.rating}/5</p>}
          {(published ? tip : data.feedback?.tipCents || 0) > 0 && (
            <p>
              Pourboire enregistré :{" "}
              {money(published ? tip : data.feedback!.tipCents)}
            </p>
          )}
          <a className="pm-button pm-button--yellow" href="#/mes-repas/invite">
            Mes repas
          </a>
        </section>
      ) : data.paymentRequired ? (
        <section className="pm-after__thanks">
          <h2>Paiement en attente</h2>
          <p>
            Réglez votre réservation dans « Mes repas » avant de laisser un
            avis. Vous disposez de 14 jours après le repas pour le publier.
          </p>
          <a href="#/mes-repas/invite" className="pm-history__link">
            Retrouver mes repas
          </a>
        </section>
      ) : !data.canReview ? (
        <section className="pm-after__thanks">
          <h2>L’avis est indisponible</h2>
          <p>
            Vous pouvez publier un avis dans les 14 jours suivant un repas
            confirmé.
          </p>
          <a href="#/mes-repas/invite" className="pm-history__link">
            Retrouver mes repas
          </a>
        </section>
      ) : (
        <form
          className="pm-after__form"
          onSubmit={submit}
          data-step={mobile ? step : undefined}
        >
          {mobile ? (
            <div
              className="pm-after__steps"
              ref={stepHeading}
              tabIndex={-1}
              role="group"
              aria-labelledby="feedback-step feedback-heading"
            >
              <strong id="feedback-step">
                Étape {step} sur {feedbackSteps.length}
              </strong>
              <span id="feedback-heading">{feedbackSteps[step - 1]}</span>
              <div aria-hidden="true">
                {feedbackSteps.map((label, index) => (
                  <span
                    key={label}
                    className={index < step ? "is-active" : undefined}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="pm-after__progress">
              <label htmlFor="feedback-progress">{progress}/3</label>
              <progress id="feedback-progress" value={progress} max={3} />
              <p>
                {attendance
                  ? "Votre retour compte pour les prochains invités."
                  : "Commencez par confirmer le repas."}
              </p>
            </div>
          )}
          <fieldset disabled={busy}>
            {(!mobile || step === 1) && (
              <section className="pm-after__section">
                <h2 id="attendance-heading">
                  <span>1</span> Le repas a bien eu lieu ?
                </h2>
                <p>
                  Confirmez le repas pour donner votre avis et laisser un
                  pourboire à {data.hostName} si vous le souhaitez.
                </p>
                <div
                  className="pm-after__attendance"
                  role="radiogroup"
                  aria-labelledby="attendance-heading"
                >
                  <label
                    className={attendance === "confirmed" ? "is-selected" : ""}
                  >
                    <input
                      type="radio"
                      name="attendance"
                      value="confirmed"
                      checked={attendance === "confirmed"}
                      onChange={() => setAttendance("confirmed")}
                      required
                    />
                    <img src="/aftermeal/759e7.svg" alt="" />
                    Oui, tout s’est bien passé
                  </label>
                  <label
                    className={attendance === "problem" ? "is-selected" : ""}
                  >
                    <input
                      type="radio"
                      name="attendance"
                      value="problem"
                      checked={attendance === "problem"}
                      onChange={() => {
                        setAttendance("problem");
                        goToStep(1);
                      }}
                      required
                    />
                    <img src="/aftermeal/64f09.svg" alt="" />
                    Il y a eu un problème
                  </label>
                </div>
              </section>
            )}
            {attendance === "confirmed" && (!mobile || step === 2) && (
              <section className="pm-after__section">
                <h2>
                  <span>2</span> Votre note
                </h2>
                <p>
                  La note globale est publique. Le détail, facultatif, aide
                  votre hôte à progresser.
                </p>
                <div className="pm-after__criteria">
                  {Object.entries(criteria).map(([key, label]) => (
                    <div key={key}>
                      <span>{label}</span>
                      <StarInput
                        name={key}
                        value={detailRatings[key] || 0}
                        onChange={(value) =>
                          setDetailRatings((current) => ({
                            ...current,
                            [key]: value,
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
                <StarInput
                  name="rating"
                  value={rating}
                  onChange={setRating}
                  global
                />
              </section>
            )}
            {attendance === "confirmed" && (!mobile || step === 3) && (
              <section className="pm-after__section pm-after__review">
                <h2>
                  <span>3</span> Racontez
                </h2>
                <p>
                  Choisissez ce que vous avez aimé ou écrivez quelques mots.
                </p>
                <div className="pm-after__tags">
                  {tags.map((tag) => (
                    <button
                      type="button"
                      key={tag}
                      aria-pressed={selectedTags.includes(tag)}
                      onClick={() =>
                        setSelectedTags((current) =>
                          current.includes(tag)
                            ? current.filter((value) => value !== tag)
                            : [...current, tag],
                        )
                      }
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                <label>
                  Avis public
                  <textarea
                    name="comment"
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    maxLength={500}
                    required={selectedTags.length === 0}
                    placeholder="Ce que vous retiendrez de la soirée…"
                  />
                </label>
                <small className="pm-after__counter">
                  {comment.length} / 500
                </small>
                <label>
                  <span className="pm-after__private">
                    {mobile && <img src="/account/ca53b.svg" alt="" />}
                    Message privé pour {data.hostName} (facultatif)
                  </span>
                  <textarea
                    name="privateMessage"
                    value={privateMessage}
                    onChange={(event) => setPrivateMessage(event.target.value)}
                    maxLength={2000}
                    placeholder="Un mot rien que pour votre hôte…"
                  />
                </label>
              </section>
            )}
            {attendance === "confirmed" && (!mobile || step === 4) && (
              <section className="pm-after__tip">
                <h2 id="tip-heading">
                  Un petit merci en plus pour {data.hostName} ? (facultatif)
                </h2>
                <p>100 % reversé à l’hôte, sans commission.</p>
                <div role="radiogroup" aria-labelledby="tip-heading">
                  {[0, 200, 500].map((value) => (
                    <label
                      className={
                        !customTip && tip === value ? "is-selected" : ""
                      }
                      key={value}
                    >
                      <input
                        type="radio"
                        name="tip"
                        checked={!customTip && tip === value}
                        onChange={() => {
                          setCustomTip(false);
                          setTip(value);
                        }}
                      />
                      {value === 0
                        ? "Non merci"
                        : mobile
                          ? `${value / 100} €`
                          : money(value)}
                    </label>
                  ))}
                  <label className={customTip ? "is-selected" : ""}>
                    <input
                      type="radio"
                      name="tip"
                      checked={customTip}
                      onChange={() => {
                        setCustomTip(true);
                        setTip(0);
                      }}
                    />
                    Autre
                  </label>
                </div>
                {customTip && (
                  <label>
                    Montant du pourboire (€)
                    <input
                      name="tipAmount"
                      type="number"
                      min={0.01}
                      max={1000}
                      step="0.01"
                      required
                      value={tip / 100 || ""}
                      onChange={(event) =>
                        setTip(Math.round(Number(event.target.value) * 100))
                      }
                    />
                  </label>
                )}
                {tip > 0 && (
                  <p>
                    Le pourboire de {money(tip)} sera prélevé sur votre
                    portefeuille.{" "}
                    <a href="#/portefeuille/invite">Consulter mon solde</a>
                  </p>
                )}
              </section>
            )}
          </fieldset>
          {(mobile ? attendance !== "problem" : attendance === "confirmed") && (
            <div className="pm-after__actions">
              {mobile && step > 1 && (
                <button
                  className="pm-button pm-button--outline pm-after__back"
                  type="button"
                  disabled={busy}
                  onClick={() => goToStep(step - 1)}
                >
                  Retour
                </button>
              )}
              {mobile && !lastStep ? (
                <button
                  className="pm-button pm-button--yellow pm-after__next"
                  type="submit"
                >
                  Continuer
                </button>
              ) : (
                <button
                  className={`pm-button pm-button--${mobile ? "yellow" : "outline"} pm-after__submit`}
                  type="submit"
                  disabled={busy || !rating}
                >
                  {busy
                    ? "Publication…"
                    : tip > 0
                      ? `Publier${mobile ? "" : " mon avis"} et laisser ${money(tip)}`
                      : "Publier mon avis"}
                </button>
              )}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      {(published ||
        data.rating != null ||
        (!data.canReview && !data.paymentRequired)) && (
        <div className="pm-after__followup">
          <a
            className="pm-history__link"
            href={`#/messages/${encodeURIComponent(data.hostId)}`}
          >
            Écrire à l’hôte
          </a>
          <button
            type="button"
            className="pm-button pm-button--outline"
            aria-expanded={report}
            onClick={() => setReport(!report)}
          >
            Signaler un problème
          </button>
        </div>
      )}
      {(report ||
        (!published && (attendance === "problem" || data.paymentRequired))) && (
        <ReportForm slotId={data.slotId} />
      )}
    </>
  );
}

function HostAfterMeal({ id }: { id: string }) {
  const session = useSession();
  const state = useLoad<{
    title: string;
    startsAt: string;
    confirmedGuests: number;
    attendedGuests: number;
    reservations: number;
    reviewsReceived: number;
    netCents: number;
  }>(`/me/slots/${encodeURIComponent(id)}/aftermeal`);
  const [report, setReport] = useState(false);
  if (!state.data)
    return <LoadState error={state.error} retry={state.reload} />;
  const data = state.data;
  return (
    <>
      <MealHeading
        title={data.title}
        startsAt={data.startsAt}
        people={data.confirmedGuests}
        name={session.profile?.firstName}
      />
      <section className="pm-after__host-summary">
        <h2>
          <span className="pm-after__completed-icon">
            <img src="/aftermeal/eb608.svg" alt="" />
          </span>
          Votre repas, c’est fait !
        </h2>
        <p>
          Vos invités ont 14 jours pour publier un avis. Vous ne notez pas vos
          invités, mais vous pouvez signaler un problème.
        </p>
        <dl>
          <div>
            <dt>Invités venus</dt>
            <dd>
              {data.attendedGuests} / {data.confirmedGuests}
            </dd>
          </div>
          <div>
            <dt>Avis reçus</dt>
            <dd>
              {data.reviewsReceived} / {data.reservations}
            </dd>
          </div>
          <div>
            <dt>Versement</dt>
            <dd>{money(data.netCents)}</dd>
          </div>
        </dl>
        <div>
          <a href="#accueil" className="pm-button pm-button--yellow">
            Accueil
          </a>
          <button
            type="button"
            className="pm-button pm-button--outline"
            aria-expanded={report}
            onClick={() => setReport(!report)}
          >
            Signaler un problème
          </button>
        </div>
      </section>
      {report && <ReportForm slotId={id} />}
    </>
  );
}

function ReportForm({ slotId }: { slotId: string }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <section className="pm-after__thanks" role="status">
        <h2>Signalement enregistré</h2>
        <p>Votre description a été enregistrée pour le suivi de ce repas.</p>
        <a href="#/messages" className="pm-history__link">
          Retrouver mes échanges
        </a>
      </section>
    );
  return (
    <form
      className="pm-after__report"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          await api(
            `/me/slots/${encodeURIComponent(slotId)}/report`,
            json("POST", { reason }),
          );
          setSent(true);
        } catch (cause) {
          setError(errorMessage(cause));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>Signaler un problème</h2>
      <label>
        Expliquez ce qui s’est passé
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          minLength={10}
          maxLength={2000}
          required
          disabled={busy}
        />
      </label>
      <button
        className="pm-button pm-button--red"
        type="submit"
        disabled={busy}
      >
        {busy ? "Envoi…" : "Envoyer mon signalement"}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
