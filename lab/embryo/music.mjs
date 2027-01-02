/**
 * Optional background music for the viewer. Off until the visitor asks for it,
 * and nothing is downloaded before that first click.
 *
 * The file holds the 72-second loop plus half a second of wrapped audio at each
 * end. Looping between two points inside it stays seamless even though MP3
 * decoders add a little silence at the start.
 */

const MUSIC_URL = "/static/audio/squad-up-lounge-loop.mp3";
const LOOP_FROM = 0.25;
const LOOP_SECONDS = 72;
const MUSIC_LEVEL = 0.6; // The recording is mastered quietly, so this is still soft.
const PAUSED_LEVEL = 0.25;

export function createMusic(button) {
  let context = null, volume = null, loading = null;
  let on = false, paused = false;

  function fade() {
    if (!volume) return;
    const now = context.currentTime;
    volume.gain.cancelScheduledValues(now);
    volume.gain.setTargetAtTime(on ? (paused ? PAUSED_LEVEL : MUSIC_LEVEL) : 0, now, on ? 0.5 : 0.15);
  }

  function show() {
    button.setAttribute("aria-pressed", String(on));
    button.title = on ? "Turn music off" : "Turn music on";
  }

  async function load() {
    const answer = await fetch(MUSIC_URL);
    if (!answer.ok) throw new Error(`music: HTTP ${answer.status}`);
    const buffer = await context.decodeAudioData(await answer.arrayBuffer());
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = LOOP_FROM;
    source.loopEnd = LOOP_FROM + LOOP_SECONDS;
    source.connect(volume);
    source.start(0, LOOP_FROM);
  }

  async function toggle() {
    on = !on;
    show();
    try {
      if (!context) {
        context = new AudioContext();
        volume = context.createGain();
        volume.gain.value = 0;
        volume.connect(context.destination);
      }
      if (on) context.resume().catch(() => {});
      loading ||= load();
      await loading;
      fade();
    } catch (error) {
      console.warn(error);
      on = false;
      loading = null;
      show();
      button.title = "Music could not load. Click to try again.";
    }
  }

  button.addEventListener("click", toggle);
  // The film stops in a hidden tab, so the music does too.
  document.addEventListener("visibilitychange", () => {
    if (!context || !on) return;
    (document.hidden ? context.suspend() : context.resume()).catch(() => {});
  });
  show();

  return {
    /** Softer while the film is paused; the button alone turns it off. */
    setPaused(value) {
      if (paused === value) return;
      paused = value;
      fade();
    },
  };
}
