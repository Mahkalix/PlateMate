import { Button } from "../components/Button";

export function Hero() {
  return (
    <section className="pm-hero">
      <img className="pm-hero__overlay" src="/ready/fa2e4.svg" alt="" />
      <div className="pm-hero__content">
        <p className="pm-eyebrow">Expériences culinaires uniques</p>
        <h1>
          Nouvelles saveurs,
          <span>nouvelles rencontres.</span>
        </h1>
        <p>
          Des hôtes passionnés vous ouvrent leur cuisine. Réservez votre place,
          découvrez de nouvelles saveurs et repartez avec une belle histoire.
        </p>
        <div className="pm-hero__actions">
          <Button to="#/explorer" variant="yellow">
            Explorer les expériences{" "}
            <img src="/home/ArrowRightCircle.svg" alt="" />
          </Button>
          <Button to="#/devenir-hote" variant="outline">
            Devenez hôte <img src="/ready/5b5e3.svg" alt="" />
          </Button>
        </div>
      </div>
    </section>
  );
}
