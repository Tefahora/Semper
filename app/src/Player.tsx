import { useState } from "react";
import { api } from "./api";
import { address, baseName } from "./state";
import { t } from "./strings";

/** A video or a sound of the project, in the player of the engine. */
export function Player(props: {
  id: number;
  path: string;
  mime: string;
  version: string;
  onError: (problem: string) => void;
}) {
  const { id, path, mime, version, onError } = props;
  const [failed, setFailed] = useState(false);
  const common = {
    controls: true,
    // The file is already here.
    controlsList: "nodownload",
    src: address("media", id, path, version),
    "aria-label": baseName(path),
    onError: () => setFailed(true),
  };
  return (
    <div className="seen player">
      {mime.startsWith("audio/") ? (
        <audio {...common} />
      ) : (
        // Some have a sound that is known, and a picture that is not.
        <video {...common} onLoadedMetadata={(event) => setFailed(event.currentTarget.videoWidth === 0)} />
      )}
      {failed && (
        <p className="hint">
          {t.notPlayed}
          <button onClick={() => api.openMedia(id, path).catch((problem) => onError(String(problem)))}>{t.openPlayer}</button>
        </p>
      )}
    </div>
  );
}
