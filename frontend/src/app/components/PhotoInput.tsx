import { useId, useState } from "react";

async function preparePhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 15 * 1024 * 1024
  )
    throw new Error("Choisissez une image JPG, PNG ou WebP de moins de 15 Mo.");
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("L’image ne peut pas être préparée.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.55, 0.4]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= 300000) return data;
    }
    throw new Error(
      "Cette image est trop détaillée. Choisissez une photo plus petite.",
    );
  } finally {
    image.close();
  }
}

export function PhotoInput({
  label,
  value,
  onChange,
  onBusyChange,
  icon,
}: {
  label: string;
  value: string | null;
  onChange: (photo: string | null) => void;
  onBusyChange?: (busy: boolean) => void;
  icon?: string;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="pm-photo-input">
      {value && <img src={value} alt={label} />}
      <label htmlFor={id}>
        {icon && !value && <img src={icon} alt="" />}
        {busy
          ? "Préparation…"
          : value
            ? "Changer la photo"
            : "Ajouter une photo"}
      </label>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={label}
        disabled={busy}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setBusy(true);
          onBusyChange?.(true);
          setError("");
          try {
            onChange(await preparePhoto(file));
          } catch (cause) {
            setError(
              cause instanceof Error ? cause.message : "Image illisible.",
            );
          } finally {
            setBusy(false);
            onBusyChange?.(false);
            event.target.value = "";
          }
        }}
      />
      {value && (
        <button type="button" onClick={() => onChange(null)}>
          Retirer la photo
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
