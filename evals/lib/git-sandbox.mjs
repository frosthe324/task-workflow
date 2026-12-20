// Public barrel for the hermetic Git sandbox: `git-env.mjs` owns the isolated Git
// environment plus the filesystem/link/snapshot primitives, and `fixture-builders.mjs`
// owns the slice fixtures and the sandbox repository factory. Re-exported here so every
// existing `./lib/git-sandbox.mjs` consumer keeps a single import surface.

export {
  FIXED_DATE,
  GIT_ISOLATION_ARGS,
  captureSnapshot,
  extractLessonLinks,
  extractMemoryLinks,
  gitEnv,
  runGit,
  toPosix,
  walkFiles,
  writeTree,
} from './git-env.mjs';

export { SLICE_SLUGS, buildFixture, createSandbox, fixtureFor } from './fixture-builders.mjs';
