# Meshfin task inbox

English | [中文](README.zh.md)

Open **Settings → Task inbox** in Meshfin Web. The inbox keeps manual work across conversations and Host restarts. The project name selects configured execution targets. Creating a ticket starts no process.

## Run

After building the checkout, run `bash community/inbox.sh` from its root on Linux or WSL. This installs the inbox into a dedicated Web profile on first use. The default home is `~/.local/share/meshfin/inbox`. Set `MESHFIN_INBOX_HOME` to choose another directory. Stop the foreground host with Ctrl+C. The general community installer also includes the inbox.

## Needs me

Select **Needs me** to see decisions, failed runs, results superseded by instructions received during execution, and drafts awaiting acceptance. These groups appear in that order, newest updates first within each group. Search includes the short first-line previews of questions and drafts. Open the task for the full text.

The visible inbox list refreshes while workers run. An active task also refreshes in its detail view. Switching away pauses polling and returning refreshes the view. Forms never refresh automatically.

## External requests

Configure only the required routes in `$DSH_HOME/state/meshfin-inbox/web/sources.json` using the [example](sources.example.json). Restart the Host after edits. The dedicated launcher defaults to `~/.local/share/meshfin/inbox/state/meshfin-inbox/web/` for this directory. Each route fixes a project and requires explicit sender IDs. Wildcards are rejected. Test the mapping before configuring execution targets. External requests can only create or supplement tasks. They cannot start workers, approve results or publish replies.

### Feishu and QQ

Run `bash community/inbox.sh --im` from this checkout to install the experimental IM bundle into the selected Web profile. The installation persists. Configure the account and admission rules in Bots. Match the full bot ID including `lark:` or `qq:`, the platform chat ID and the sender’s platform ID. Restrict both chats and users. The inbox receives only messages already admitted by the IM host. For intake only, disable other automatic dispatchers and responders on that bot.

Send `/ticket Check the last experiment failure` directly or mention the bot first in a group. A standalone command opens a task. Quote the request or a follow-up and use `/ticket` again to update it. Child threads use their root message. Unresolved replies are ignored. Ordinary messages continue to other listeners.

### GitHub

Each rule requires the numeric repository ID, full repository name and allowed numeric user IDs as strings. Generate a different random secret per repository and configure it both on GitHub and in `github-<repositoryId>.secret` beside the source file. Restrict file permissions to the owner and use at least 32 bytes. Keep secrets out of repositories, tickets and URLs.

The launcher listens on loopback. Forward only `POST /meshfin/hooks/github/<repositoryId>` through a trusted HTTPS reverse proxy. Preserve the exact body, `X-Hub-Signature-256` and `X-GitHub-Event`. Keep the administration UI and the underlying port private. Select JSON and subscribe to Issues and Issue comments. Signature verification follows [GitHub’s guidance](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries). Requests are limited to 1 MiB and ticket text to 16000 characters.

Prefix an opening Issue title or a new Issue comment with `/ticket `. The first matching event opens a task. Further matches update it. Pull requests, edits, bots, unauthorized authors and follow-ups to closed tickets are ignored. Redelivery is deduplicated by platform object ID. Invalid signatures return 401, ignored requests 204, and accepted or repeated requests 200.

### Review sources

Refresh the list for platform badges. GitHub tasks also show the repository name. Owners review incoming instructions before dispatch. New instructions during execution preserve the earlier report for reference only. During review they return the task to work so a new draft is required. Removing a route leaves existing tasks intact.

## Assign a worker

Run `bash community/inbox.sh --demo` for an isolated example under `~/.local/share/meshfin/inbox-demo`. Create a task for project `Demo`, select **Assign worker**, check the host and model, then confirm. This uses a real Git worktree and DSH session with a fixed mock reply. Override the demo directory with `MESHFIN_DEMO_HOME`.

For real work, use the regular launcher. Configure the trusted [target list](workers.example.json) in `$DSH_HOME/state/meshfin-inbox/web/workers.json` and restart the Host. The dedicated launcher defaults to `~/.local/share/meshfin/inbox` for `DSH_HOME`. Each target needs a unique `id` and an exact `project` match. Multiple models may serve one project. The Host accepts only listed IDs. Allow only the owner to write this configuration.

Install Git, flock, a compatible Node and DSH on each execution host and supply model credentials there through its environment. Omitting `ssh` selects the local build by default. For remote execution, specify an SSH host alias and absolute remote CLI entry path. The optional `sshConfig` is a local OpenSSH config and `node` is the remote Node path. Noninteractive authentication and verified host keys are required. The optional `patch` names an absolute DSH overlay on the execution host and may load code. Use only trusted repositories, configurations and hosts.

Each ticket starts a detached worktree from the repository HEAD at `workRoot/<ticket>/checkout`, with a sibling `state` directory as its DSH home. Place the root outside the repository. Revisions reuse the same checkout and session. Moving to another host or repository is refused. Override the default 900000 millisecond deadline with `timeoutMs`.

Workers use `workspace-write`, deny calls requiring additional approval and receive no extra write grant to shared Git metadata. The selected model may receive task content and code. A worktree does not isolate the host or network. A draft requires a successful exit and a completed final event. Approval never merges, pushes or removes the checkout. Inspect the checkout after cancellation, timeout or restart, especially after an SSH disconnect. Interrupted work is never replayed automatically.

## Task memory and independent review

Open **Task memory** to pin constraints. Editing them returns a pending draft to work. On a later run, a new session can reuse the checkout, original goal, current constraints, decisions, instructions and previous report. Expand **Task memory** to read all additional instructions in order. When the worker resumes after a draft, it receives only later additions. The independent reviewer receives every addition and the current report without the previous verdict.

Add `"reviewer": {"provider": "deepseek-official", "model": "deepseek-flash"}` to a target to enable a separate read-only review session. It incurs additional model usage and shares the run deadline. Fresh demo directories use fixed mock replies. Existing configurations stay unchanged.

A worker reply starting with `NEEDS_DECISION:`, a revision request or an inconclusive review waits for an owner decision. Record the decision before dispatching again. A passing review also requires `git diff --check` against the starting commit for tracked changes. This check excludes untracked files and cannot establish functional correctness. The owner still accepts the draft.

The execution host compares the current commit, Git status, staged objects and metadata of modified and untracked files before and after review. Detected changes require owner attention. This check excludes ignored files and edits after review, and does not lock the checkout.

## Review a task

Create a task with a project, title, goal and acceptance criteria. Claim it, then submit a result draft. Only acceptance marks it complete. Adding instructions during review returns it to work and preserves the previous draft. Stopping is final. Refresh the list to see changes from another device. A stale update is refused.

## Storage and access

The authenticated owner uses the Connection Fetch endpoint `POST /api/meshfin/inbox`. The client sends JSON and the `X-Meshfin-Inbox: 1` header. The Host derives the actor. Each mutation has a unique request ID and updates require the last observed revision. The same request can be retried after a lost response. Reusing its ID with different data fails.

The Host writes plain text and task history to `$DSH_HOME/state/meshfin-inbox/<profile>/inbox.sqlite`. Keep credentials out of tickets. The inbox disables all external intake by default and never opens a prototype database. Without configured targets only manual handling is available.

## Development

The [MIT-licensed SuperAgent prototype](https://github.com/deepseek-ai/dsh-superagent-prototype/tree/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/src/core) supplies the domain logic in `core/`. From here, run `node import-core.mjs /path/to/dsh-superagent-prototype` with the pinned commit available to reproduce the JavaScript. The SQLite adapter, authenticated route and Web view belong to Meshfin.

Run `node --test test/*.test.mjs` for storage and command checks. With the CLI and Web built and Playwright Chromium available, run `node --test test/web.e2e.mjs` to verify the launcher, anonymous rejection, restart, approval and narrow layout using a temporary home.

To exercise the imported engine with its original test suite and the Meshfin SQLite adapter, run `node test/upstream.mjs /path/to/dsh-superagent-prototype` from this directory.
