/** What an agent sends that is not words. */
import type { Image } from "./api";
import { PDF } from "./images";

export function Media({ images }: { images: Image[] }) {
  return images.map(({ mime, data, name }, index) => {
    const source = `data:${mime};base64,${data}`;
    if (mime.startsWith("audio/")) return <audio key={index} controls src={source} aria-label={name} />;
    if (mime === PDF) {
      return (
        <span key={index} className="document">
          {name}
        </span>
      );
    }
    return <img key={index} className="shown-image" src={source} alt={name ?? ""} />;
  });
}
