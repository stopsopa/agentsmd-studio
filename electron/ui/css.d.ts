/**
 * Styles are imported next to components (import "./Test.css") and bundled by esbuild (scripts/build.ts).
 * For the type check (xx type) such an import has no types: this declaration says it is fine.
 */
declare module "*.css";
