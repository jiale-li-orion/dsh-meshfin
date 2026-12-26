# Agent Note: Meshfin bundles follow the installed Harness version

Status: implemented

English | [中文](2026-12-26-meshfin-bundles.zh.md)

## Problem

A preset can install successfully and still fail when its first turn loads a tool removed by upstream. A desktop shortcut can also resolve a different CLI from the one that built the Web client.

## Decision

The Meshfin installer adds the archive, preset and task inbox bundles to a Web profile. Each declares the tested CLI prerelease in `engines.dsh`. The seven preset sources omit the retired Workflow and Ralph plugins. When running in a checkout without an explicit override or packaged launcher, the Linux and WSL launcher requires that checkout's built CLI.

The [local inbox](../../../../community/bundles/meshfin-inbox/README.md) imports only the SuperAgent domain engine. The profile database commits its decisions and the request journal in one transaction. The recorded revision guards concurrent claims. An owner can review a local draft without granting command execution or outbound access.

The Host commits a run before launching its child. A ticket binds to one execution host and checkout where DSH can resume its session. Only the active run can settle. Restart marks outstanding work interrupted for owner review because a remote process may already have completed some operations before disconnecting.

The inbox separates admission from permission to execute. The IM Host admits messages and a per-repository secret authenticates GitHub deliveries. A source rule permits intake only. The ticket, source links and journal commit together. A follow-up during execution prevents the old result from approving a changed request.

The inbox uses SuperAgent ticket stages and pending questions. One set of owner actions governs the UI and transactional writes. The journal reconstructs the goal, pinned constraints and answered questions across model sessions. The UI shows task content and evidence while machine records retain internal identifiers.

Pre-execution tool approval cannot verify completed work. Live questions alone cannot preserve a decision request across restarts. Review reuses the DSH read-only runner and Git diff checks. Each reviewer starts a new session and reads the complete set of instructions from the journal. Only a resumed worker can rely on earlier deliveries. Execution instructions and the previous verdict stay out of the review request. The owner decides whether to accept the result.

The inbox derives owner attention from SuperAgent questions, the latest assignment report and the SQLite journal. Indexed lookups retrieve the last action and active run without replaying each history. Ordering and filtering grant no authority. Review compares staged objects and file metadata locally on the execution host because a second edit can leave the Git status letters unchanged.

## Alternatives considered

- **Accept every prerelease.** This admits bundles with missing tool providers.
- **Use the system CLI for unbuilt checkouts.** This can load a different Web application and profile implementation.
- **Mount the entire research prototype.** Its older Host APIs, execution policy and message sources would couple manual review to a live deployment.

## Consequences

Each upstream upgrade requires checking the plugin inventory and mounting the bundles before updating the version pin. The Web bundle owns the shared workbench and device context. The preset bundle owns a Host projection so each agent reads the same recovery state without scanning the transcript. A completed replacement is the only reliable point to reset tool selection because an attempt can end without changing history. Existing profiles and historical session data require separate migration checks.
