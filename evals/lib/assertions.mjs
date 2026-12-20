// Public barrel for the deterministic hard_invariants engine and the skill-creator
// compatible grading.json emitter.
//
// Tier 1 (`hard_invariants`) is fully deterministic: Git state, filesystem state, Read Gate
// coverage, and output-format markers. One failed invariant forces `verdict: "FAIL"` no matter
// what the mean `pass_rate` says. Core kinds live in `assertions-core.mjs`, knowledge-store
// kinds in `assertions-knowledge.mjs`.

import { evaluateCoreInvariant, gradeRunWithEvaluator } from './assertions-core.mjs';
import { evaluateKnowledgeInvariant } from './assertions-knowledge.mjs';

export {
  CODE_PREFIXES,
  buildContext,
  buildRubricChecks,
  buildTiming,
  listInvariants,
  normalizeRel,
  writeGradingArtifacts,
} from './assertions-core.mjs';

// Knowledge kinds are consulted first because they are the narrower, more specialised set;
// an unknown kind falls through to the core dispatcher and finally to a failed verdict.
export function evaluateInvariant(check, ctx) {
  return (
    evaluateKnowledgeInvariant(check, ctx) ??
    evaluateCoreInvariant(check, ctx) ?? {
      passed: false,
      evidence: `unknown invariant kind: ${check.kind}`,
    }
  );
}

export function gradeRun(args) {
  return gradeRunWithEvaluator(args, evaluateInvariant);
}
