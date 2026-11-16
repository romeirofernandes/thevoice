// Retry a stale development/deployment chunk once, without exposing the crawler fallback as the app UI.
const root = document.getElementById("root")!;
import("./main")
  .then(() => {
    sessionStorage.removeItem("voice-load-retry");
  })
  .catch(() => {
    if (!sessionStorage.getItem("voice-load-retry")) {
      sessionStorage.setItem("voice-load-retry", "1");
      location.reload();
      return;
    }
    document.documentElement.removeAttribute("data-app-loading");
    root.innerHTML =
      '<div class="static-page"><h1>the voice</h1><p>The app could not load. Reload to try again.</p><button onclick="location.reload()">Reload the voice</button></div>';
  });
