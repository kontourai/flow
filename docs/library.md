# Library

`@kontourai/flow` exports the same primitives the CLI uses, fully typed for TypeScript. Public usage is limited to the package root and the `flow` CLI — `dist/` subpaths are implementation output, not API.

```ts
import {
  startRun,
  attachEvidence,
  continuePausedGate,
  evaluateRun,
  flowRunHead,
  loadRun,
  validateRunStateConsistency,
  validateDefinitionWithDiagnostics,
  validateRunTransition
} from "@kontourai/flow";
```

## Run lifecycle

```ts
import { startRun, attachEvidence, evaluateRun, loadRun, acceptException, listRuns } from "@kontourai/flow";

const { runId, state } = await startRun(".flow/definitions/agent-dev-flow.json", {
  cwd: process.cwd(),
  runId: "dev-1847",
  params: { subject: "feature-search-filters" }
});

await attachEvidence("dev-1847", {
  gate: "plan-gate",
  file: "./acceptance-bundle.json",
  kind: "trust.bundle",
  expectedRunHead: flowRunHead(state)
});

const result = await evaluateRun("dev-1847");
console.log(result.state.current_step, result.state.next_action);

const run = await loadRun("dev-1847"); // { dir, definition, state, manifest, config }
```

These functions read and write the same `.kontourai/flow/runs/<run-id>/` files as the CLI, so library and CLI usage interleave freely — an agent harness can attach evidence programmatically while a human inspects with `flow status`. They do not fall back to `.flow/runs/`; migrate generated state from older versions before loading it.

### Run recovery fence

Recovery coordinators can close one fixed canonical run path without adding
provider behavior to Flow:

```ts
import {
  FLOW_RUN_RECOVERY_FINALIZE_BEFORE_OPEN,
  FLOW_RUN_RECOVERY_FENCE_PROTOCOL,
  finalizeRunRecoveryFence,
  inspectRunRecoveryFence,
  withRunRecoveryLock,
  writeRunRecoveryFence
} from "@kontourai/flow";

console.log(FLOW_RUN_RECOVERY_FINALIZE_BEFORE_OPEN);

const activeFence = await writeRunRecoveryFence("dev-1847", {
  protocol: FLOW_RUN_RECOVERY_FENCE_PROTOCOL,
  run_id: "dev-1847",
  recovery_id: "recovery-01",
  status: "active",
  updated_at: new Date().toISOString()
}, process.cwd());
console.log(activeFence.fence.generation); // Flow-generated UUID

await withRunRecoveryLock(
  "dev-1847",
  "recovery-01",
  process.cwd(),
  async () => {
    // Verify and publish the coordinator-owned recovery transaction here.
  }
);

// After recovery work releases its ticket, reopen through a new native ticket:
await finalizeRunRecoveryFence("dev-1847", {
  recovery_id: "recovery-01",
  expected_generation: activeFence.fence.generation,
  updated_at: new Date().toISOString()
}, process.cwd(), {
  beforeOpen: async () => {
    // Revalidate coordinator-owned protected inputs under Flow's native ticket.
  }
});

console.log(await inspectRunRecoveryFence("dev-1847", process.cwd()));
```

The caller never supplies `generation`; Flow adds a canonical UUID v4 on every durable
temp-file `fsync` → rename → parent-directory `fsync` publication. Inspection
returns the exact-byte fingerprint and fixed run-directory device/inode with
the persisted fence. Newly finalized open records include the exact active
`previous_generation` they succeeded. `writeRunRecoveryFence()` is active-only. A
mutation invoked while recovery is already active fails closed. A mutation
that had already queued on Flow's native ticket before the fence became active
releases and requeues its ticket until that exact recovery publishes `open`,
then proceeds without losing the caller's operation. A waiter still behind an
older writer at the ordinary contention deadline first binds any active
recovery; ordinary contention is not otherwise extended.
`finalizeRunRecoveryFence()` is the sole supported `active` → `open`
transition: it acquires Flow's native mutation ticket, verifies the exact
expected active generation again, runs the optional coordinator-owned
`beforeOpen` assertion under that same ticket, durably publishes `open` with
that predecessor link, and only then releases the ticket. If the assertion
throws, the active fence remains unchanged. Active publication uses the same
ticket, and a same-ticket replacement during the assertion makes the stale
finalizer reject. Callers validating external inputs must keep their own
mutation guard held across the complete finalizer call when those inputs have
writers outside Flow's native ticket.

Absence and a stable `open` record allow supported access. `active`, malformed,
or unknown records fail closed. Exact bytes, generation, and directory identity
must remain stable across a supported read. Flow's CLI, high-level run APIs,
Console file load/optional repair/projection and artifact paths participate.
`FileConsoleSink` recomputes the current projection under its mutation ticket.
Direct filesystem access, generic JSON helpers, pure in-memory
validation/projection, and rendering to an arbitrary directory do not.
`docs/decisions/run-recovery-fence.md` defines the boundary.

`expectedRunHead` is an optional optimistic-concurrency guard for evidence
attachment. Flow validates its shape before acquiring the run mutation ticket,
then reloads canonical state and compares the head while holding the same
per-run mutation lock that commits evidence. A stale or malformed head rejects
before evidence bytes or manifests are written. This lets a consumer bind a
definition-sensitive capability to the exact state it authorized without
reimplementing Flow's lock or amendment semantics. The CLI exposes the same
contract as `flow attach-evidence --expected-run-head <sha256>`.

### Atomic paused-gate continuation

`continuePausedGate()` holds Flow's existing per-run mutation ticket while it
checks a required `expectedRunHead`, accepts evidence for the persisted current
gate, and evaluates it. It commits only a passing outcome. `resumeOnPass` is
an explicit caller choice; a requested resume also carries the normal
provider-neutral lifecycle reason and authority record. Flow records that
ordinary resume before evaluating the gate, then preserves the `active` or
`completed` status derived by the gate evaluation. `resumeOnPass: false` is a
dry evaluation mode: even a passing outcome writes nothing.

```ts
const paused = await loadRun("dev-1847");
const result = await continuePausedGate("dev-1847", {
  cwd: process.cwd(),
  gate: "verify-gate",
  expectedRunHead: flowRunHead(paused.state),
  evidence: { file: "./review.json", kind: "trust.bundle" },
  resumeOnPass: true,
  resume: {
    reason: "The authenticated operator requested continuation after review.",
    authority: {
      kind: "operator_request", actor: "operator:alex",
      request_ref: "review-request:418", requested_at: "2026-07-22T12:00:00.000Z"
    }
  }
});
```

On a non-pass — or when `resumeOnPass` is false — `result.committed` is `false`
and Flow returns the computed outcome without writing evidence, manifests,
state, or reports. Durable
rejected or held review records remain with their evidence producer. Existing
`attachEvidence`, `evaluateRun`, and `resumeRun` behavior is unchanged.

### Pure canonical state validation

`validateRunStateConsistency(startDefinition, state, { runId })` is the pure,
non-mutating validation path used by `loadRun`. It validates the shipped run
schema and lifecycle, replays the complete definition-amendment ledger, checks
the effective definition and optional run id, and proves semantic retry and
route-back history. It returns normalized `{ startDefinition, definition,
state }` and performs no file reads, report repair, locking, or writes.

Consumers that securely read canonical bytes themselves can use this public
root export instead of importing private `dist/` modules or copying only part
of Flow's validation semantics.

### Multi-cursor resource claims

Definitions that a host may execute with more than one active cursor opt in
explicitly. Every step then declares the bounded mutable-resource set it may
change; an empty array is the explicit read-only declaration.

```json
{
  "execution": { "mode": "multi-cursor", "claim_contract_version": "1" },
  "steps": [
    { "id": "render", "next": null, "mutable_resources": ["dist"] },
    { "id": "review", "next": null, "mutable_resources": [] }
  ]
}
```

`projectReadyStepFrontier()` derives the Flow-owned ready frontier and binds it
to the run id, normalized definition id/version/digest, and exact run head.
`buildActiveStepClaim()` builds a versioned claim for one ready step from a
caller-supplied claim id, liveness id, and structured actor. Before recording a
claim, a host can call `validateActiveStepClaim()` with other active claims:
the result exposes deterministic same-resource conflicts, stale run heads,
stale definition identities, and no-longer-ready steps. Flow first binds the
supplied run state's definition id/version and optional legacy-compatible digest
to the supplied definition. It revalidates every supplied active claim against
that same identity, run head, and the step's authored resource set before using
the claim for conflict comparison.

```ts
import {
  buildActiveStepClaim,
  projectReadyStepFrontier,
  validateActiveStepClaim
} from "@kontourai/flow";

const frontier = projectReadyStepFrontier(definition, state);
const claim = buildActiveStepClaim(definition, state, {
  claim_id: "claim-render-1",
  liveness_id: "lease-worker-7",
  step_id: "render",
  actor: { key: "worker-7", kind: "host" }
});
const admission = validateActiveStepClaim(definition, state, claim, activeClaims);
```

These preflight functions are pure: they do not persist a claim, acquire a
host lock, dispatch work, infer actor authority, or treat observed writes as
scheduling authority. They remain useful to hosts that want to inspect a
candidate before requesting Flow admission.

For a durable run, use Flow's atomic lease APIs. They persist a versioned
step-local claim base (not `hash(state.json)`), so the claim ledger and
renewal timestamps cannot self-invalidate a lease. The base includes only the
claimed step's prerequisite settlements and route/retry history; a disjoint
sibling may settle without invalidating the other claim.

```ts
import {
  claimReadyStep,
  evaluateClaimedStep,
  recoverExpiredStepClaims,
  releaseStepClaim,
  renewStepClaim
} from "@kontourai/flow";

const claim = await claimReadyStep("dev-1847", {
  cwd: process.cwd(),
  claim_id: "claim-render-1",
  liveness_id: "lease-worker-7",
  step_id: "render",
  actor: { key: "worker-7", kind: "host" },
  lease_seconds: 300
});

await renewStepClaim("dev-1847", {
  cwd: process.cwd(), claim_id: claim.claim.claim_id,
  liveness_id: claim.claim.liveness_id, actor: { key: "worker-7", kind: "host" }
});

// Evidence is attached through the normal Flow API. This evaluates only the
// active claimed step and atomically settles pass, block, or route-back.
await evaluateClaimedStep("dev-1847", {
  cwd: process.cwd(), claim_id: claim.claim.claim_id,
  liveness_id: claim.claim.liveness_id, actor: { key: "worker-7", kind: "host" }
});
await recoverExpiredStepClaims("dev-1847", { cwd: process.cwd() });
await releaseStepClaim("dev-1847", {
  cwd: process.cwd(), claim_id: claim.claim.claim_id,
  liveness_id: claim.claim.liveness_id, actor: { key: "worker-7", kind: "host" },
  reason: "host did not start execution"
});
```

These APIs serialize their state changes with Flow's per-run ticket but still
do not dispatch work. Hosts own placement, authentication, and execution.
Existing definitions that omit `execution` remain legacy single-cursor
definitions and are readable and serial; they are rejected by multi-cursor
claim APIs until migrated explicitly.

### Pure trust attachment reducer

`reduceTrustAttachment()` is the separately versioned `2.0.0` reducer for an
OS-owned lifecycle coordinator. It accepts canonical in-memory run state,
manifest, bundle, attachment metadata (including ID, source digest, and
timestamp), an explicit `now`, and version-pinned Hachure/Surface dependency
adapters. It returns the next manifest/state, derived report, evaluation result,
and a complete descriptive write set. It never reads files, uses ambient time,
or performs network/process operations.

The default `evaluate` mode preserves the atomic attach-and-evaluate behavior.
Use `evaluation_mode: "attach-only"` for provenance refreshes, critique
supersession, and other authority-only synchronization. That mode validates and
attaches the bundle, derives reports, and deliberately leaves run state and
route-back accounting unchanged; its write set therefore omits `state.json`.

The reducer exposes one trusted adapter for the locked `hachure@0.18.0` schema
validator and `@kontourai/surface@6.3.0` validator, report builder, and
authority checker: `FLOW_TRUST_ATTACHMENT_REDUCER_DEPENDENCIES`. The reducer
requires those exact helper references, snapshots them once, and rejects
substituted or access-varying adapters before they can make identity and
execution disagree. Pin the published package
integrity plus `trustAttachmentReducerIdentity()` when a privileged coordinator
needs a stable reducer contract. The identity publishes and binds SHA-256
integrities for every supported helper together with the reducer API and
dependency versions, while package integrity binds the artifact bytes.

`attachEvidence()` accepts the typed `FlowEvidenceAttachmentOptions` contract.
It deliberately has no authority-string option: authority policy reads only the
validated rich `bundle.authorityTrace` records, at the explicit evaluation
instant supplied by the runtime or pure reducer. Historical manifest
`authority_trace(s)` fields remain display-only and have zero trust weight.

### Authorized definition amendment

`amendRunDefinition` changes the effective definition for an active run without
replacing that run. Read the exact state and effective identity first, have the
consumer authenticate its authority, then submit a complete successor and
request. `definition.json` and evidence remain immutable start artifacts.

```ts
import { amendRunDefinition, definitionDigest, effectiveDefinitionIdentity, flowRunHead, loadRun } from "@kontourai/flow";

const run = await loadRun("dev-1847");
const successor = { ...run.definition, version: "corrected-opaque-version" };
await amendRunDefinition("dev-1847", {
  definition: successor,
  request: {
    reason: "Authorized route correction.",
    expected_run_head: flowRunHead(run.state),
    expected_definition: effectiveDefinitionIdentity(run.startDefinition, run.state),
    successor_digest: definitionDigest(successor),
    authority: { kind: "operator_request", actor: "operator:42", request_ref: "request:42", requested_at: "2026-07-20T05:00:00.000Z" }
  }
});
```

The request is exact-head and non-idempotent: stale heads or a reused
`request_ref` reject without mutation. Flow validates the neutral authority
record but does not authenticate the actor. Each audit event retains the exact
pre-amendment state without nesting the ledger; Flow reconstructs the ledger
prefix and replays compatibility against the history that existed when that
successor was admitted, not against history created by the successor later.
The repository decision record
`docs/decisions/definition-amendment.md` carries the durable rationale.

Use `listRunsWithDiagnostics(cwd)` when corrupt or incomplete canonical entries must be surfaced alongside valid run summaries. `listRuns(cwd)` preserves the original summaries-only return shape.

### Pause, resume, and cancellation

```ts
import { pauseRun, resumeRun, cancelRun, FlowLifecycleError } from "@kontourai/flow";

const authority = {
  kind: "user_request" as const,
  actor: "user:brian",
  request_ref: "conversation:01J2/request:42",
  requested_at: "2026-07-10T12:00:00.000Z"
};

await pauseRun("dev-1847", {
  cwd: process.cwd(),
  reason: "The user asked to pause.",
  authority
});

await resumeRun("dev-1847", {
  cwd: process.cwd(),
  reason: "The user asked to continue.",
  authority: { ...authority, request_ref: "conversation:01J2/request:43" }
});

const canceled = await cancelRun("dev-1847", {
  cwd: process.cwd(),
  reason: "The user asked to stop.",
  authority: { ...authority, request_ref: "conversation:01J2/request:44" }
});
console.log(canceled.idempotent); // false on the first application
```

Lifecycle operations preserve `current_step`, Step `transitions`, gate
outcomes, evidence, and exceptions. Pause records whether the run was `active`,
`blocked`, or `needs_decision`; resume accepts only `paused` and restores that
exact status. Cancellation accepts declared nonterminal states including
`paused` and produces the terminal `canceled` status. Evaluation and Step
advancement reject both `paused` and `canceled` before freshness derivation or
persistence, and readiness returns an empty frontier.

All operations require the same structured external authority record as the
CLI. Flow accepts only `user_request` and `operator_request`; a calling product
must authenticate the actor and preserve the immutable request reference. Flow
does not infer an invoking agent's authority. Invalid requests throw
`FlowLifecycleError`, whose `code` and `diagnostics` use stable
`flow.lifecycle.*` identifiers. Exact cancellation replay returns the existing
event with `idempotent: true` and does not write. A conflicting replay throws
`flow.lifecycle.replay.conflict`, also without writing.

Lifecycle audit text is bounded printable Unicode: `actor` is limited to 256
characters, `request_ref` to 2048, and `reason` to 4096. C0, DEL, and C1 control
characters (including CR/LF and terminal ESC/OSC sequences) are rejected.
Markdown and shell punctuation remain inert data and are escaped when rendered.

The `state.lifecycle` ledger is distinct from Step `transitions`. A run created
by an older compatible release may omit `lifecycle`; `loadRun` normalizes that
absence to `[]` in memory without creating a second compatibility API or
rewriting the file. A present malformed ledger fails schema validation instead
of being repaired. Canonical validation also rejects broken event sequences,
incorrect prior-status restoration, status/latest-event disagreement, and
terminal cancellation reversal. Generic persistence is internal; public
consumers mutate canonical runs only through guarded domain operations.
Ordinary Flow evaluation may move among resumable statuses between lifecycle
events. Resume still pairs with and restores the most recent unmatched pause;
paused intervals accept only their matching resume or cancellation, and no
event may follow cancellation.

Lifecycle persistence is fail-closed before its first write: Flow validates the
request and eligibility and computes canonical state plus both report
projections first. The local file store then writes `state.json`, `report.json`,
and `report.md` sequentially. It is a single-writer filesystem contract, not a
multi-file transaction; an exceptional I/O failure between writes can leave a
stale derived report. Reload canonical `state.json` and regenerate reports
before retrying. Flow serializes public same-run mutations with the shared
owner-recorded mutation lock; consumers still must not write run files directly.
Lifecycle output targets use no-follow descriptor writes and regular-file
verification. This closes target-symlink swaps without expanding the trusted
single-writer boundary into a hostile multi-writer filesystem guarantee.

### Authorized retry epochs

`authorizeRetry()` recovers only the current exhausted `on_exceeded: "block"`
route-back on the same run. It appends a `retry_authorized` run transition,
moves the cursor only to that exhausted transition's `selected_route`, and
starts the next persisted retry epoch. It is separate from lifecycle resume and
does not pass a gate, accept an exception, remove failed history, or choose a
caller-selected recovery route.

```ts
import { authorizeRetry, flowRunHead, flowTransitionRef, loadRun } from "@kontourai/flow";

const run = await loadRun("dev-1847");
const block = run.state.transitions.at(-1);
const result = await authorizeRetry("dev-1847", {
  request: {
    reason: "Approved one additional bounded retry epoch.",
    target_step: block.selected_route,
    blocked_transition_ref: flowTransitionRef(block),
    expected_run_head: flowRunHead(run.state),
    authority: {
      kind: "operator_request",
      actor: "operator:alex",
      request_ref: "change-request:418",
      requested_at: "2026-07-19T15:30:00.000Z"
    }
  }
});
console.log(result.transition.retry_epoch); // 2
```

The matching request may be replayed exactly and returns the stored transition
without writing. A stale run head, forged block ref, wrong target, non-blocked
or terminal run, malformed authority, or changed request content under the
same `request_ref` fails before mutation. Flow records provider-neutral
authority but callers authenticate it. The stored `prior_run_head` is the
event-time optimistic-concurrency and audit binding copied from the request's
`expected_run_head`. Because local run state is unsigned, that value is not an
independently reconstructible post-persistence tamper-evidence guarantee;
authenticity requires a signature or an externally trusted append-only store.
Local unsigned state is a trusted persistence boundary: Flow rejects malformed
or partial reserved transition records and binds requests to event-time state,
but does not claim resistance to an attacker who rewrites an entire valid
ledger and recomputes every unsigned hash. Signed or externally anchored
history belongs to the trust layer tracked in
[#93](https://github.com/kontourai/flow/issues/93).
Routes without `retry_epoch` remain compatible epoch 1 records; later matching
failures count only within the new epoch.

All same-run state writers share an owner-recorded mutation lock. Each
contender owns a unique deterministically ordered ticket, release quarantines and removes only that
ticket, and stale recovery removes only a demonstrably dead ticket. Reclaimers
therefore never rename a shared canonical owner or detach a live successor.

On Windows, another process can briefly hold a released ticket open. If
Windows refuses to rename it, Flow retries the rename after 10, 20, 40 and
80 milliseconds. If the ticket is still busy while Flow is acquiring the
lock, the call rejects with code `EPERM` and the message “Windows is still
using the run's mutation ticket. Try again shortly.” The requested operation
has not started, so you can retry the call.

New ticket roots permanently contain both a reserved foreign-host compatibility
`owner.json` sentinel and the `ticket-lock-v1` marker; neither is rewritten or
removed by ticket cleanup. An unmarked legacy root — including a dead, released,
malformed, live, or ownerless legacy owner — fails with
`flow.run_mutation.lock.migration_required` and Flow makes no change. A marked
root with a missing, malformed, or linked sentinel/marker likewise fails closed.
Perform any legacy-root cleanup only during an operator-confirmed quiescent
window after checking that no process can still use the run; never blindly
delete `.mutation.lock`. Live tickets serialize retry,
lifecycle, evidence, evaluation, and exception mutations. Retry authorization
reloads and rechecks the bound head inside that lock, derives its timestamp
internally, stages reports, and atomically replaces `state.json` as the final
commit point. Every report carries the represented `state_head`; a projection
observed across a crash boundary is current only when that value matches the
canonical state hash. `transitions` and
`gate_outcome_history` are audit ledgers; `gate_outcomes` is the compatible
current projection. Authorization removes the exhausted prior-epoch decision
from that current projection while retaining it in both audit ledgers. Reports
show the new epoch's evolving `consumed_attempts`, `next_attempt`, and
`remaining_attempts`, and distinguish current from historical epoch budgets.

Flow owns canonical lifecycle validation and persistence only. Authentication,
provider updates, assignment release, artifact archival, and branch/worktree
cleanup belong to the calling consumer.

## Validation

```ts
import { validateDefinition, validateDefinitionWithDiagnostics, validateRunTransition } from "@kontourai/flow";

// pass/throw API
validateDefinition(definition);

// diagnostics API
const result = validateDefinitionWithDiagnostics(definition);
if (!result.valid) console.error(result.diagnostics);

// provider-neutral transition legality
const transition = validateRunTransition({
  definition,
  current_state: state,
  proposed_transition: { from_step: "verify", to_step: "publish", gate_id: "verify-gate" },
  manifest
});
if (!transition.valid) console.error(transition.diagnostics);
```

## Console projection

`projectFlowRunFromFiles` is the Flow boundary for console consumers: read-only, local-file-first, and deterministic. It reads authoritative `definition.json`, `state.json`, and `evidence/manifest.json`, then re-derives the report view instead of trusting disposable `report.json`. It preserves explicit external refs (Surface, Veritas, artifacts, pull requests, CI, release reports) when they already exist in authoritative run files — it never synthesizes refs from git, network calls, or Markdown parsing.

```ts
import { projectFlowRunFromFiles, startFlowConsoleServer } from "@kontourai/flow";

const projection = await projectFlowRunFromFiles("dev-1847", { cwd: process.cwd() });
console.log(projection.current_step);
console.log(projection.gates);

// or serve the packaged local console programmatically
const server = await startFlowConsoleServer({ runId: "dev-1847", cwd: process.cwd(), port: 0 });
console.log(server.url);
await server.close();
```

The packaged local console uses this same projection. Hosted behavior and companion console startup are outside the v0.1 package boundary.

The optional `preview_gate_ids` list identifies gates with no recorded outcome.
The projector still computes their hypothetical statuses for compatibility.
The local console and `<flow-run-panel>` show these gates as unknown, even if
their current evidence would pass or send work back. Older file projections
carry this distinction in `report.json.gate_summaries`. Completed runs show
no open gates and no instruction to resume the final step.

When a gate's current outcome was committed, its console gate projection may include
`evaluation_ref` (`runId`, `gateId`, `evaluationId`). This is the exact persisted
receipt reference for consumers such as Station; Flow never invents one from the
projection's computed display fallback. Use it with the authorized gate-evaluation
reader rather than reading raw run state.

## Release readiness and reports

```ts
import {
  evaluateReleaseReadiness,
  changeManagementFixtureAdapter,
  deploymentWindowFixtureAdapter,
  freezeStateFixtureAdapter,
  projectVersionReleaseReport,
  renderVersionReleaseReportMarkdown
} from "@kontourai/flow";
```

See [Release Readiness](release-readiness.md) for a worked example against the bundled scenario fixtures.

## Config merge

```ts
import {
  previewFlowConfigMerge,
  applyFlowConfigMerge,
  type FlowConfigMergePublisher,
  renderConfigMergeMarkdown
} from "@kontourai/flow";

const report = previewFlowConfigMerge(localConfig, proposedConfig);
console.log(renderConfigMergeMarkdown(report));

// Flow core does not perform pathname-based publication. A host must provide
// an atomic, capability-anchored publisher and return a receipt for these
// exact bytes. The receipt is a host acknowledgement, not Flow I/O evidence.
const publisher: FlowConfigMergePublisher = async (request) => {
  await hostAtomicReplace(request); // validates request.expected_config_sha256
  return {
    api_version: "flow.kontourai.io/v1alpha1",
    status: "applied",
    publisher: "example-host",
    publication_id: "host-publication-id",
    config_path: request.config_path,
    contents_sha256: request.contents_sha256
  };
};

await applyFlowConfigMerge("./kit-flow-config.json", { publisher });
```

See [Project Config](project-config.md) for merge semantics and conflict handling.

## Types

The package root exports the public contract types — among them `FlowDefinition`, `FlowRunState`, `FlowRunStatus`, `FlowLifecycleAction`, `FlowLifecycleAuthority`, `FlowLifecycleEvent`, `FlowLifecycleRequest`, `FlowLifecycleDiagnostic`, `FlowGate`, `FlowExpectation`, `FlowEvidenceEntry`, `FlowEvidenceManifest`, `GateOutcome`, `FlowDiagnostic`, `TransitionValidationResult`, `ReleaseReadinessPolicy`, `ReleaseReadinessResult`, `VersionReleaseReport`, `ConfigMergeReport`, `FlowConfigMergeApplyOptions`, `FlowConfigMergePublisher`, `FlowConfigMergePublisherRequest`, `FlowConfigMergePublisherReceipt`, and the `FlowConsole*Projection` family. It also exports `flowRoot()`, `flowConfigPath()`, `flowRuntimeRoot()`, and canonical `runDir()` path helpers. The corresponding JSON Schemas live in [`schemas/`](../schemas/), and `npm test` fails if the runtime drifts from them. See [Runtime Roots](runtime-roots.md) for the semver-major `runDir()` contract and compatibility guidance.

### Checked host-admitted evaluation and retry

`evaluateRunChecked(runId, {cwd, gate, now, expectedRunHead, admission})`
requires a SHA-256 run head and a host-owned mutation lease. Flow acquires the
lease before its native run mutation ticket, checks the head after loading the
locked run, and checks the lease again after staging artifacts and before the
first publication. The lease remains held through all artifact renames and
native ticket release. A stale head or failed admission prevents publication.
The ordinary `evaluateRun` API remains available without host admission.

`authorizeRetryChecked(runId, {cwd, request, admission})` applies the same lease
lifetime to retry authorization. `request` is the existing retry request,
including `expected_run_head`; exact replay retains its existing read-only
behavior. Neither checked operation grants execution authority.

The host supplies `admission.acquire()`, returning a lease with synchronous
`assertCurrent()` and an awaited `release()`. The host must authenticate the
caller and keep relevant authority and source changes excluded for the entire
lease lifetime, including across processes when those processes can revoke the
authority. Flow cannot implement that host policy. A callback that merely
checks authority once does not satisfy the lease contract. `assertCurrent`
throws on loss of authority and returns no value; asynchronous checks belong in
`acquire`, before returning the lease. Flow releases an acquired lease on both
success and failure. The operation snapshots its input before acquiring the
lease, so a caller cannot change the admitted head, gate, workspace or retry
request while acquisition waits. A release error can reject the call after a
transition was committed, and can replace an earlier error. A rejection alone
therefore does not prove no effect; inspect the run before choosing recovery.

Lock order is host lease, then native Flow ticket. Lease methods must not acquire
the native Flow ticket, and callers must not enter these APIs while holding it.
The native ticket timeout is unchanged. Publication I/O failures retain the
existing artifact recovery semantics; holding a lease does not turn a failed
filesystem operation into a successful transition or guarantee a rollback.


### Exact checked-operation receipts

Both checked methods accept optional `operation: {id, intentDigest}`. `id` is a
1–128 character token (`[A-Za-z0-9][A-Za-z0-9._:-]*`); `intentDigest` is a
lowercase 64-character SHA-256 digest of the host's immutable intent. The host
still authenticates that intent and holds its admission lease; the digest is
not authority. Flow snapshots the operation and semantic request before awaiting
host admission. Omitting `operation` retains the legacy behavior.

An operation-aware result adds `operationReceipt` and `idempotent`. The receipt
echoes the complete `request`, its `requestSemanticDigest`, `operation`, `kind`,
`runId`, `originDefinition`, `priorRunHead`, actual `transitionRefs`,
`evaluationRefs` and `outcomes`. Evaluation requests retain a supplied `now`, or
`null` when Flow chose the time; replay never chooses a new time. Retry requests
retain their complete authority/request tuple. The original result's full state
hash is `originalResultHead`. `flowRunHead` still hashes the entire persisted
state, including its operation ledger; no hash semantics are changed.

```ts
const operation = { id: "review-42", intentDigest: originalIntentSha256 };
const result = await evaluateRunChecked(runId, {
  cwd, gate: "review", expectedRunHead: originalHead, admission, operation
});
// After a lost return, including after another operation advanced the run:
const receipt = await readCheckedRunOperation(runId, { cwd, operation, admission });
```

`readCheckedRunOperation` is an exact observational lookup. It takes the host
lease then Flow's native ticket and returns the detached original receipt, or
`null` only when no canonical receipt has that id. A mismatched intent or changed
semantic request on mutation replay conflicts. Corrupt, unsupported or missing
anchored snapshots throw; they never become absence. Exact replay is checked
before current lifecycle, expected-head and gate eligibility, but still requires
current host authorization and an open recovery fence. Replay returns the
original state, definition and outcomes/transition, not the current run head;
its `freshness_transitions` is empty because no new freshness evaluation ran.
The replay object's ancillary `manifest`, `config` and diagnostics come from the
current load; they are not a coherent historical run bundle. Use the named
historical fields and `operationReceipt` for original effect proof. Supplying a
required `operation` selects typed overloads with a definite receipt; legacy
options expose an optional receipt. A historical receipt cannot authorize a new
retry against today's state.
Consumers must compare the echoed request and origin identity with their own
original durable intent. A legacy retry request-ref match is never backfilled
into a new operation identity.

The canonical `checked_operation_ledger` is append-only and versioned. Each
record commits the preceding receipt digest and an immutable post-effect state
snapshot digest. The snapshot excludes the top-level operation ledger, is
written and strictly fsynced before the receipt and effect publish together in
`state.json`, and cannot prove an effect on its own. Exact read validates the
snapshot against start/amendment history and preserved effects, then restores
the original validated receipt prefix to reconstruct `originalResultHead`.
The snapshot's full state stays private to storage; lookup returns only the
receipt. Ordinary writers preserve receipts and their referenced history.

`FLOW_CHECKED_OPERATION_LIMITS` exports the opt-in bounds: 128 receipts,
64 KiB per receipt, 4 MiB serialized receipt ledger, 8 MiB per snapshot,
64 MiB aggregate snapshot bytes and 256 snapshot files. Orphans from failed
publication count against storage limits. New operations reserve room for one
maximum-sized snapshot/receipt before evaluation; oversized produced data refuses
before canonical effect publication. No eviction or automatic orphan adoption
occurs. Exact replay/lookup remains available at capacity. Failures before the
canonical receipt may leave an orphan; failures after canonical publication may
have committed and must be resolved by exact lookup, not another effect.

This opt-in durability contract requires strict file and directory fsync and
nofollow support. Windows operation-aware mutation is explicitly unavailable;
unsupported directory durability elsewhere also refuses. Ordinary operationless
behavior is unchanged. Normal loads validate all anchored snapshot bytes/history;
exact receipt disclosure additionally reconfirms the target and canonical state
durability. Local storage remains trusted: these unsigned commitments detect
inconsistent history, not an attacker coherently rewriting all state and hashes.

### Surface 6 dependency migration

The default attachment reducer is now `2.0.0`, with Hachure `0.18.0` and
Surface `6.3.0`. Its identity and dependency-version fields change. Gate reads,
attachment reduction, and canonical reports explicitly use status function `4`.
Existing bundles can derive different statuses without any JSON shape change;
see [Surface 6 status derivation](gates-and-route-back.md#surface-6-status-derivation).
Reports and checkpoints record status function `4`; checkpoints without matching
input digests trigger a full fold. Hachure schema versions 5 through 9 are
accepted, with the constraints of their declared version.

Run-output bundles now declare a historical stage-reference policy requiring
an `attestation` produced by method `attestation`. A stage without a referenced
gate-evidence bundle cannot derive verified merely from a verified transition.
Exceptions remain visible without upgrading trust. Reference records retain the child report's status function,
falling back to the current function when that field is absent. The nested Surface panel also adopts Surface 6's
basis, gap labels, visibility and erasure projections; Flow does not use the
removed caller-asserted assessment-v1 API.

Run-output reference attestations now require current verified support, not the
presence of a bundle attachment or a cached report. Flow re-derives the child
bundle at the projection instant. For outcomes with match metadata, only the
claim IDs actually matched by a passing gate can back a reference; unmatched
optional evidence does not certify a run. Outcomes with no `matched_expectations`
field at all require all referenced claims to re-derive verified. A stored 5.4.0 pass whose
child now derives proposed therefore produces a proposed run-output stage, even
if its cached report still says verified. Unrelated proposed claims do not veto
a current matched verified claim.

Runs stored before Flow 5.1 can contain `matched_expectations` entries without
`claim_ids`. Those entries cannot qualify reference attestations: a previously
verified run-output stage or rollup becomes `proposed`. This is distinct from outcomes
with no match metadata at all, whose entire referenced bundle must re-derive
verified.

Claim diagnostics add `specific_reason` and `surface_gaps` while retaining the
existing coarse `reason` and route-reason values. Reports carry Surface's gap
types and messages; see [actionable claim diagnostics](gates-and-route-back.md#actionable-claim-diagnostics).
A qualifying reference cannot hide a different recorded match that no longer
qualifies: all recorded matches for a stage must retain qualifying references.

Generated diagnostic gap text fields are bounded to 1,024 UTF-16 units with an
explicit truncation marker and visible escapes for controls/newlines, including
when projecting legacy stored diagnostics into JSON, Markdown, or CLI text.
A reported failing check has `specific_reason: check_failed`; a missing result
has `specific_reason: check_result_missing`. Fix and rerun a failing check;
collect an actual result when it is absent.

At most 32 `surface_gaps` records are retained per gate outcome across all its
selectors and evidence bundles. `surface_gaps_truncated` flags and explicit text
markers disclose omitted gaps. The headline remains specific even when its gap
message is outside the display budget. See the [claim-diagnostic code table](evidence.md#how-claim-evidence-is-evaluated).
