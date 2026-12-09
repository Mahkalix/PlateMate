import { useEffect, useRef, useState } from "react";
import { HomeHeader } from "../sections/HomeHeader";
import { HomeFooter } from "../sections/HomeFooter";
import { Button } from "../components/Button";

const benefits = [
  [
    "6a0ac.svg",
    "Revenu complémentaire",
    "Gagnez entre 400€ et 1 200€ par mois en accueillant 2 à 3 fois par semaine. Aucune charge fixe, vous contrôlez tout.",
  ],
  [
    "4fd13.svg",
    "Rencontres culturelles",
    "Échangez avec des voyageurs du monde entier, partagez votre culture et créez des liens authentiques.",
  ],
  [
    "c8311.svg",
    "Vous restez maître",
    "Choisissez vos dates, vos menus, le nombre d'invités. Vous acceptez ou refusez chaque réservation.",
  ],
];
const faq = [
  [
    "Comment devenir hôte sur PlateMate ?",
    "Cliquez sur Commencer, présentez-vous puis indiquez vos disponibilités et votre capacité d’accueil. Le parcours vous guide ensuite vers les informations nécessaires à votre candidature.",
  ],
  [
    "Est-ce que je choisis mon menu et mes dates ?",
    "Oui. Vous choisissez ce que vous souhaitez cuisiner, vos disponibilités et le nombre de personnes que vous pouvez accueillir. Votre proposition doit décrire clairement le repas et ses ingrédients.",
  ],
  [
    "Comment prendre en compte les allergies des invités ?",
    "Renseignez précisément les ingrédients et les risques de contamination croisée. En cas de doute sur votre capacité à respecter une contrainte alimentaire, ne confirmez pas la réservation et échangez avec l’invité.",
  ],
  [
    "Comment fonctionnent les paiements dans le MVP ?",
    "Le MVP utilise Stripe Connect en mode test : les paiements, rechargements et virements sont simulés. Aucun argent réel n’est encaissé ni versé pendant ces essais.",
  ],
  [
    "Que puis-je tester sur cette preview ?",
    "Vous pouvez créer un compte, enregistrer votre candidature, proposer un repas et tester les réservations. Les paiements et versements utilisent Stripe en mode test. Vos données de compte et vos échanges sont enregistrés : utilisez des informations adaptées à ces essais.",
  ],
];
function StartLink() {
  return (
    <Button className="pm-host__start" variant="yellow" to="#/candidature">
      <span>Commencer</span>
      <img src="/ready/eb2be.svg" alt="" />
    </Button>
  );
}
export function HostPage() {
  const [videoStarted, setVideoStarted] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoStarted) video.current?.focus();
  }, [videoStarted]);
  return (
    <div className="app pm-inner-page">
      <HomeHeader />
      <main id="contenu-principal" tabIndex={-1} className="pm-host">
        <section className="pm-host__hero">
          <img
            className="pm-host__flourish pm-host__flourish--top"
            src="/ready/5de6a.svg"
            alt=""
          />
          <img
            className="pm-host__flourish pm-host__flourish--bottom"
            src="/ready/bfcd5.svg"
            alt=""
          />
          <div>
            <h1>Transformez votre table en expérience</h1>
            <p>
              Vous adorez cuisiner ? Ouvrez votre table aux curieux du monde
              entier. Vous fixez vos dates, votre menu, votre prix. On s'occupe
              du reste.
            </p>
            <StartLink />
          </div>
          <img
            className="pm-host__photo"
            src="/ready/05e3a.png"
            alt="Un repas partagé autour d’une table"
          />
        </section>
        <section className="pm-host__benefits">
          <h2>
            Pourquoi devenir <span className="pm-host__badge">hôte</span> ?
          </h2>
          <div>
            {benefits.map(([icon, title, text]) => (
              <article key={title}>
                <span>
                  <img src={`/ready/${icon}`} alt="" />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section
          className="pm-host__video"
          aria-label="Présentation de PlateMate"
        >
          {videoStarted ? (
            <video
              ref={video}
              controls
              autoPlay
              playsInline
              preload="metadata"
              poster="/ready/447f8.png"
              aria-label="Pourquoi devenir hôte sur PlateMate"
              aria-describedby="host-video-transcript"
              tabIndex={0}
            >
              <source
                src="/videos/pourquoi-devenir-hote.mp4"
                type="video/mp4"
              />
              Votre navigateur ne permet pas de lire cette vidéo.
              <a href="/videos/pourquoi-devenir-hote.mp4">
                Télécharger la vidéo
              </a>
            </video>
          ) : (
            <button
              aria-label="Voir la vidéo Pourquoi devenir hôte"
              onClick={() => setVideoStarted(true)}
            >
              <img
                className="pm-host__poster"
                src="/ready/447f8.png"
                alt="Pourquoi devenir hôte ? La réponse en vidéo !"
              />
              <span className="pm-host__video-overlay" aria-hidden="true" />
              <span className="pm-host__play" aria-hidden="true">
                <img src="/ready/517b2.svg" alt="" />
              </span>
            </button>
          )}
          <details className="pm-host__video-transcript">
            <summary>Lire le texte de la vidéo</summary>
            <div id="host-video-transcript">
              <p>
                Pourquoi devenir hôte ? Avec PlateMate, tout commence à votre
                table. Votre spécialité, leur coup de cœur. Partagez votre
                passion. Une table, des rencontres. Faites de la place aux
                nouvelles histoires. Votre menu, vos dates, votre rythme. Vous
                choisissez quand recevoir. Plus qu’un repas : des moments qui
                restent. Ouvrez votre table. Créez des liens. Devenez hôte.
              </p>
              <p>
                Musique :{" "}
                <a href="https://pixabay.com/music/smooth-jazz-just-friends-candombe-instrumental-111587/">
                  Just friends (candombe instrumental), davisblicher
                </a>{" "}
                ({" "}
                <a href="https://pixabay.com/service/license-summary/">
                  licence Pixabay
                </a>
                ).
              </p>
            </div>
          </details>
        </section>
        <section className="pm-host__faq">
          <h2>FAQ</h2>
          {faq.map(([question, answer]) => (
            <details key={question}>
              <summary>
                {question}
                <img src="/ready/9b219.svg" alt="" />
              </summary>
              <p>{answer}</p>
              <img
                className="pm-host__faq-line"
                src="/ready/799a8.svg"
                alt=""
              />
            </details>
          ))}
        </section>
        <section className="pm-host__join">
          <h2>Prêt à partager votre table ?</h2>
          <p>
            Rejoignez plus de 1 200 hôtes qui partagent leur passion culinaire
          </p>
          <StartLink />
        </section>
      </main>
      <HomeFooter />
    </div>
  );
}
