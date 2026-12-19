/**
 * Styles are imported next to components (import "./Test.css") and bundled by esbuild (scripts/build.ts).
 * For the type check (xx type) such an import has no types: this declaration says it is fine.
 */
declare module "*.css";

// import tractor from "./NotFound.svg": the file as a data url (loader "dataurl" of scripts/build.ts), for <img src>
declare module "*.svg" {
  const url: string;

  export default url;
}
