// Google Analytics for the Teacher Toolkit pages (brrteaching.com property).
// Runs only on the live 4thdmc.space addresses, so previews and local tests are not counted.
// Never pass answers, scores, results, names or emails to track().
const GA_ID = "G-PE75BRX3Y7";
const live = typeof window !== "undefined" && window.location.hostname.endsWith(".4thdmc.space");

if (live) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag("js", new Date());
  window.gtag("config", GA_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const tag = document.createElement("script");
  tag.async = true;
  tag.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(tag);
}

export function track(name, params = {}) {
  if (live) window.gtag("event", name, params);
}
