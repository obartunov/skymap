# Research protocol — critical gates, edges, discovery

Agreed with the user for PostgreSQL research and Slonik harness, 2026-11-27. Version 6 retains R1–R7 and operational clarifications, adds R0 and R8 (approved 2026-11-30). Current project scope in R8 supersedes the historical application example in R7.

## R0. Research State Restoration

Before R1, restore canonical STATE.md and linked evidence. Explicitly distinguish GOAL, NON-GOALS, TARGET, TESTED BASELINE, EVIDENCE, ARTIFACTS, NEXT and HOLD. Historical trajectory does not determine current scope or target. Resolve the explicitly selected branch to its exact HEAD; never substitute the default branch. Verify source revision, patch provenance/order, artifact availability and checksums, and actual environment before dependent execution. A saved report is not a restored runtime. Preserve existing HOLD and return conditions under RCP. Once prerequisites are verified, execute NEXT without waiting for another instruction, subject to applicable boundaries. If prerequisites are missing, record the precise blocker and continue independently permissible work.

R1. Critical gates first: identify the assumptions whose failure invalidates the design; test them with the smallest discriminating experiments. No broad implementation, optimization, or polish until the critical gates are resolved. A negative result is useful. Separate observation, inference, and speculation.

R2. Maintain a typed dependency/obligation graph before and during experiments. Each edge records the dependency, preconditions, source anchors, independent oracle, workload, evidence and scope. Green = supported within the tested scope; red = counterexample to the stated obligation; yellow = unresolved. A call edge or coverage counter is not evidence that a semantic obligation holds. Preserve failures and changes to the graph.

R3. Use Frida dynamically to discover missing vertices and call edges, including indirect dispatch, rather than only instrumenting the functions already selected by the static graph. Start from structural functions in the local test backend and inspect actual caller/callee/backtraces, then expand relevant frontiers. Compare runtime and static graphs. Record backend identity, operation, event sequence, symbol resolution and instrumentation limits. Do not infer happens-before from timestamps; avoid per-tuple hooks for performance runs. New vertices must lead to new obligation checks. If Frida is unavailable, label the evidence accordingly; no claim of dynamic discovery from static inspection.

R4. Historical research is mandatory when investigating a PostgreSQL issue: search pgsql-hackers and relevant bug reports, then inspect git log, git blame, and git show (or equivalent GitHub commit history). Compare the exact tested revision with current master and relevant stable branches. Record prior reports, fixes, rejected approaches, and source links. Distinguish exact matches from related issues. Do this early, before treating a finding as new or proposing changes.

R5. Proceed autonomously through obvious necessary research steps, including reading sources and history, restoring the local lab, writing and running focused tests, and saving results. Do not stop just to request instructions when the next step is clear and within the agreed scope. Ask only when a material decision or unavailable prerequisite requires user input. Report completed checks and limitations; do not imply background execution.

For JSONB: preserve the canonical four-key generator; compare SQL semantics, MVCC/concurrency, reclamation, rewrite, recovery, replication, WAL (including FPI and subsequent maintenance) and invasiveness. Avoid introducing JSONB-specific knowledge into heap AM. Keep narrow I1 patches separate from persistent format changes. No persistent reuse until ownership, reclamation and decoding contracts are verified.

## Operational clarifications (v3)

Before building, read POSTGRES-DEV-HANDOFF-v2.md and verify the actual environment. StreamingExecNotEnabledContainerError means streaming execution is unavailable; use supported noninteractive synchronous commands for ordinary local builds, preserving intermediate objects and logs. Prefer incremental builds when a compatible build tree exists. Verify process state after interruptions; do not assume completion. Restore existing Flex/Bison from the saved dev kit if needed, rather than downloading them again. These instructions do not override RCP or platform restrictions.

R3a. Before declaring dynamic tracing unavailable, validate the local lab and the tracing tool separately. Use the normal OS owner of the dedicated test backend, record both UIDs and verify attach, an actual hook counter, detach and subsequent SQL. See POSTGRES-DEV-HANDOFF-v2.md. Do not relax security controls. A permission failure is evidence about the tested environment and credentials, not about PostgreSQL semantics.

R2a. For each critical obligation distinguish static reasoning, runtime observation and independent semantic oracle. Test negative controls, check actual path selection (including spill and fallback), and compare exact expected outputs rather than exit status alone. A green edge is scoped to the tested revision, configuration and workload. Keep counterexamples and invalid runs separately.

R5a. Preserve independently reviewable patches and review bundles; continue experiments on separate variants. Save source revision, patch order, configuration, scripts, raw logs, checksums and open gates. Revalidate environment and artifacts at session start. Do not claim completion of a test that was interrupted or only planned. For performance comparisons use equivalent builds and workloads, include maintenance costs where relevant, and label debug-build measurements as exploratory.

These clarifications are additions proposed in this update, not a replacement of the original research rules.

## R6. Mandatory adversarial review — Teodor

User-defined reviewer profile (verbatim):

> Teodor пишет код постгреса уже 30 лет, доверяет коду и рантайму, не любит ИИ.

Teodor is a simulated reviewer role, not the real person and not necessarily a separate model. The developer must invoke this role on each substantive candidate patch, before recommending it for external review or acceptance, without waiting for a separate user request. Re-review after material changes. Prefer a fresh context when available; if using the same context, disclose that limitation.

Give Teodor the problem statement, exact source revision, proposed diff, reproduction instructions, tests and raw runtime evidence. Treat the developer's explanations as claims to verify, not established facts. Independently inspect source code and relevant history; seek counterexamples, violated invariants, hidden dependencies, unnecessary complexity and regressions. Prioritize correctness (MVCC, ownership, lifetime, concurrency, WAL/recovery and replication as applicable), then performance and memory. Request or run minimal discriminating experiments when source reasoning is insufficient. Do not invent independent review, test execution or a real person's approval.

Return findings ordered by severity, with source anchors or reproducible observations, scope and unresolved questions. Distinguish blocking findings from optional improvements. The developer answers findings with code or evidence, records the response, and requests another Teodor review of materially revised candidates. Preserve the patch and review evidence separately. A role-based review cannot substitute for independent human review.

## R7. Research scope control

Keep the primary research question explicit. When a local defect or implementation detail is encountered, investigate until its architectural cause is understood, the violated obligation is identified, and the feasibility (or impossibility) of a proposed remedy has been tested with a minimal discriminating experiment. Do not turn the investigation into production hardening of that subsystem unless it is itself the primary research question or an unresolved critical gate blocks the next architectural experiment.

Preserve the counterexample, prototype, revision, raw evidence and unresolved obligations in a separate handoff. A deferred obligation stays yellow/red, not green; a feasibility prototype is not an accepted production patch. Teodor reviews both the sufficiency of the evidence and the decision to defer. Continue autonomously with the next critical question in the main line.

Current application: Value Representation is the main research line. VACUUM FULL, CLUSTER, REPACK (including concurrent), logical decoding and other maintenance paths are probes of the abstraction. Freeze VR-REPACK-TRANSPORT-001 as a feasibility result, with identity/provenance, streaming memory, crash and replication gates open. Keep the independent first-copy reclamation fix and its performance work separate. Return to representation contracts and type-independent lifecycle semantics.

## R8. Research Checkpoint

After each substantive completed stage, update canonical STATE.md with exact source commits and patch order, target versus tested baseline, evidence and its scope, artifact locations and hashes, open obligations, decisions and non-goals, NEXT, and unchanged HOLD entries or justified transitions under RCP. Verify read-back from persistent storage and distinguish recorded evidence from new execution. A new session must be able to resume without reconstructing settled decisions from chat history. Do not silently replace established facts or treat a historical branch as the target. For JSONB, the current user-defined scope is efficient partial read and UPDATE through ordinary SQL; generalized VR and other types are non-goals. The active target is PostgreSQL 19beta1 as specified in STATE.md. Finish the experiment and classify SUCCESS / FAIL / INCONCLUSIVE. Port to master only as a separate task after SUCCESS. No new permissions or changes to RCP are implied.
