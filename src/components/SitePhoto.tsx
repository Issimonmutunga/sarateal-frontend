import type { SitePhoto as Photo } from "../lib/seo";

/** A wide section picture. Phones get the half-width file. */
export function SitePhoto({ photo, eager = false }: { photo: Photo; eager?: boolean }) {
  return (
    <figure className="site-photo">
      <img
        src={photo.src}
        srcSet={`${photo.small} 640w, ${photo.src} ${photo.width}w`}
        sizes="(min-width: 1240px) 1160px, 94vw"
        alt={photo.alt}
        width={photo.width}
        height={photo.height}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
      />
    </figure>
  );
}
