export function CommunityGallery() {
  return (
    <section id="communaute" className="pm-gallery">
      <div className="pm-gallery__title">
        <div className="pm-container">
          <p className="pm-eyebrow">La communauté en images</p>
          <h2>Des repas, des cultures, des rencontres.</h2>
        </div>
      </div>
      <div className="pm-container">
        <div className="pm-gallery__photo">
          <img
            src="/ready/0779f.png"
            alt="Plats partagés autour d’une table"
            loading="lazy"
          />
          <img
            src="/ready/e4fc9.png"
            alt="Préparation d’un repas"
            loading="lazy"
          />
          <img
            src="/ready/6c98d.png"
            alt="Repas partagé autour d’une table"
            loading="lazy"
          />
          <img
            src="/ready/948da.png"
            alt="Convives réunis pour partager un repas"
            loading="lazy"
          />
          <img
            src="/ready/27689.png"
            alt="Grande tablée conviviale"
            loading="lazy"
          />
          <img
            src="/ready/0b731.png"
            alt="Plats dressés à table"
            loading="lazy"
          />
        </div>
        <a
          href="https://www.instagram.com/weareplatemate/"
          className="pm-gallery__share"
        >
          <img src="/home/InstagramIcon.svg" alt="" />
          <div>
            <strong>Partagez vos moments</strong>
            <p>
              Partagez vos plus beaux moments avec nous sur Instagram en nous
              identifiant @weareplatemate.
            </p>
          </div>
        </a>
      </div>
    </section>
  );
}
