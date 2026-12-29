# Getting Started

## Can this checkout change move on to testing?

Use Node.js 22 or newer. The example uses fictional evidence and the real Flow evaluator. No account, repository or AI provider is required.

With a build that includes the disposable demo, run `flow demo`. From a built checkout, use the following command.

```sh
node dist/cli.js demo
```

Open the URL in your terminal. Select **Implement**, then **Plan**. Which step has evidence?

| Step | What happened | Your next move |
| --- | --- | --- |
| Plan | A sample reviewer confirmed the acceptance criteria. | Open the evidence to see who confirmed it. |
| Implement | Nobody confirmed the changed files fit the plan. | Ask for the diff and a scope review. |
| Verify | No evaluation has run. | Wait for the scope review before interpreting test results. |

Press Ctrl+C to remove the temporary run. To keep a run, follow the next example.

## Reproduce the decision from npm

In an empty folder, use the published 6.0.1 CLI. The first command writes the sample definition under `.flow/` and the run under `.kontourai/flow/runs/demo/`.

```sh
npx --yes --package @kontourai/flow@6.0.1 flow init --demo
npx --yes --package @kontourai/flow@6.0.1 flow status demo
```

The plan has passed. The implementation gate is `UNKNOWN` because Flow has yet to check it. Evaluate it once, then read the saved result in another process.

```sh
npx --yes --package @kontourai/flow@6.0.1 flow evaluate demo
npx --yes --package @kontourai/flow@6.0.1 flow resume demo
```

Look for these lines.

```text
status: blocked
next action: attach scoped files before continuing
open gates: implement-gate
```

Read `.flow/definitions/agent-dev-flow.json`. The implementation gate asks for a verified `implementation.scoped-diff` claim. A reviewer or tool must check the actual diff and supply that evidence. Flow checks the claim against the gate. The example deliberately stops here.

## What evidence would let a release finish?

Try a second run in a **new empty folder** with a POSIX shell. This time the sample includes all the evidence. No command deploys software or contacts a live service.

```sh
npm init -y
npm install -D @kontourai/flow@6.0.1
examples=node_modules/@kontourai/flow/examples
receipts="$examples/scenarios/deploy-live-verify"

npx --no flow start "$examples/deploy-live-verify-flow.json" --run-id delivery
npx --no flow attach-evidence delivery --gate build-gate --kind trust.bundle \
  --file "$receipts/static-build.bundle.json"
npx --no flow evaluate delivery
npx --no flow attach-evidence delivery --gate deploy-gate --kind trust.bundle \
  --file "$receipts/deployed-sha.bundle.json"
npx --no flow evaluate delivery
```

The build passed and the expected revision arrived. Did the running worker actually receive its configuration? Try a passing test first.

```sh
npx --no flow attach-evidence delivery --gate live-confirm-gate --kind trust.bundle \
  --file "$receipts/test-only.bundle.json"
npx --no flow evaluate delivery
npx --no flow resume delivery
```

The run stays **blocked**. An isolated test cannot establish what the running worker observed. Attach the sample observation in the same shell.

```sh
npx --no flow attach-evidence delivery --gate live-confirm-gate --kind trust.bundle \
  --file "$receipts/live-receipt.bundle.json"
npx --no flow evaluate delivery
npx --no flow status delivery
```

The run now shows **completed**. Compare the two files in `$receipts` and read `.kontourai/flow/runs/delivery/report.md`. The decisive difference is the `runtime_observation` required by the [live verification policy](live-verify-gates.md). Use current evidence from your own environment for real work.

## Bring your own decision

- [Define a gate and a route back](gates-and-route-back.md) for work that needs a correction.
- [Choose evidence](evidence.md) for the claim someone must be able to verify.
- [Run the CLI](cli.md) or [embed the library](library.md) in your existing workflow.
