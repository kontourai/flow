import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { access, constants, mkdir, mkdtemp, readdir, readFile, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { FLOW_SCHEMA_VERSION, initialState } from "../../dist/index.js";
import {
  FLOW_RUN_DEFINITION_FILE,
  FLOW_RUN_EVIDENCE_MANIFEST_PATH,
  FLOW_RUN_LAYOUT,
  FLOW_RUN_REPORT_JSON_FILE,
  FLOW_RUN_REPORT_MARKDOWN_FILE,
  FLOW_RUN_STATE_FILE
} from "../../dist/index.js";
import { cliPath, execFile, repoRootPath, repoRootUrl } from "./helpers/cli.mjs";
import { resourceDefinitionFixture } from "./helpers/fixtures.mjs";
import { localConfigFixture, proposedConfigFixture, resourceConfigFixture } from "./helpers/config-fixtures.mjs";
import { routeBackDefinition, routeBackManifest } from "./helpers/route-back-fixtures.mjs";

test("emitted package CLI and library entrypoints smoke test", async () => {
  const cli = cliPath;
  const help = await execFile(process.execPath, [cli, "--help"]);
  assert.match(help.stdout, /flow validate-definition <path> \[--json\]/);
  assert.match(help.stdout, /flow version-release-report <fixture-json> \[--format json\|markdown\]/);
  assert.match(help.stdout, /flow pause <run-id> --request <request-json>/);
  assert.match(help.stdout, /flow resume-run <run-id> --request <request-json>/);
  assert.match(help.stdout, /flow cancel <run-id> --request <request-json>/);
  assert.match(help.stdout, /flow amend-definition <run-id> --definition <successor-json> --request <request-json>/);
  assert.match(help.stdout, /flow capture <run-id> --gate <gate> --kind command .* -- <cmd\.\.\.>/);

  const valid = await execFile(process.execPath, [cli, "validate-definition", "examples/agent-dev-flow.json", "--json"], {
    cwd: repoRootUrl
  });
  assert.equal(JSON.parse(valid.stdout).valid, true);

  const runtime = await import("../../dist/index.js");
  assert.equal(typeof runtime.validateDefinition, "function");
  assert.equal(typeof runtime.validateRunTransition, "function");
  assert.equal(typeof runtime.projectVersionReleaseReport, "function");
  assert.equal(typeof runtime.renderVersionReleaseReportMarkdown, "function");
  assert.equal(typeof runtime.pauseRun, "function");
  assert.equal(typeof runtime.resumeRun, "function");
  assert.equal(typeof runtime.cancelRun, "function");
  assert.equal(typeof runtime.amendRunDefinition, "function");
  assert.equal(typeof runtime.definitionDigest, "function");
});

test("CLI capture attaches command receipts with exit-derived status and renders reports", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-capture-"));
  const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
  const runId = "capture-cli";
  const evidenceDir = path.join(cwd, ".kontourai", "flow", "runs", runId, "evidence");
  await execFile(process.execPath, [cliPath, "start", definition, "--run-id", runId, "--cwd", cwd]);

  const passed = await execFile(process.execPath, [
    cliPath,
    "capture",
    runId,
    "--gate",
    "plan-gate",
    "--kind",
    "command",
    "--cwd",
    cwd,
    "--",
    process.execPath,
    "-e",
    "process.stdout.write('tests: 4 passed\\n'); process.stderr.write('duration: 12ms\\n')"
  ]);
  assert.match(passed.stdout, /attached evidence: ev\./);
  assert.match(passed.stdout, /status: passed/);

  let failedOutput;
  await assert.rejects(
    execFile(process.execPath, [
      cliPath,
      "capture",
      runId,
      "--gate",
      "plan-gate",
      "--kind",
      "command",
      "--cwd",
      cwd,
      "--",
      process.execPath,
      "-e",
      "process.stdout.write('partial output\\n'); process.stderr.write('test failed\\n'); process.exit(7)"
    ]),
    (error) => {
      assert.equal(error.code, 7);
      failedOutput = error.stdout;
      return true;
    }
  );
  assert.match(failedOutput, /status: failed/);
  assert.match(failedOutput, /exit code: 7/);

  const manifest = JSON.parse(await readFile(path.join(evidenceDir, "manifest.json"), "utf8"));
  assert.equal(manifest.evidence.length, 2);
  assert.deepEqual(manifest.evidence.map((entry) => entry.status), ["passed", "failed"]);
  assert.ok(manifest.evidence.every((entry) => entry.kind === "command"));

  const receipt = JSON.parse(await readFile(path.join(cwd, ".kontourai", "flow", "runs", runId, manifest.evidence[1].stored_path), "utf8"));
  assert.equal(receipt.schema_version, "0.1");
  assert.deepEqual(receipt.command, [process.execPath, "-e", "process.stdout.write('partial output\\n'); process.stderr.write('test failed\\n'); process.exit(7)"]);
  assert.equal(receipt.exit_code, 7);
  assert.equal(receipt.stdout.content, "partial output\n");
  assert.equal(receipt.stderr.content, "test failed\n");
  assert.equal(receipt.stdout.truncated, false);
  assert.equal(receipt.stderr.truncated, false);
  assert.ok(receipt.duration_ms >= 0);
  assert.equal(
    receipt.output_sha256,
    createHash("sha256").update(receipt.stdout.content).update(receipt.stderr.content).digest("hex")
  );
  assert.equal(manifest.evidence[1].sha256, createHash("sha256").update(await readFile(path.join(cwd, ".kontourai", "flow", "runs", runId, manifest.evidence[1].stored_path))).digest("hex"));

  const report = await readFile(path.join(cwd, ".kontourai", "flow", "runs", runId, "report.md"), "utf8");
  assert.match(report, new RegExp(`${manifest.evidence[1].id}: command for plan-gate`));

  const marker = path.join(cwd, "evaluate-must-not-run-command");
  await execFile(process.execPath, [
    cliPath,
    "capture",
    runId,
    "--gate",
    "plan-gate",
    "--kind",
    "command",
    "--cwd",
    cwd,
    "--",
    process.execPath,
    "-e",
    "require('node:fs').writeFileSync('evaluate-must-not-run-command', 'ran')"
  ]);
  await unlink(marker);
  await execFile(process.execPath, [cliPath, "evaluate", runId, "--gate", "plan-gate", "--cwd", cwd]);
  await assert.rejects(access(marker), { code: "ENOENT" });
});

test("CLI capture bounds output and attaches timed-out commands as failed evidence", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-capture-limits-"));
  const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
  const runId = "capture-limits";
  const runDir = path.join(cwd, ".kontourai", "flow", "runs", runId);
  await execFile(process.execPath, [cliPath, "start", definition, "--run-id", runId, "--cwd", cwd]);

  await execFile(process.execPath, [
    cliPath,
    "capture",
    runId,
    "--gate",
    "plan-gate",
    "--kind",
    "command",
    "--cwd",
    cwd,
    "--",
    process.execPath,
    "-e",
    "process.stdout.write('o'.repeat(700000)); process.stderr.write('e'.repeat(700000))"
  ]);

  await assert.rejects(
    execFile(process.execPath, [
      cliPath,
      "capture",
      runId,
      "--gate",
      "plan-gate",
      "--kind",
      "command",
      "--timeout",
      "25",
      "--cwd",
      cwd,
      "--",
      process.execPath,
      "-e",
      "setInterval(() => {}, 1000)"
    ]),
    (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stdout, /status: failed/);
      return true;
    }
  );

  const manifest = JSON.parse(await readFile(path.join(runDir, "evidence", "manifest.json"), "utf8"));
  const bounded = JSON.parse(await readFile(path.join(runDir, manifest.evidence[0].stored_path), "utf8"));
  assert.equal(bounded.stdout.truncated, true);
  assert.equal(bounded.stderr.truncated, true);
  assert.ok(bounded.stdout.captured_byte_count + bounded.stderr.captured_byte_count <= 1024 * 1024);
  const timedOut = JSON.parse(await readFile(path.join(runDir, manifest.evidence[1].stored_path), "utf8"));
  assert.equal(manifest.evidence[1].status, "failed");
  assert.equal(timedOut.exit_code, null);
  assert.equal(timedOut.timed_out, true);
});

test("CLI capture validates the run and gate before executing a command", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-capture-prevalidate-"));
  const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
  const marker = path.join(cwd, "must-not-execute");
  const command = [process.execPath, "-e", "require('node:fs').writeFileSync('must-not-execute', 'ran')"];

  await assert.rejects(
    execFile(process.execPath, [
      cliPath, "capture", "missing-run", "--gate", "plan-gate", "--kind", "command", "--cwd", cwd, "--", ...command
    ]),
    (error) => {
      assert.match(error.stderr, /flow\.run_location\.not_found/);
      return true;
    }
  );
  await assert.rejects(access(marker), { code: "ENOENT" });

  await execFile(process.execPath, [cliPath, "start", definition, "--run-id", "capture-prevalidate", "--cwd", cwd]);
  await assert.rejects(
    execFile(process.execPath, [
      cliPath, "capture", "capture-prevalidate", "--gate", "missing-gate", "--kind", "command", "--cwd", cwd, "--", ...command
    ]),
    (error) => {
      assert.match(error.stderr, /unknown gate: missing-gate/);
      return true;
    }
  );
  await assert.rejects(access(marker), { code: "ENOENT" });
});

test("CLI capture rejects valueless scalar flags without attaching evidence", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-capture-flags-"));
  const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
  const runId = "capture-flags";
  const marker = path.join(cwd, "must-not-execute");
  await execFile(process.execPath, [cliPath, "start", definition, "--run-id", runId, "--cwd", cwd]);

  await assert.rejects(
    execFile(process.execPath, [
      cliPath,
      "capture",
      runId,
      "--gate",
      "plan-gate",
      "--kind",
      "command",
      "--cwd",
      cwd,
      "--timeout",
      "--",
      process.execPath,
      "-e",
      "require('node:fs').writeFileSync('must-not-execute', 'ran')"
    ]),
    (error) => {
      assert.match(error.stderr, /--timeout requires a value/);
      return true;
    }
  );
  await assert.rejects(access(marker), { code: "ENOENT" });

  for (const args of [
    ["--gate", "plan-gate", "--kind"],
    ["--gate", "plan-gate", "--kind", "command", "--cwd"]
  ]) {
    const flag = args.at(-1);
    await assert.rejects(
      execFile(process.execPath, [
        cliPath,
        "capture",
        runId,
        ...args,
        "--",
        process.execPath,
        "-e",
        "require('node:fs').writeFileSync('must-not-execute', 'ran')"
      ], { cwd }),
      (error) => {
        assert.match(error.stderr, new RegExp(`${flag} requires a value`));
        return true;
      }
    );
  }
  await assert.rejects(access(marker), { code: "ENOENT" });
  const manifest = JSON.parse(await readFile(path.join(cwd, ".kontourai", "flow", "runs", runId, "evidence", "manifest.json"), "utf8"));
  assert.deepEqual(manifest.evidence, []);
});

test("CLI capture preserves and reports the receipt when attachment fails after execution", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-capture-preserve-"));
  const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
  const runId = "capture-preserve";
  const requestPath = path.join(cwd, "pause.json");
  await execFile(process.execPath, [cliPath, "start", definition, "--run-id", runId, "--cwd", cwd]);
  await writeFile(requestPath, `${JSON.stringify({
    reason: "Exercise post-execution attachment failure",
    authority: {
      kind: "user_request",
      actor: "user:test",
      request_ref: "request:capture-preserve",
      requested_at: "2026-07-16T12:00:00.000Z"
    }
  })}\n`);
  await execFile(process.execPath, [cliPath, "pause", runId, "--request", requestPath, "--cwd", cwd]);

  let receiptPath;
  await assert.rejects(
    execFile(process.execPath, [
      cliPath, "capture", runId, "--gate", "plan-gate", "--kind", "command", "--cwd", cwd, "--", process.execPath, "-e", "process.stdout.write('completed work\\n')"
    ]),
    (error) => {
      assert.match(error.stderr, /flow\.lifecycle\./);
      receiptPath = error.stderr.match(/captured receipt preserved: (.+)/)?.[1]?.trim();
      assert.ok(receiptPath, "attachment failure prints the preserved receipt path");
      return true;
    }
  );
  const receipt = JSON.parse(await readFile(receiptPath, "utf8"));
  assert.equal(receipt.exit_code, 0);
  assert.equal(receipt.stdout.content, "completed work\n");
});

test("CLI capture escalates a SIGTERM-trapping command to SIGKILL within the timeout bound", { timeout: 10000 }, async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-capture-escalate-"));
  const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
  const runId = "capture-escalate";
  const runDir = path.join(cwd, ".kontourai", "flow", "runs", runId);
  await execFile(process.execPath, [cliPath, "start", definition, "--run-id", runId, "--cwd", cwd]);

  const started = Date.now();
  await assert.rejects(
    execFile(process.execPath, [
      cliPath,
      "capture",
      runId,
      "--gate",
      "plan-gate",
      "--kind",
      "command",
      "--timeout",
      "500",
      "--cwd",
      cwd,
      "--",
      process.execPath,
      "-e",
      "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)"
    ], { timeout: 8000 }),
    (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stdout, /status: failed/);
      return true;
    }
  );
  assert.ok(Date.now() - started < 7500, "capture returns within timeout, grace period, and margin");

  const manifest = JSON.parse(await readFile(path.join(runDir, "evidence", "manifest.json"), "utf8"));
  const receipt = JSON.parse(await readFile(path.join(runDir, manifest.evidence[0].stored_path), "utf8"));
  assert.equal(manifest.evidence[0].status, "failed");
  assert.equal(receipt.timed_out, true);
  assert.equal(receipt.exit_code, null);
  assert.equal(receipt.signal, "SIGKILL");
});

const pauseForProcess = () => new Promise(resolve => setTimeout(resolve, 25));

async function captureProcessRows(pid) {
  try {
    const { stdout } = await execFile("ps", [
      ...(pid === undefined ? ["-axww"] : ["-ww", "-p", String(pid)]),
      "-o", "pid=,pgid=,lstart=,args="
    ], { timeout: 1000, env: { ...process.env, LC_ALL: "C" } });
    return stdout.trim().split("\n").filter(Boolean).map(line => {
      const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d+)\s+(.+)$/);
      assert.ok(match, "process census must include PID, group, birth time, and argv");
      return { pid: Number(match[1]), group: Number(match[2]), birth: match[3], args: match[4] };
    });
  } catch (error) {
    if (pid !== undefined && error.code === 1 && !error.stdout?.trim()) return [];
    throw error;
  }
}

function captureProcessCustody(t, { cwd, parentScript, childScript, token }) {
  const parentArgs = [process.execPath, parentScript, token].join(" ");
  const childArgs = [process.execPath, childScript, token].join(" ");
  let parent, activeChild, activeArgs, activeSettlement, observer, stopObserver = false, cleanupPromise;
  const observationErrors = [];
  const parentReady = Promise.withResolvers();
  parentReady.promise.catch(() => undefined);
  const started = performance.now();
  const diagnostics = { fixture: path.basename(cwd), scans: 0, maxScanMs: 0, events: [] };
  const record = (event, detail = {}) => diagnostics.events.push({ event, elapsedMs: Math.round(performance.now() - started), ...detail });
  const observe = async () => {
    const scanStarted = performance.now();
    const rows = await captureProcessRows();
    diagnostics.scans++;
    diagnostics.maxScanMs = Math.max(diagnostics.maxScanMs, Math.round(performance.now() - scanStarted));
    for (const row of rows) {
      if (row.args !== parentArgs) continue;
      assert.equal(row.pid, row.group, "detached fixture parent must lead its process group");
      if (parent) assert.deepEqual(row, parent, "fixture parent identity must not change");
      else {
        parent = row;
        record("parent-observed", { pid: row.pid, group: row.group });
        parentReady.resolve(row);
      }
    }
    return rows;
  };
  const cli = (args, options = {}, watch = false) => {
    const command = execFile(process.execPath, args, { ...options, signal: t.signal });
    activeChild = command.child;
    activeArgs = [process.execPath, ...args].join(" ");
    record("cli-start", { command: args[1], pid: activeChild.pid });
    activeSettlement = command.then(
      () => { record("cli-terminal", { code: 0 }); },
      error => { record("cli-terminal", { code: error.code, signal: error.signal, killed: error.killed }); return error; }
    );
    if (watch) observer = (async () => {
      while (!stopObserver) {
        try { await observe(); } catch (error) {
          observationErrors.push(error);
          parentReady.reject(error);
          break;
        }
        await pauseForProcess();
      }
    })();
    return command;
  };
  const waitForParent = async () => {
    const aborted = Promise.withResolvers();
    const onAbort = () => aborted.reject(t.signal.reason);
    t.signal.addEventListener("abort", onAbort, { once: true });
    if (t.signal.aborted) onAbort();
    try {
      return await Promise.race([
        parentReady.promise,
        activeSettlement.then(error => { throw new Error("capture CLI terminated before fixture readiness", { cause: error }); }),
        aborted.promise
      ]);
    } finally {
      t.signal.removeEventListener("abort", onAbort);
    }
  };
  const stopCli = async () => {
    if (activeChild && activeChild.exitCode === null && activeChild.signalCode === null) {
      const [row] = await captureProcessRows(activeChild.pid);
      if (row) {
        assert.equal(row.args, activeArgs, "refuse to signal a CLI whose exact argv changed");
        activeChild.kill("SIGKILL");
      }
    }
    await activeSettlement;
  };
  const cleanup = () => {
    if (cleanupPromise) return cleanupPromise;
    cleanupPromise = (async () => {
      const errors = [];
      try { await observe(); } catch (error) { errors.push(error); }
      try { await stopCli(); } catch (error) { errors.push(error); }
      stopObserver = true;
      await observer;
      errors.push(...observationErrors);
      const deadline = Date.now() + 1000;
      let drained = false;
      do {
        let rows;
        try { rows = await observe(); } catch (error) { errors.push(error); break; }
        if (parent) {
          const members = rows.filter(row => row.group === parent.group);
          if (members.length === 0) { drained = true; break; }
          for (const row of members) {
            if (row.args !== parentArgs && row.args !== childArgs) continue;
            try {
              const [current] = await captureProcessRows(row.pid);
              if (!current) continue;
              assert.deepEqual(current, row, "refuse to signal a fixture whose birth/group/argv changed");
              if (row.pid === parent.pid) assert.deepEqual(current, parent);
              try { process.kill(row.pid, "SIGKILL"); }
              catch (error) { if (error.code !== "ESRCH") throw error; }
            } catch (error) { errors.push(error); }
          }
        }
        await pauseForProcess();
      } while (Date.now() < deadline);
      if (!drained) errors.push(new Error(parent
        ? "fixture cleanup unconfirmed: verified process group still has members"
        : "fixture cleanup unconfirmed: detached parent was never observed"));
      if (errors.length) throw new AggregateError(errors, `fixture cleanup failed: ${path.basename(cwd)}`);
    })().catch(error => { cleanupPromise = undefined; throw error; });
    return cleanupPromise;
  };
  const finish = async (bodyError) => {
    try { await cleanup(); }
    catch (cleanupError) {
      if (bodyError) throw new AggregateError([bodyError, cleanupError], "capture test failed and fixture cleanup was unconfirmed");
      throw cleanupError;
    }
  };
  t.after(async () => {
    try { await cleanup(); }
    catch (error) {
      record("after-cleanup-failed", { message: error.message, errors: error.errors?.map(item => item.message) });
      throw error;
    } finally { t.diagnostic(JSON.stringify(diagnostics)); }
  });
  return { cli, stopCli, waitForParent, cleanup, finish, observe, get parent() { return parent; } };
}

async function writeCaptureGroupFixture({ parentScript, childScript, ownerFile, token, lifetimeDeadline, barrier }) {
  const lifetime = [
    `const lifetimeDeadline = ${lifetimeDeadline};`,
    "if (Date.now() >= lifetimeDeadline) process.exit(97);",
    "setTimeout(() => process.exit(97), lifetimeDeadline - Date.now());",
    "process.on('SIGTERM', () => {});"
  ];
  await writeFile(childScript, [...lifetime, "setInterval(() => {}, 1000);", ""].join("\n"));
  await writeFile(parentScript, [
    ...lifetime,
    "const { spawn } = require('node:child_process');",
    "const { existsSync, writeFileSync } = require('node:fs');",
    "function startChild() {",
    "  if (Date.now() >= lifetimeDeadline) process.exit(97);",
    `  writeFileSync(${JSON.stringify(ownerFile)}, JSON.stringify({ parent: process.pid, token: ${JSON.stringify(token)} }));`,
    "  if (Date.now() >= lifetimeDeadline) process.exit(97);",
    `  const child = spawn(process.execPath, [${JSON.stringify(childScript)}, ${JSON.stringify(token)}], { stdio: 'ignore' });`,
    `  writeFileSync(${JSON.stringify(ownerFile)}, JSON.stringify({ parent: process.pid, grandchild: child.pid, token: ${JSON.stringify(token)} }));`,
    "}",
    ...(barrier ? [
      `const barrierTimer = setInterval(() => { if (existsSync(${JSON.stringify(barrier)})) { clearInterval(barrierTimer); startChild(); } }, 10);`
    ] : ["startChild();"]),
    "setInterval(() => {}, 1000);", ""
  ].join("\n"));
}

test("CLI capture timeout kills SIGTERM-trapping descendants in the command process group", { skip: process.platform === "win32", timeout: 10000 }, async (t) => {
  const lifetimeDeadline = Date.now() + 10000;
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-capture-group-"));
  const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
  const runId = "capture-group";
  const childScript = path.join(cwd, "grandchild.cjs");
  const parentScript = path.join(cwd, "parent.cjs");
  const ownerFile = path.join(cwd, "process-owner.json");
  const token = randomUUID();
  const started = performance.now();
  const phases = [];
  const phase = (name) => phases.push({ name, elapsedMs: Math.round(performance.now() - started) });
  const fixture = { cwd, parentScript, childScript, ownerFile, token, lifetimeDeadline };
  const { cli, finish } = captureProcessCustody(t, fixture);
  let bodyError;
  t.after(() => t.diagnostic(JSON.stringify({ fixture: path.basename(cwd), token, phases })));
  try {
    await writeCaptureGroupFixture(fixture);
    phase("start-cli");
    await cli([cliPath, "start", definition, "--run-id", runId, "--cwd", cwd]);
    phase("start-complete");
    phase("capture-cli");
    await assert.rejects(cli([
      cliPath, "capture", runId, "--gate", "plan-gate", "--kind", "command", "--timeout", "500", "--cwd", cwd, "--", process.execPath, parentScript, token
    ], { timeout: 8000 }, true), (error) => {
      phase("capture-exit");
      assert.equal(error.code, 1, "capture must exit with its failed-evidence result, not an exec timeout");
      assert.equal(error.signal, null);
      assert.equal(error.killed, false);
      assert.match(error.stdout, /status: failed/);
      return true;
    });
    const runDir = path.join(cwd, ".kontourai", "flow", "runs", runId);
    const manifest = JSON.parse(await readFile(path.join(runDir, "evidence", "manifest.json"), "utf8"));
    assert.equal(manifest.evidence.length, 1);
    assert.equal(manifest.evidence[0].status, "failed");
    const receipt = JSON.parse(await readFile(path.join(runDir, manifest.evidence[0].stored_path), "utf8"));
    assert.equal(receipt.timed_out, true);
    assert.equal(receipt.exit_code, null);
    assert.equal(receipt.signal, "SIGKILL");
    assert.deepEqual(receipt.command, [process.execPath, parentScript, token]);
    phase("receipt-confirmed");
    const owned = JSON.parse(await readFile(ownerFile, "utf8"));
    assert.equal(owned.token, token);
    const deadline = Date.now() + 1000;
    let alive = true;
    while (alive && Date.now() < deadline) {
      try {
        process.kill(owned.grandchild, 0);
        await new Promise(resolve => setTimeout(resolve, 25));
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
        alive = false;
      }
    }
    assert.equal(alive, false, "grandchild is no longer alive after process-group escalation");
    assert.ok(Date.now() < lifetimeDeadline, "product receipt and descendant death must precede fixture watchdog eligibility");
    phase("descendant-absent");
  } catch (error) {
    bodyError = error;
    throw error;
  } finally {
    await finish(bodyError);
  }
});


test("CLI capture fixture cleanup drains a detached parent before its owner marker exists", { skip: process.platform === "win32", timeout: 10000 }, async (t) => {
  const lifetimeDeadline = Date.now() + 10000;
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-capture-delayed-marker-"));
  const fixture = {
    cwd, parentScript: path.join(cwd, "parent.cjs"), childScript: path.join(cwd, "grandchild.cjs"),
    ownerFile: path.join(cwd, "process-owner.json"), token: randomUUID(), lifetimeDeadline,
    barrier: path.join(cwd, "release-parent")
  };
  const custody = captureProcessCustody(t, fixture);
  let bodyError;
  try {
    await writeCaptureGroupFixture(fixture);
    const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
    await custody.cli([cliPath, "start", definition, "--run-id", "delayed-marker", "--cwd", cwd]);
    const capture = custody.cli([
      cliPath, "capture", "delayed-marker", "--gate", "plan-gate", "--kind", "command", "--timeout", "500", "--cwd", cwd,
      "--", process.execPath, fixture.parentScript, fixture.token
    ], { timeout: 8000 }, true);
    const terminal = capture.then(() => ({ error: null }), error => ({ error }));
    await custody.waitForParent();
    assert.ok(custody.parent, "observe the actual detached command before forcing CLI termination");
    await assert.rejects(access(fixture.ownerFile), { code: "ENOENT" });
    await custody.stopCli();
    const { error: interrupted } = await terminal;
    assert.ok(interrupted, "interrupted CLI must reject");
    assert.equal(interrupted.signal, "SIGKILL");
    await custody.cleanup();
    const remaining = (await captureProcessRows()).filter(row => row.group === custody.parent.group);
    assert.deepEqual(remaining, [], "cleanup must drain the observed group even without an owner marker");
    await writeFile(fixture.barrier, "release\n");
    await new Promise(resolve => setTimeout(resolve, 100));
    await assert.rejects(access(fixture.ownerFile), { code: "ENOENT" });
    assert.deepEqual((await captureProcessRows()).filter(row => row.group === custody.parent.group), [], "no late child may survive cleanup");
    assert.ok(Date.now() < lifetimeDeadline, "cleanup control must finish before fixture watchdog eligibility");
    t.diagnostic(JSON.stringify({ fixture: path.basename(cwd), parent: custody.parent, delayedMarker: true, drained: true }));
  } catch (error) {
    bodyError = error;
    throw error;
  } finally {
    await custody.finish(bodyError);
  }
});

test("CLI lifecycle commands require structured authority and preserve read-only resume", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-lifecycle-"));
  const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
  const request = (ref, reason = "User requested lifecycle change") => ({
    reason,
    authority: {
      kind: "user_request",
      actor: "user:test",
      request_ref: ref,
      requested_at: "2026-07-10T12:00:00.000Z"
    }
  });
  const writeRequest = async (name, value) => {
    const file = path.join(cwd, `${name}.json`);
    await writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
    return file;
  };

  await execFile(process.execPath, [cliPath, "start", definition, "--run-id", "lifecycle-cli", "--cwd", cwd]);
  const pauseRequest = await writeRequest("pause", request("request:pause"));
  const paused = await execFile(process.execPath, [cliPath, "pause", "lifecycle-cli", "--request", pauseRequest, "--cwd", cwd]);
  assert.match(paused.stdout, /^pause: lifecycle-cli/m);
  assert.match(paused.stdout, /status: paused/);

  const inspection = await execFile(process.execPath, [cliPath, "resume", "lifecycle-cli", "--cwd", cwd]);
  assert.match(inspection.stdout, /resume-run lifecycle-cli --request <request-json>/);
  const stillPaused = JSON.parse(await readFile(path.join(cwd, ".kontourai", "flow", "runs", "lifecycle-cli", "state.json"), "utf8"));
  assert.equal(stillPaused.status, "paused", "flow resume remains read-only");

  const resumeRequest = await writeRequest("resume", request("request:resume"));
  const resumed = await execFile(process.execPath, [cliPath, "resume-run", "lifecycle-cli", "--request", resumeRequest, "--cwd", cwd]);
  assert.match(resumed.stdout, /^resume: lifecycle-cli/m);
  assert.match(resumed.stdout, /status: active/);

  const cancelRequest = await writeRequest("cancel", request("request:$()[];|&", "User approved [cancel] && $(not-a-command)"));
  const canceled = await execFile(process.execPath, [cliPath, "cancel", "lifecycle-cli", "--request", cancelRequest, "--cwd", cwd]);
  assert.match(canceled.stdout, /^cancel: lifecycle-cli/m);
  assert.match(canceled.stdout, /status: canceled/);
  assert.match(canceled.stdout, /request: request:\$\(\)\[\];\|&/);
  const replay = await execFile(process.execPath, [cliPath, "cancel", "lifecycle-cli", "--request", cancelRequest, "--cwd", cwd]);
  assert.match(replay.stdout, /cancel \(idempotent\): lifecycle-cli/);

  const status = await execFile(process.execPath, [cliPath, "status", "lifecycle-cli", "--format", "json", "--cwd", cwd]);
  assert.equal(JSON.parse(status.stdout).status, "canceled");
  const list = await execFile(process.execPath, [cliPath, "list", "--cwd", cwd]);
  assert.match(list.stdout, /lifecycle-cli\tcanceled\t/);
  const report = await execFile(process.execPath, [cliPath, "report", "lifecycle-cli", "--format", "json", "--cwd", cwd]);
  assert.equal(JSON.parse(report.stdout).status, "canceled");

  const conflictRequest = await writeRequest("conflict", request("request:conflict", "Different cancellation"));
  await assert.rejects(
    execFile(process.execPath, [cliPath, "cancel", "lifecycle-cli", "--request", conflictRequest, "--cwd", cwd]),
    (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /ERROR flow\.lifecycle\.replay\.conflict/);
      return true;
    }
  );
});

test("CLI cancellation rejects missing, malformed, and agent-self-asserted authority", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-lifecycle-invalid-"));
  const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
  await execFile(process.execPath, [cliPath, "start", definition, "--run-id", "invalid-cancel", "--cwd", cwd]);

  await writeFile(path.join(cwd, "control.json"), `${JSON.stringify({
    reason: "cancel\r\nspoofed",
    authority: {
      kind: "user_request",
      actor: "user:test\u001b]8;;https://evil.test\u0007",
      request_ref: "request:control",
      requested_at: "2026-07-10T12:00:00.000Z"
    }
  })}\n`);
  await assert.rejects(
    execFile(process.execPath, [cliPath, "cancel", "invalid-cancel", "--request", "control.json", "--cwd", cwd]),
    (error) => error.code === 1 && /must not contain control characters/.test(error.stderr)
  );
  await writeFile(path.join(cwd, "oversized.json"), `${JSON.stringify({
    reason: "x".repeat(4097),
    authority: {
      kind: "user_request",
      actor: "user:test",
      request_ref: "request:oversized",
      requested_at: "2026-07-10T12:00:00.000Z"
    }
  })}\n`);
  await assert.rejects(
    execFile(process.execPath, [cliPath, "cancel", "invalid-cancel", "--request", "oversized.json", "--cwd", cwd]),
    (error) => error.code === 1 && /must be at most 4096 characters/.test(error.stderr)
  );

  await assert.rejects(
    execFile(process.execPath, [cliPath, "cancel", "invalid-cancel", "--cwd", cwd]),
    (error) => error.code === 1 && /requires --request/.test(error.stderr)
  );
  await writeFile(path.join(cwd, "malformed.json"), "{not json\n");
  await assert.rejects(
    execFile(process.execPath, [cliPath, "cancel", "invalid-cancel", "--request", "malformed.json", "--cwd", cwd]),
    (error) => error.code === 1 && /flow\.lifecycle\.request\.invalid/.test(error.stderr)
  );
  await writeFile(path.join(cwd, "agent.json"), `${JSON.stringify({
    reason: "Agent chose to cancel",
    authority: {
      kind: "agent_request",
      actor: "agent:test",
      request_ref: "request:agent",
      requested_at: "2026-07-10T12:00:00.000Z"
    }
  })}\n`);
  await assert.rejects(
    execFile(process.execPath, [cliPath, "cancel", "invalid-cancel", "--request", "agent.json", "--cwd", cwd]),
    (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /ERROR flow\.lifecycle\.authority\.invalid/);
      return true;
    }
  );
  const state = JSON.parse(await readFile(path.join(cwd, ".kontourai", "flow", "runs", "invalid-cancel", "state.json"), "utf8"));
  assert.equal(state.status, "active");
  assert.deepEqual(state.lifecycle, []);
});

test("CLI init scaffolds .flow with the packaged sample definition", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-init-"));
  const result = await execFile(process.execPath, [cliPath, "init", "--cwd", cwd]);
  assert.match(result.stdout, /initialized /);

  const sample = JSON.parse(await readFile(path.join(cwd, ".flow", "definitions", "agent-dev-flow.json"), "utf8"));
  assert.equal(sample.id, "agent-dev-flow");
  await access(path.join(cwd, ".flow", "README.md"), constants.R_OK);
  await access(path.join(cwd, ".flow", "config.json"), constants.R_OK);
});

test("AC-111-01 and AC-111-05 CLI start prints and writes the canonical runtime root without moving authored .flow state", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-runtime-root-"));
  const definition = new URL("../../examples/agent-dev-flow.json", import.meta.url).pathname;
  await execFile(process.execPath, [cliPath, "init", "--cwd", cwd]);
  const result = await execFile(process.execPath, [cliPath, "start", definition, "--run-id", "canonical-cli", "--cwd", cwd]);

  assert.match(result.stdout, /report: \.kontourai\/flow\/runs\/canonical-cli\/report\.md/);
  await access(path.join(cwd, ".kontourai", "flow", "runs", "canonical-cli", "state.json"), constants.R_OK);
  await assert.rejects(access(path.join(cwd, ".flow", "runs", "canonical-cli", "state.json"), constants.F_OK), /ENOENT/);
  await access(path.join(cwd, ".flow", "definitions", "agent-dev-flow.json"), constants.R_OK);
  await access(path.join(cwd, ".flow", "config.json"), constants.R_OK);
});

test("AC-111-02 and AC-111-05 CLI init --demo ignores generated state from older versions", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-old-demo-"));
  const legacyState = path.join(cwd, ".flow", "runs", "demo", "state.json");
  await mkdir(path.dirname(legacyState), { recursive: true });
  await writeFile(legacyState, "older generated state\n");
  const init = await execFile(process.execPath, [cliPath, "init", "--demo", "--cwd", cwd]);
  assert.match(init.stdout, /demo run ready: demo/);
  await access(path.join(cwd, ".kontourai", "flow", "runs", "demo", "state.json"), constants.R_OK);
  assert.equal(await readFile(legacyState, "utf8"), "older generated state\n");

  const listed = await execFile(process.execPath, [cliPath, "list", "--cwd", cwd]);
  assert.match(listed.stdout, /demo/);
  assert.doesNotMatch(`${listed.stdout}${listed.stderr}`, /legacy|compatibility/i);
});

test("CLI demo serves an isolated evaluated run and removes it on shutdown", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-temporary-"));
  const child = spawn(process.execPath, [cliPath, "demo", "--json"], {
    cwd, env: { ...process.env, TMPDIR: cwd, TEMP: cwd, TMP: cwd }, stdio: ["ignore", "pipe", "inherit"]
  });
  const exited = once(child, "exit");
  const lines = createInterface({ input: child.stdout });
  try {
    const [line] = await once(lines, "line", { signal: AbortSignal.timeout(15_000) });
    const { url, runId, temporary } = JSON.parse(line);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    assert.equal(temporary, true);
    assert.equal(runId, "demo");
    const projection = await (await fetch(new URL("/api/projection", url))).json();
    assert.equal(projection.run.status, "blocked");
    assert.equal(projection.gates.find(gate => gate.id === "plan-gate").status, "pass");
    const implementation = projection.gates.find(gate => gate.id === "implement-gate");
    assert.equal(implementation.status, "block");
    assert.deepEqual(implementation.missing, ["scoped-diff"]);
    assert.deepEqual(projection.preview_gate_ids, ["verify-gate"]);
    assert.deepEqual(projection.route_backs, []);
    assert.equal((await fetch(url, { method: "POST" })).status, 405);
  } finally {
    // Simulate a second shutdown signal forwarded by npm.
    child.kill("SIGINT");
    child.kill("SIGTERM");
    const [code] = await exited;
    try {
      // Windows terminates a child directly instead of dispatching signals.
      if (process.platform !== "win32") {
        assert.equal(code, 0);
        assert.deepEqual(await readdir(cwd), []);
      }
      await assert.rejects(execFile(process.execPath, [cliPath, "demo", "--cwd", cwd]), /accepts only --json/);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }
});

test("CLI init --demo scaffolds a resumable demo run past the plan gate", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-init-demo-"));
  const result = await execFile(process.execPath, [cliPath, "init", "--demo", "--cwd", cwd]);
  assert.match(result.stdout, /demo run ready: demo/);
  assert.match(result.stdout, /flow resume demo/);
  await access(path.join(cwd, ".kontourai", "flow", "demo", "acceptance-bundle.json"), constants.R_OK);
  await assert.rejects(access(path.join(cwd, ".flow", "demo", "acceptance-bundle.json"), constants.F_OK), /ENOENT/);

  const status = await execFile(process.execPath, [cliPath, "status", "demo", "--cwd", cwd]);
  assert.match(status.stdout, /current step: implement/);
  assert.match(status.stdout, /PASS\s+plan gate/);

  const again = await execFile(process.execPath, [cliPath, "init", "--demo", "--cwd", cwd]);
  assert.match(again.stdout, /demo run already exists: demo/);
});

test("CLI evaluate --exit-code fails on non-pass outcomes and list prints an empty state", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-exit-code-"));
  const emptyList = await execFile(process.execPath, [cliPath, "list", "--cwd", cwd]);
  assert.match(emptyList.stdout, /no flow runs found/);

  await execFile(process.execPath, [cliPath, "init", "--demo", "--cwd", cwd]);
  // demo run sits at implement with no evidence attached: block, so --exit-code exits 1
  await assert.rejects(
    execFile(process.execPath, [cliPath, "evaluate", "demo", "--exit-code", "--cwd", cwd]),
    (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stdout, /block implement-gate/);
      return true;
    }
  );
  // without --exit-code the same evaluation exits 0
  const plain = await execFile(process.execPath, [cliPath, "evaluate", "demo", "--cwd", cwd]);
  assert.match(plain.stdout, /block implement-gate/);
});

test("completed runs report completion instead of a stale next action", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-complete-"));
  const scenario = new URL("../../examples/scenarios/adversarial-survey/", import.meta.url).pathname;
  const definition = new URL("../../examples/adversarial-pass-flow.json", import.meta.url).pathname;
  await execFile(process.execPath, [cliPath, "init", "--cwd", cwd]);
  await execFile(process.execPath, [cliPath, "start", definition, "--run-id", "done-1", "--cwd", cwd]);
  await execFile(process.execPath, [cliPath, "attach-evidence", "done-1", "--gate", "adversarial-review-gate",
    "--file", path.join(scenario, "producer-output.trust.json"), "--bundle", "--cwd", cwd]);
  await execFile(process.execPath, [cliPath, "attach-evidence", "done-1", "--gate", "adversarial-review-gate",
    "--file", path.join(scenario, "review-round-2-trusted.trust.json"), "--bundle", "--cwd", cwd]);
  await execFile(process.execPath, [cliPath, "evaluate", "done-1", "--gate", "adversarial-review-gate", "--cwd", cwd]);
  const resolution = JSON.parse(await readFile(path.join(scenario, "resolution.trust.json"), "utf8"));
  const correctedAt = new Date().toISOString();
  resolution.claims[0].createdAt = correctedAt;
  resolution.claims[0].updatedAt = correctedAt;
  resolution.evidence[0].observedAt = correctedAt;
  resolution.events[0].createdAt = correctedAt;
  resolution.events[0].verifiedAt = correctedAt;
  const correctedResolution = path.join(cwd, "resolution-current.trust.json");
  await writeFile(correctedResolution, `${JSON.stringify(resolution, null, 2)}\n`);
  await execFile(process.execPath, [cliPath, "attach-evidence", "done-1", "--gate", "resolve-gate",
    "--file", correctedResolution, "--bundle", "--cwd", cwd]);
  const final = await execFile(process.execPath, [cliPath, "evaluate", "done-1", "--cwd", cwd]);
  assert.match(final.stdout, /next action: run complete; no further action required/);

  const state = JSON.parse(await readFile(path.join(cwd, ".kontourai", "flow", "runs", "done-1", "state.json"), "utf8"));
  assert.equal(state.status, "completed");
  assert.equal(state.next_action, "run complete; no further action required");
  const resumed = await execFile(process.execPath, [cliPath, "resume", "done-1", "--cwd", cwd]);
  assert.match(resumed.stdout, /open gates: none/);
  assert.match(resumed.stdout, /guidance: run complete/);
  const { projectFlowRunFromFiles } = await import("../../dist/index.js");
  const projection = await projectFlowRunFromFiles("done-1", { cwd });
  assert.deepEqual(projection.open_gates, []);
  assert.deepEqual(projection.report.json.open_gates, []);
  assert.equal(projection.gates.some(gate => gate.is_open), false);
});

test("CLI supersede replaces failed evidence so a route-back can recover", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-supersede-"));
  const scenario = new URL("../../examples/scenarios/adversarial-survey/", import.meta.url).pathname;
  const definition = new URL("../../examples/adversarial-pass-flow.json", import.meta.url).pathname;
  await execFile(process.execPath, [cliPath, "init", "--cwd", cwd]);
  await execFile(process.execPath, [cliPath, "start", definition, "--run-id", "adv-1", "--cwd", cwd]);
  await execFile(process.execPath, [cliPath, "attach-evidence", "adv-1", "--gate", "adversarial-review-gate",
    "--file", path.join(scenario, "producer-output.trust.json"), "--bundle", "--cwd", cwd]);
  const failed = await execFile(process.execPath, [cliPath, "attach-evidence", "adv-1", "--gate", "adversarial-review-gate",
    "--file", path.join(scenario, "review-round-1-completeness-defect.trust.json"),
    "--bundle", "--status", "failed", "--route-reason", "completeness_defect", "--cwd", cwd]);
  const failedId = failed.stdout.match(/attached evidence: (\S+)/)[1];

  const routeBack = await execFile(process.execPath, [cliPath, "evaluate", "adv-1", "--gate", "adversarial-review-gate", "--cwd", cwd]);
  assert.match(routeBack.stdout, /route-back adversarial-review-gate/);

  const statePath = path.join(cwd, ".kontourai", "flow", "runs", "adv-1", "state.json");
  const state = JSON.parse(await readFile(statePath, "utf8"));
  const correctedAt = new Date().toISOString();
  state.transitions.push({
    from_step: "produce",
    to_step: "adversarial-review",
    status: "allowed",
    reason: "corrected producer output is ready for review",
    at: correctedAt
  });
  state.current_step = "adversarial-review";
  await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`);

  const currentBundle = async (name) => {
    const bundle = JSON.parse(await readFile(path.join(scenario, name), "utf8"));
    for (const claim of bundle.claims ?? []) {
      claim.createdAt = correctedAt;
      claim.updatedAt = correctedAt;
    }
    for (const evidence of bundle.evidence ?? []) evidence.observedAt = correctedAt;
    for (const event of bundle.events ?? []) {
      event.createdAt = correctedAt;
      event.verifiedAt = correctedAt;
    }
    const target = path.join(cwd, `current-${name}`);
    await writeFile(target, `${JSON.stringify(bundle, null, 2)}\n`);
    return target;
  };
  const currentProducer = await currentBundle("producer-output.trust.json");
  const currentReview = await currentBundle("review-round-2-trusted.trust.json");

  await execFile(process.execPath, [cliPath, "attach-evidence", "adv-1", "--gate", "adversarial-review-gate",
    "--file", currentProducer, "--bundle", "--cwd", cwd]);
  await execFile(process.execPath, [cliPath, "attach-evidence", "adv-1", "--gate", "adversarial-review-gate",
    "--file", currentReview,
    "--bundle", "--supersede", failedId, "--cwd", cwd]);
  const pass = await execFile(process.execPath, [cliPath, "evaluate", "adv-1", "--gate", "adversarial-review-gate", "--cwd", cwd]);
  assert.match(pass.stdout, /pass adversarial-review-gate/);
  assert.match(pass.stdout, /current step: resolve/);

  // superseded entry stays in the manifest for audit
  const manifest = JSON.parse(await readFile(path.join(cwd, ".kontourai", "flow", "runs", "adv-1", "evidence", "manifest.json"), "utf8"));
  const superseded = manifest.evidence.find((entry) => entry.id === failedId);
  assert.ok(superseded.superseded_by, "failed evidence records superseded_by");

  // superseding evidence on another gate is rejected
  await assert.rejects(
    execFile(process.execPath, [cliPath, "attach-evidence", "adv-1", "--gate", "resolve-gate",
      "--file", path.join(scenario, "resolution.trust.json"), "--bundle", "--supersede", failedId, "--cwd", cwd]),
    /cannot supersede evidence/
  );
});

test("CLI status and resume surface explore_hint for missing expectations", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-hints-"));
  await mkdir(path.join(cwd, "defs"), { recursive: true });
  const definition = {
    id: "hint-flow",
    version: "1",
    steps: [{ id: "verify", next: null }],
    gates: {
      "verify-gate": {
        step: "verify",
        expects: [
          {
            id: "tests-passed",
            kind: "trust.bundle",
            required: true,
            description: "Tests passed.",
            explore_hint: "Run the suite and attach the CI trust report.",
            bundle_claim: { claimType: "quality.tests", accepted_statuses: ["verified"] }
          }
        ]
      }
    }
  };
  await writeFile(path.join(cwd, "defs", "hint-flow.json"), JSON.stringify(definition));
  await execFile(process.execPath, [cliPath, "start", "defs/hint-flow.json", "--run-id", "hints-1", "--cwd", cwd]);
  await execFile(process.execPath, [cliPath, "evaluate", "hints-1", "--cwd", cwd]);

  const status = await execFile(process.execPath, [cliPath, "status", "hints-1", "--cwd", cwd]);
  assert.match(status.stdout, /hint: Run the suite and attach the CI trust report\./);

  const resume = await execFile(process.execPath, [cliPath, "resume", "hints-1", "--cwd", cwd]);
  assert.match(resume.stdout, /hint \(verify-gate\): Run the suite and attach the CI trust report\./);
});

test("CLI validate-definition accepts Resource-shaped definitions with stable JSON payload", async () => {
  const cli = cliPath;
  const result = await execFile(process.execPath, [
    cli,
    "validate-definition",
    "examples/flow-definition-resource-contract.json",
    "--json"
  ], {
    cwd: repoRootUrl
  });
  const payload = JSON.parse(result.stdout);

  assert.deepEqual(Object.keys(payload), ["valid", "path", "error_count", "diagnostics"]);
  assert.equal(payload.valid, true);
  assert.equal(payload.path, "examples/flow-definition-resource-contract.json");
  assert.equal(payload.error_count, 0);
  assert.deepEqual(payload.diagnostics, []);
});

test("CLI validate-definition rejects invalid Resource metadata string maps", async () => {
  const cli = cliPath;
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-resource-metadata-"));
  const definition = await resourceDefinitionFixture();
  definition.metadata.labels = { team: 42 };
  definition.metadata.annotations = ["not", "a", "map"];
  await writeFile(path.join(cwd, "flow-definition.json"), `${JSON.stringify(definition, null, 2)}\n`);

  await assert.rejects(
    execFile(process.execPath, [
      cli,
      "validate-definition",
      "flow-definition.json",
      "--json"
    ], { cwd }),
    (error) => {
      const payload = JSON.parse(error.stdout);
      assert.equal(payload.valid, false);
      assert.equal(payload.error_count, 2);
      assert.deepEqual(payload.diagnostics.map((diagnostic) => diagnostic.path), [
        "$.metadata.labels.team",
        "$.metadata.annotations"
      ]);
      return true;
    }
  );
});

test("CLI --cwd scopes run lifecycle commands and relative file inputs", async () => {
  const cli = cliPath;
  const repoCwd = repoRootUrl;
  const flowCwd = await mkdtemp(path.join(tmpdir(), "flow-cli-cwd-"));
  const definition = await resourceDefinitionFixture();
  await writeFile(path.join(flowCwd, "flow-definition.json"), `${JSON.stringify(definition, null, 2)}\n`);
  const acceptanceBundle = {
    schemaVersion: 5,
    source: "cli/acceptance",
    claims: [{
      id: "claim.builder.acceptance.cwd",
      subjectType: "flow-step",
      subjectId: "resource-contract-flow",
      facet: "builder.acceptance",
      claimType: "builder.acceptance",
      fieldOrBehavior: "acceptanceCriteria",
      value: "acceptance criteria linked",
      createdAt: "2026-06-10T00:00:00.000Z",
      updatedAt: "2026-06-10T00:00:00.000Z"
    }],
    evidence: [{
      id: "evidence.builder.acceptance.cwd",
      claimId: "claim.builder.acceptance.cwd",
      evidenceType: "human_attestation",
      method: "attestation",
      sourceRef: "cli:cwd-smoke",
      excerptOrSummary: "Acceptance criteria reviewed.",
      observedAt: "2026-06-10T00:00:00.000Z",
      collectedBy: "cli/acceptance"
    }],
    policies: [{ id: "policy.fixture", claimType: "builder.acceptance", requiredEvidence: ["human_attestation"], requiredMethods: [], acceptanceCriteria: ["Fixture evidence"], reviewAuthority: "test", validityRule: { kind: "historical" }, stalenessTriggers: [], conflictRules: [], impactLevel: "medium" }],
    events: [{
      id: "event.builder.acceptance.cwd.verified",
      claimId: "claim.builder.acceptance.cwd",
      status: "verified",
      actor: "cli/acceptance",
      method: "attestation",
      evidenceIds: ["evidence.builder.acceptance.cwd"],
      createdAt: "2026-06-10T00:00:00.000Z",
      verifiedAt: "2026-06-10T00:00:00.000Z"
    }]
  };
  await writeFile(path.join(flowCwd, "acceptance-bundle.json"), `${JSON.stringify(acceptanceBundle, null, 2)}\n`);
  await writeFile(path.join(flowCwd, "route-metadata.json"), `${JSON.stringify({ route_reason: "plan_gap", expectation_ids: ["acceptance-criteria"] }, null, 2)}\n`);

  await execFile(process.execPath, [
    cli,
    "start",
    "flow-definition.json",
    "--run-id",
    "cwd-smoke",
    "--params",
    "subject=cwd-smoke",
    "--cwd",
    flowCwd
  ], { cwd: repoCwd });

  await execFile(process.execPath, [
    cli,
    "attach-evidence",
    "cwd-smoke",
    "--gate",
    "plan-gate",
    "--file",
    "acceptance-bundle.json",
    "--bundle",
    "--route-metadata",
    "route-metadata.json",
    "--cwd",
    flowCwd
  ], { cwd: repoCwd });

  await execFile(process.execPath, [
    cli,
    "evaluate",
    "cwd-smoke",
    "--cwd",
    flowCwd
  ], { cwd: repoCwd });

  const status = await execFile(process.execPath, [
    cli,
    "status",
    "cwd-smoke",
    "--format",
    "json",
    "--cwd",
    flowCwd
  ], { cwd: repoCwd });
  const report = await execFile(process.execPath, [
    cli,
    "report",
    "cwd-smoke",
    "--format",
    "json",
    "--cwd",
    flowCwd
  ], { cwd: repoCwd });
  const resume = await execFile(process.execPath, [
    cli,
    "resume",
    "cwd-smoke",
    "--cwd",
    flowCwd
  ], { cwd: repoCwd });
  const list = await execFile(process.execPath, [
    cli,
    "list",
    "--cwd",
    flowCwd
  ], { cwd: repoCwd });

  const runPath = path.join(flowCwd, ".kontourai", "flow", "runs", "cwd-smoke");
  const statusPayload = JSON.parse(status.stdout);
  const reportPayload = JSON.parse(report.stdout);
  const storedDefinition = JSON.parse(await readFile(path.join(runPath, FLOW_RUN_DEFINITION_FILE), "utf8"));
  const storedState = JSON.parse(await readFile(path.join(runPath, FLOW_RUN_STATE_FILE), "utf8"));
  const manifest = JSON.parse(await readFile(path.join(runPath, FLOW_RUN_EVIDENCE_MANIFEST_PATH), "utf8"));
  const storedReport = JSON.parse(await readFile(path.join(runPath, FLOW_RUN_REPORT_JSON_FILE), "utf8"));

  assert.equal(statusPayload.run_id, "cwd-smoke");
  assert.equal(statusPayload.current_step, "implement");
  assert.equal(reportPayload.run_id, "cwd-smoke");
  assert.equal(reportPayload.current_step, "implement");
  assert.match(resume.stdout, /current step: implement/);
  assert.match(list.stdout, /cwd-smoke\tactive\timplement\tresource-contract-flow \/ cwd-smoke/);
  assert.equal(manifest.evidence[0].original_path, "acceptance-bundle.json");
  assert.equal(manifest.evidence[0].kind, "trust.bundle");
  assert.ok(manifest.evidence[0].bundle, "bundle field should be present");
  assert.equal(manifest.evidence[0].bundle.claims[0].claimType, "builder.acceptance");
  assert.equal(manifest.evidence[0].route_reason, "plan_gap");
  assert.deepEqual(manifest.evidence[0].expectation_ids, ["acceptance-criteria"]);
  assert.deepEqual(FLOW_RUN_LAYOUT, {
    definition: "definition.json",
    state: "state.json",
    evidenceDirectory: "evidence",
    evidenceManifest: "evidence/manifest.json",
    reportJson: "report.json",
    reportMarkdown: "report.md"
  });
  assert.equal(storedDefinition.apiVersion, undefined);
  assert.equal(storedDefinition.kind, undefined);
  assert.equal(storedDefinition.id, "resource-contract-flow");
  assert.equal(storedState.schema_version, FLOW_SCHEMA_VERSION);
  assert.equal(storedState.run_id, "cwd-smoke");
  assert.equal(storedState.definition_id, storedDefinition.id);
  assert.equal(storedState.definition_version, storedDefinition.version);
  assert.equal(storedState.status, "active");
  assert.equal(storedState.current_step, "implement");
  assert.equal(manifest.schema_version, FLOW_SCHEMA_VERSION);
  assert.equal(manifest.run_id, storedState.run_id);
  assert.equal(manifest.definition_id, storedState.definition_id);
  assert.equal(manifest.definition_version, storedState.definition_version);
  assert.equal(storedReport.run_id, storedState.run_id);
  assert.equal(storedReport.definition_id, storedState.definition_id);
  assert.equal(storedReport.definition_version, storedState.definition_version);
  assert.equal(storedReport.status, storedState.status);
  assert.equal(storedReport.current_step, storedState.current_step);
  assert.equal(storedReport.next_action, storedState.next_action);
  assert.equal(storedReport.subject, storedState.subject);
  await access(path.join(runPath, FLOW_RUN_DEFINITION_FILE), constants.R_OK);
  await access(path.join(runPath, FLOW_RUN_STATE_FILE), constants.R_OK);
  await access(path.join(runPath, FLOW_RUN_EVIDENCE_MANIFEST_PATH), constants.R_OK);
  await access(path.join(runPath, FLOW_RUN_REPORT_MARKDOWN_FILE), constants.R_OK);
  await access(path.join(runPath, FLOW_RUN_REPORT_JSON_FILE), constants.R_OK);

  await execFile(process.execPath, [
    cli,
    "start",
    "flow-definition.json",
    "--run-id",
    "cwd-exception",
    "--params",
    "subject=cwd-exception",
    "--cwd",
    flowCwd
  ], { cwd: repoCwd });
  await execFile(process.execPath, [
    cli,
    "accept-exception",
    "cwd-exception",
    "--gate",
    "plan-gate",
    "--reason",
    "cwd smoke",
    "--authority",
    "cli-test",
    "--cwd",
    flowCwd
  ], { cwd: repoCwd });
  const exceptionState = JSON.parse(await readFile(path.join(flowCwd, ".kontourai", "flow", "runs", "cwd-exception", "state.json"), "utf8"));
  assert.equal(exceptionState.exceptions[0].authority, "cli-test");
});

test("CLI version-release-report renders deterministic JSON and Markdown from local fixtures", async () => {
  const cli = cliPath;
  const cwd = repoRootUrl;

  const complete = await execFile(process.execPath, [
    cli,
    "version-release-report",
    "examples/scenarios/version-release-report/complete.json",
    "--format",
    "json"
  ], { cwd });
  const report = JSON.parse(complete.stdout);
  assert.equal(report.decision, "ready");
  assert.equal(report.release_evidence.lanes.find((lane) => lane.lane_id === "change-approval").status, "pass");
  assert.ok(report.native_refs.some((ref) => ref.id === "CHG-1847"));
  assert.ok(report.external_links.some((link) => link.url === "https://change.example.test/changes/CHG-1847"));

  const missing = await execFile(process.execPath, [
    cli,
    "version-release-report",
    "examples/scenarios/version-release-report/missing-required-evidence.json",
    "--format",
    "markdown"
  ], { cwd });
  assert.match(missing.stdout, /# Version Release Report: kai-2026\.06/);
  assert.match(missing.stdout, /Decision: hold/);
  assert.match(missing.stdout, /verification_evidence ev\.verify\.schemas/);
  assert.match(missing.stdout, /release_lane deployment-window/);
});

test("CLI config preview remains available while apply explains that a trusted publisher host is required", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-config-merge-"));
  const repoCwd = repoRootUrl;
  const cli = cliPath;
  await mkdir(path.join(cwd, ".flow"), { recursive: true });
  await writeFile(path.join(cwd, ".flow", "config.json"), `${JSON.stringify(localConfigFixture(), null, 2)}\n`);
  await writeFile(path.join(cwd, "proposal.json"), `${JSON.stringify(proposedConfigFixture(), null, 2)}\n`);

  const preview = await execFile(process.execPath, [cli, "config", "preview", "proposal.json", "--format", "json", "--cwd", cwd], { cwd: repoCwd });
  const previewReport = JSON.parse(preview.stdout);
  assert.equal(previewReport.mode, "preview");
  assert.equal(previewReport.status, "conflicts");
  const afterPreview = JSON.parse(await readFile(path.join(cwd, ".flow", "config.json"), "utf8"));
  assert.deepEqual(afterPreview.trusted_producers["quality.tests"].producers, ["ci/main"]);

  const markdown = await execFile(process.execPath, [cli, "config", "preview", "proposal.json", "--format", "markdown", "--cwd", cwd], { cwd: repoCwd });
  assert.match(markdown.stdout, /## Conflicts/);

  await assert.rejects(execFile(process.execPath, [
    cli,
    "config",
    "apply",
    "proposal.json",
    "--format",
    "json",
    "--accept-conflict",
    "$.trusted_producers.quality.tests",
    "--accept-conflict",
    "$.gate_overrides.verify-gate.expectations.tests-passed",
    "--exception-reason",
    "CLI smoke accepted kit update",
    "--authority",
    "cli-smoke",
    "--cwd",
    cwd
  ], { cwd: repoCwd }), /flow\.config\.merge\.publisher\.unavailable:.*flow config preview/);
  const afterApply = JSON.parse(await readFile(path.join(cwd, ".flow", "config.json"), "utf8"));
  assert.deepEqual(afterApply, afterPreview);
});

test("CLI config preview accepts Resource-shaped project config proposals", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-resource-config-merge-"));
  const repoCwd = repoRootUrl;
  const cli = cliPath;
  await mkdir(path.join(cwd, ".flow"), { recursive: true });
  await writeFile(path.join(cwd, ".flow", "config.json"), `${JSON.stringify(localConfigFixture(), null, 2)}\n`);
  await writeFile(path.join(cwd, "proposal.json"), `${JSON.stringify(resourceConfigFixture(proposedConfigFixture()), null, 2)}\n`);

  const preview = await execFile(process.execPath, [cli, "config", "preview", "proposal.json", "--format", "json", "--cwd", cwd], { cwd: repoCwd });
  const previewReport = JSON.parse(preview.stdout);
  assert.equal(previewReport.status, "conflicts");
  assert.equal(previewReport.merged_config.apiVersion, undefined);
  assert.deepEqual(previewReport.merged_config.trusted_producers["quality.tests"].producers, ["ci/main"]);

  await assert.rejects(execFile(process.execPath, [
    cli,
    "config",
    "apply",
    "proposal.json",
    "--format",
    "json",
    "--accept-conflict",
    "$.trusted_producers.quality.tests",
    "--accept-conflict",
    "$.gate_overrides.verify-gate.expectations.tests-passed",
    "--exception-reason",
    "CLI accepted Resource-shaped project config proposal",
    "--authority",
    "cli-smoke",
    "--cwd",
    cwd
  ], { cwd: repoCwd }), /flow\.config\.merge\.publisher\.unavailable/);
});

test("CLI records route-back metadata and only route_reason selects the route", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-route-"));
  const definitionPath = path.join(cwd, "definition.json");
  const evidencePath = path.join(cwd, "evidence.txt");
  const metadataPath = path.join(cwd, "route-metadata.json");
  await writeFile(definitionPath, `${JSON.stringify(routeBackDefinition(), null, 2)}\n`);
  await writeFile(evidencePath, "failed test evidence\n");
  await writeFile(metadataPath, `${JSON.stringify({
    diagnostics: { claimed_target: "plan" },
    analytics: { loop_key: "cli:implementation_defect" }
  }, null, 2)}\n`);

  const cli = cliPath;
  await execFile(process.execPath, [cli, "start", "definition.json", "--run-id", "cli-route", "--params", "subject=cli-route"], { cwd });
  await execFile(process.execPath, [
    cli,
    "attach-evidence",
    "cli-route",
    "--gate",
    "verify-gate",
    "--file",
    "evidence.txt",
    "--kind",
    "command",
    "--status",
    "failed",
    "--route-reason",
    "implementation_defect",
    "--classifier-kind",
    "manual",
    "--classifier-source",
    "cli",
    "--classifier-confidence",
    "0.75",
    "--analytics-loop-key",
    "cli:flag-loop",
    "--expectation-id",
    "tests-passed",
    "--route-metadata",
    "route-metadata.json"
  ], { cwd });
  await execFile(process.execPath, [cli, "evaluate", "cli-route", "--gate", "verify-gate"], { cwd });

  const manifest = JSON.parse(await readFile(path.join(cwd, ".kontourai", "flow", "runs", "cli-route", "evidence", "manifest.json"), "utf8"));
  const entry = manifest.evidence[0];
  assert.equal(entry.route_reason, "implementation_defect");
  assert.deepEqual(entry.classifier, { kind: "manual", source: "cli", confidence: 0.75 });
  assert.deepEqual(entry.diagnostics, { claimed_target: "plan" });
  assert.deepEqual(entry.analytics, { loop_key: "cli:flag-loop" });
  assert.deepEqual(entry.expectation_ids, ["tests-passed"]);

  const report = JSON.parse(await readFile(path.join(cwd, ".kontourai", "flow", "runs", "cli-route", "report.json"), "utf8"));
  const gate = report.gate_summaries.find((item) => item.gate_id === "verify-gate");
  assert.equal(gate.route_back_to, "implement");
  assert.equal(gate.route_reason, "implementation_defect");
  assert.equal(gate.analytics_loop_key, "cli:flag-loop");
  assert.deepEqual(gate.diagnostics, { claimed_target: "plan" });
});

test("CLI attaches trust.bundle evidence and reports claim diagnostics", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-trust-"));
  const cli = cliPath;
  const definitionPath = path.join(cwd, "definition.json");
  await writeFile(definitionPath, `${JSON.stringify(routeBackDefinition(), null, 2)}\n`);

  const verifiedBundle = {
    schemaVersion: 5,
    source: "ci/main",
    claims: [{
      id: "claim.quality.tests.verify",
      subjectType: "flow-step",
      subjectId: "builder.verify",
      facet: "quality.developer-evidence",
      claimType: "quality.tests",
      fieldOrBehavior: "testSuite",
      value: "all tests passed",
      createdAt: "2026-05-26T00:00:00.000Z",
      updatedAt: "2026-05-26T00:00:00.000Z"
    }],
    evidence: [{
      id: "evidence.quality.tests.output",
      claimId: "claim.quality.tests.verify",
      evidenceType: "test_output", passing: true,
      method: "validation",
      sourceRef: "ci:run-1",
      excerptOrSummary: "All tests passed.",
      observedAt: "2026-05-26T00:00:00.000Z",
      collectedBy: "ci/main"
    }],
    policies: [{ id: "policy.fixture", claimType: "quality.tests", requiredEvidence: ["test_output"], requiredMethods: [], acceptanceCriteria: ["Fixture evidence"], reviewAuthority: "test", validityRule: { kind: "historical" }, stalenessTriggers: [], conflictRules: [], impactLevel: "medium" }],
    events: [{
      id: "event.quality.tests.verified",
      claimId: "claim.quality.tests.verify",
      status: "verified",
      actor: "ci/main",
      method: "npm test",
      evidenceIds: ["evidence.quality.tests.output"],
      createdAt: "2026-05-26T00:00:00.000Z",
      verifiedAt: "2026-05-26T00:00:00.000Z"
    }]
  };
  await writeFile(path.join(cwd, "verified-bundle.json"), `${JSON.stringify(verifiedBundle, null, 2)}\n`);
  await execFile(process.execPath, [cli, "start", "definition.json", "--run-id", "cli-trust-pass", "--params", "subject=cli-trust"], { cwd });
  await execFile(process.execPath, [
    cli,
    "attach-evidence",
    "cli-trust-pass",
    "--gate",
    "verify-gate",
    "--file",
    "verified-bundle.json",
    "--bundle"
  ], { cwd });
  await execFile(process.execPath, [cli, "evaluate", "cli-trust-pass", "--gate", "verify-gate"], { cwd });
  const passReport = JSON.parse((await execFile(process.execPath, [cli, "report", "cli-trust-pass", "--format", "json"], { cwd })).stdout);
  const passGate = passReport.gate_summaries.find((item) => item.gate_id === "verify-gate");
  assert.equal(passGate.status, "pass");
  assert.equal(passGate.matched_expectations[0].expectation_id, "tests-passed");
  assert.equal(passGate.evidence_refs.length, 1);

  const rejectedBundle = {
    ...verifiedBundle,
    events: [{
      id: "event.quality.tests.rejected",
      claimId: "claim.quality.tests.verify",
      status: "rejected",
      actor: "ci/main",
      method: "npm test",
      evidenceIds: ["evidence.quality.tests.output"],
      createdAt: "2026-05-26T00:00:00.000Z"
    }]
  };
  await writeFile(path.join(cwd, "rejected-bundle.json"), `${JSON.stringify(rejectedBundle, null, 2)}\n`);
  await execFile(process.execPath, [cli, "start", "definition.json", "--run-id", "cli-trust-rejected", "--params", "subject=cli-trust"], { cwd });
  await execFile(process.execPath, [
    cli,
    "attach-evidence",
    "cli-trust-rejected",
    "--gate",
    "verify-gate",
    "--file",
    "rejected-bundle.json",
    "--bundle"
  ], { cwd });
  await execFile(process.execPath, [cli, "evaluate", "cli-trust-rejected", "--gate", "verify-gate"], { cwd });
  const rejectedMarkdown = (await execFile(process.execPath, [cli, "report", "cli-trust-rejected", "--format", "markdown"], { cwd })).stdout;
  assert.match(rejectedMarkdown, /Claim diagnostics: tests-passed\/ev\.[0-9]+\.[0-9]+:rejected/);
});

test("CLI attach-evidence --trust-artifact is a working deprecated alias for --kind trust.bundle", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-trust-artifact-"));
  const cli = cliPath;
  const definitionPath = path.join(cwd, "definition.json");
  await writeFile(definitionPath, `${JSON.stringify(routeBackDefinition(), null, 2)}\n`);

  const verifiedBundle = {
    schemaVersion: 5,
    source: "ci/main",
    claims: [{
      id: "claim.quality.tests.verify",
      subjectType: "flow-step",
      subjectId: "builder.verify",
      facet: "quality.developer-evidence",
      claimType: "quality.tests",
      fieldOrBehavior: "testSuite",
      value: "all tests passed",
      createdAt: "2026-05-26T00:00:00.000Z",
      updatedAt: "2026-05-26T00:00:00.000Z"
    }],
    evidence: [{
      id: "evidence.quality.tests.output",
      claimId: "claim.quality.tests.verify",
      evidenceType: "test_output", passing: true,
      method: "validation",
      sourceRef: "ci:run-1",
      excerptOrSummary: "All tests passed.",
      observedAt: "2026-05-26T00:00:00.000Z",
      collectedBy: "ci/main"
    }],
    policies: [{ id: "policy.fixture", claimType: "quality.tests", requiredEvidence: ["test_output"], requiredMethods: [], acceptanceCriteria: ["Fixture evidence"], reviewAuthority: "test", validityRule: { kind: "historical" }, stalenessTriggers: [], conflictRules: [], impactLevel: "medium" }],
    events: [{
      id: "event.quality.tests.verified",
      claimId: "claim.quality.tests.verify",
      status: "verified",
      actor: "ci/main",
      method: "npm test",
      evidenceIds: ["evidence.quality.tests.output"],
      createdAt: "2026-05-26T00:00:00.000Z",
      verifiedAt: "2026-05-26T00:00:00.000Z"
    }]
  };
  await writeFile(path.join(cwd, "verified-bundle.json"), `${JSON.stringify(verifiedBundle, null, 2)}\n`);
  await execFile(process.execPath, [cli, "start", "definition.json", "--run-id", "cli-trust-artifact", "--params", "subject=cli-trust"], { cwd });

  const attach = await execFile(process.execPath, [
    cli,
    "attach-evidence",
    "cli-trust-artifact",
    "--gate",
    "verify-gate",
    "--file",
    "verified-bundle.json",
    "--trust-artifact"
  ], { cwd });
  // the deprecation notice must land on stderr only, never stdout, so it
  // cannot corrupt stdout consumers (e.g. --format json callers)
  assert.match(attach.stderr, /--trust-artifact is deprecated; use --kind trust\.bundle/);
  assert.doesNotMatch(attach.stdout, /deprecated/);
  assert.match(attach.stdout, /kind: trust\.bundle/);

  const runPath = path.join(cwd, ".kontourai", "flow", "runs", "cli-trust-artifact");
  const manifest = JSON.parse(await readFile(path.join(runPath, FLOW_RUN_EVIDENCE_MANIFEST_PATH), "utf8"));
  assert.equal(manifest.evidence[0].kind, "trust.bundle");
  assert.equal(manifest.evidence[0].requested_kind, "trust.bundle");
  assert.ok(manifest.evidence[0].bundle_report, "trust-artifact alias must derive and store a bundle_report like --bundle does");

  await execFile(process.execPath, [cli, "evaluate", "cli-trust-artifact", "--gate", "verify-gate"], { cwd });
  const passReport = JSON.parse((await execFile(process.execPath, [cli, "report", "cli-trust-artifact", "--format", "json"], { cwd })).stdout);
  const passGate = passReport.gate_summaries.find((item) => item.gate_id === "verify-gate");
  assert.equal(passGate.status, "pass");
  assert.equal(passGate.matched_expectations[0].expectation_id, "tests-passed");
});

test("CLI validates arbitrary Flow Definition files with JSON diagnostics", async () => {
  const cli = cliPath;
  const repoCwd = repoRootPath;
  const callerCwd = await mkdtemp(path.join(tmpdir(), "flow-cli-validate-definition-"));
  const valid = await execFile(process.execPath, [cli, "validate-definition", "examples/builder-kit-flow.json", "--json"], {
    cwd: repoCwd
  });
  const validPayload = JSON.parse(valid.stdout);
  assert.equal(validPayload.valid, true);
  assert.equal(validPayload.error_count, 0);
  assert.deepEqual(validPayload.diagnostics, []);

  const cwdValid = await execFile(process.execPath, [cli, "validate-definition", "examples/builder-kit-flow.json", "--json", "--cwd", repoCwd], {
    cwd: callerCwd
  });
  assert.equal(JSON.parse(cwdValid.stdout).valid, true);

  await assert.rejects(
    async () => execFile(process.execPath, [cli, "validate-definition", "examples/invalid-claim-expectation-flow.json", "--json", "--cwd", repoCwd], {
      cwd: callerCwd
    }),
    (error) => {
      const payload = JSON.parse(error.stdout);
      assert.equal(error.code, 1);
      assert.equal(payload.valid, false);
      assert.equal(payload.error_count, 6);
      assert.equal(payload.diagnostics[0].code, "definition.expectation.bundle_claim.required");
      assert.equal(payload.diagnostics[0].path, "$.gates.verify-gate.expects[0].bundle_claim");
      return true;
    }
  );

  const requiresDefinitionPath = path.join(callerCwd, "requires-definition.json");
  await writeFile(requiresDefinitionPath, `${JSON.stringify({
    id: "requires-flow",
    version: "1",
    steps: [
      { id: "verify", next: null }
    ],
    gates: {
      "verify-gate": { step: "verify", requires: ["tests"] }
    }
  }, null, 2)}\n`);
  await assert.rejects(
    async () => execFile(process.execPath, [cli, "validate-definition", "requires-definition.json", "--json"], {
      cwd: callerCwd
    }),
    (error) => {
      const payload = JSON.parse(error.stdout);
      assert.equal(error.code, 1);
      assert.equal(payload.valid, false);
      assert.equal(payload.error_count, 1);
      assert.equal(payload.diagnostics[0].code, "definition.gate.field.unsupported");
      assert.equal(payload.diagnostics[0].path, "$.gates.verify-gate.requires");
      return true;
    }
  );
});

test("CLI validates provider-neutral transition request files", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "flow-cli-transition-"));
  const repoCwd = repoRootUrl;
  const cli = cliPath;
  const requestPath = path.join(cwd, "transition-request.json");
  const definition = routeBackDefinition();
  const state = initialState(definition, "cli-transition");
  state.current_step = "verify";
  await writeFile(requestPath, `${JSON.stringify({
    definition,
    current_state: state,
    proposed_transition: {
      from_step: "verify",
      to_step: "recover",
      status: "allowed",
      gate_id: "verify-gate"
    },
    manifest: routeBackManifest([])
  }, null, 2)}\n`);

  const output = await execFile(process.execPath, [cli, "validate-transition", "transition-request.json", "--cwd", cwd], { cwd: repoCwd });
  const payload = JSON.parse(output.stdout);
  assert.equal(payload.valid, false);
  assert.equal(payload.status, "route-back");
  assert.equal(payload.diagnostics[0].code, "transition.gate.route-back");
});
