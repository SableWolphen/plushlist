// Both mobile and desktop now have an inline sign-in card. On native builds
// show only the short welcome and help links; don't intercept button labels
// or inject a second card while someone is entering an email or code.
(function () {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (!window.Capacitor?.isNativePlatform?.()) return;
  document.documentElement.classList.add("plushlife-native-landing");
  const style = document.createElement("style");
  style.textContent = `
    .plushlife-native-landing .plushlife-landing-root :is(
      .landing-detail-section,.landing-nav-links,.landing-benefit-strip,.plushlife-landing-footer
    ) {display:none!important}
  `;
  document.head.appendChild(style);
})();
