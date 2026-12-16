import { useRef, useState } from "react";
import { Play, X } from "lucide-react";
import { useMuted } from "./table-sound";
import styles from "./trailer.module.css";

export function Trailer() {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const muted = useMuted();
  const [failed, setFailed] = useState(false);

  function watch() {
    const player = video.current!;
    const cut = window.matchMedia("(max-aspect-ratio: 1/1)").matches ? "Vertical" : "Widescreen";
    setFailed(false);
    dialog.current!.showModal();
    player.muted = muted;
    player.dataset.cut = cut;
    const format = player.canPlayType('video/webm; codecs="vp9, opus"') ? "webm" : "mp4";
    player.src = `https://poppycock-media.mistystep.io/launch/v2/${cut}.${format}`;
    // Stay within the click gesture on mobile. Native controls handle a blocked start.
    void player.play().catch(() => {});
  }

  function stop() {
    const player = video.current!;
    player.pause();
    player.removeAttribute("src");
    player.load();
  }

  return (
    <>
      <button className={styles.ticket} type="button" aria-haspopup="dialog" onClick={watch}>
        <Play size={17} fill="currentColor" aria-hidden="true" />
        <span>Watch trailer</span>
      </button>
      <dialog
        ref={dialog}
        aria-label="Poppycock trailer"
        className={styles.cinema}
        onClose={stop}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className={styles.strip}>
          <span>Poppycock · 0:32</span>
          <button type="button" aria-label="Close trailer" onClick={() => dialog.current?.close()}>
            <X size={22} />
          </button>
        </div>
        <video
          ref={video}
          controls
          playsInline
          preload="none"
          aria-label="A round of Poppycock"
          aria-describedby="trailer-story"
          hidden={failed}
          onError={(event) => {
            if (event.currentTarget.hasAttribute("src")) setFailed(true);
          }}
        />
        {failed && <p role="alert">The trailer couldn’t load. Close it to keep playing.</p>}
        <p className="sr-only" id="trailer-story">
          What makes Earth hum? You invent a bluff about the Moon pulling on molten iron. Fox and
          Kit both believe you. You earn two points for fooling them and two more for spotting the
          truth, ocean waves.
        </p>
      </dialog>
    </>
  );
}
