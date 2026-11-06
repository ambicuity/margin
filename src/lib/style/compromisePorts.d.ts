// Type stub for the German, French, Spanish and Italian compromise ports. Their
// packages ship raw .ts sources as "types", which don't pass this project's
// strict checks; pos.ts only needs a callable tagger. tsconfig "paths" points
// the type checker here; Vite bundles the real packages.
declare const tagger: (text: string) => { json(options: { offset: boolean }): unknown };
export default tagger;
