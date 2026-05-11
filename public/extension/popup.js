// MV3 popup. Reads the active tab's localStorage via chrome.scripting (the
// content runs in MAIN world so it sees the page's localStorage), then opens
// our pair-callback page with the token in the URL fragment.
//
// Why this works where the bookmarklet failed:
//   - chrome.scripting runs the function as a privileged extension script,
//     not via `javascript:` URI — CAMU's anti-debug can't intercept it.
//   - chrome.tabs.create initiates the navigation from the extension, not
//     from page JS — the URL fragment cannot be stripped by CAMU's hooked
//     `window.location` setter or `window.open`.
//
// The popup's app-origin is hardcoded — we ship one extension per app
// deployment. Update APP_ORIGIN if the prod URL ever changes.
const APP_ORIGIN = "https://z-attendance-automation.vercel.app";
const PORTAL_HOST = "student.bennetterp.camu.in";

const btn = document.getElementById("pairBtn");
const statusEl = document.getElementById("status");

function setStatus(message, kind) {
  statusEl.textContent = message;
  statusEl.className = "status " + (kind === "ok" ? "ok" : "err");
}

btn.addEventListener("click", async () => {
  btn.disabled = true;
  setStatus("Reading portal session…", "ok");
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    if (!tab || !tab.url || !tab.url.includes(PORTAL_HOST)) {
      setStatus(
        `Active tab must be on ${PORTAL_HOST}. Sign in to your portal first.`,
        "err",
      );
      btn.disabled = false;
      return;
    }

    // Inject a function that scans localStorage + sessionStorage for an MSAL
    // refresh-token entry. The function runs in the page's MAIN world so it
    // sees the same storage CAMU's app uses.
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      func: () => {
        const stores = [localStorage, sessionStorage];
        for (const store of stores) {
          for (let i = 0; i < store.length; i++) {
            const key = store.key(i);
            if (!key || !key.toLowerCase().includes("refreshtoken")) continue;
            const raw = store.getItem(key);
            if (!raw) continue;
            try {
              const v = JSON.parse(raw);
              if (
                v &&
                typeof v.secret === "string" &&
                v.secret.length > 100
              ) {
                return { ok: true, token: v.secret };
              }
            } catch (_) {}
          }
        }
        return { ok: false, error: "No refresh token in portal storage" };
      },
    });

    if (!result || !result.ok) {
      setStatus(result?.error || "Could not extract token.", "err");
      btn.disabled = false;
      return;
    }

    setStatus("Token found. Opening pair page…", "ok");
    // Open in a new tab so the user keeps their portal tab open.
    await chrome.tabs.create({
      url: `${APP_ORIGIN}/pair-callback#rt=${encodeURIComponent(result.token)}`,
    });
    // Close the popup once nav fires.
    window.close();
  } catch (err) {
    setStatus("Failed: " + (err?.message || String(err)), "err");
    btn.disabled = false;
  }
});
