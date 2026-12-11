// The plush that sits in a page header band, beside the theme's scene.
// Purely decorative: screen readers skip it, and the mascot art stays the original.
// Loaded lazily so pages that render without the theme copy (tests, early paint) still work.
const LazyThemeScene = React.lazy(() => import("./theme-world.jsx").then((module) => ({ default: module.ThemeScene })));

export function PageScene() {
  return <span className="pl-page-scene" aria-hidden="true"><React.Suspense fallback={null}><LazyThemeScene decorative focus /></React.Suspense></span>;
}
