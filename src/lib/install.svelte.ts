/** Chrome's install event, which TypeScript doesn't know about. */
interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const installed =
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
// iPads report themselves as Macs, but Macs have no touch screen.
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

let event = $state.raw<InstallEvent | null>(null);

// Browsers only send this when the app can be installed and isn't yet.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  event = e as InstallEvent;
});
window.addEventListener('appinstalled', () => (event = null));

export const install = {
  /** 'button': we can ask the browser. 'steps': iPhone, by hand. null: installed already, or not possible. */
  get offer(): 'button' | 'steps' | null {
    if (installed) return null;
    return event ? 'button' : isApple ? 'steps' : null;
  },
  async ask() {
    const current = event;
    // Each event works once. The browser sends a new one if the person can be asked again.
    event = null;
    await current?.prompt();
  },
};
