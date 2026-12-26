# Meshfin task inbox

English | [中文](README.zh.md)

Open **Settings → Task inbox** in Meshfin Web. The inbox keeps manual work across conversations and Host restarts. The project name selects configured execution targets. Creating a ticket starts no process.

## Run

After building the checkout, run `bash community/inbox.sh` from its root on Linux or WSL. This installs the inbox into a dedicated Web profile on first use. The default home is `~/.local/share/meshfin/inbox`. Set `MESHFIN_INBOX_HOME` to choose another directory. Stop the foreground host with Ctrl+C. The general community installer also includes the inbox.

## Assign a worker

Run `bash community/inbox.sh --demo` for an isolated example under `~/.local/share/meshfin/inbox-demo`. Create a task for project `Demo`, select **Assign worker**, check the host and model, then confirm. This uses a real Git worktree and DSH session with a fixed mock reply. Override the demo directory with `MESHFIN_DEMO_HOME`.

For real work, use the regular launcher. Configure the trusted [target list](workers.example.json) in `$DSH_HOME/state/meshfin-inbox/web/workers.json` and restart the Host. The dedicated launcher defaults to `~/.local/share/meshfin/inbox` for `DSH_HOME`. Each target needs a unique `id` and an exact `project` match. Multiple models may serve one project. The Host accepts only listed IDs. Allow only the owner to write this configuration.

Install Git, flock, a compatible Node and DSH on each execution host and supply model credentials there through its environment. Omitting `ssh` selects the local build by default. For remote execution, specify an SSH host alias and absolute remote CLI entry path. The optional `sshConfig` is a local OpenSSH config and `node` is the remote Node path. Noninteractive authentication and verified host keys are required. The optional `patch` names an absolute DSH overlay on the execution host and may load code. Use only trusted repositories, configurations and hosts.

Each ticket starts a detached worktree from the repository HEAD at `workRoot/<ticket>/checkout`, with a sibling `state` directory as its DSH home. Place the root outside the repository. Revisions reuse the same checkout and session. Moving to another host or repository is refused. Override the default 900000 millisecond deadline with `timeoutMs`.

Workers use `workspace-write`, deny calls requiring additional approval and receive no extra write grant to shared Git metadata. The selected model may receive task content and code. A worktree does not isolate the host or network. A draft requires a successful exit and a completed final event. Approval never merges, pushes or removes the checkout. Inspect the checkout after cancellation, timeout or restart, especially after an SSH disconnect. Interrupted work is never replayed automatically.

## Review a task

Create a task with a project, title, goal and acceptance criteria. Claim it, then submit a result draft. Only acceptance marks it complete. Adding instructions during review returns it to work and preserves the previous draft. Stopping is final. Refresh the list to see changes from another device. A stale update is refused.

## Storage and access

The authenticated owner uses the Connection Fetch endpoint `POST /api/meshfin/inbox`. The client sends JSON and the `X-Meshfin-Inbox: 1` header. The Host derives the actor. Each mutation has a unique request ID and updates require the last observed revision. The same request can be retried after a lost response. Reusing its ID with different data fails.

The Host writes plain text and task history to `$DSH_HOME/state/meshfin-inbox/<profile>/inbox.sqlite`. Keep credentials out of tickets. The inbox has no IM listener and never opens a prototype database. Without configured targets only manual handling is available.

## Development

The [MIT-licensed SuperAgent prototype](https://github.com/deepseek-ai/dsh-superagent-prototype/tree/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/src/core) supplies the domain logic in `core/`. From here, run `node import-core.mjs /path/to/dsh-superagent-prototype` with the pinned commit available to reproduce the JavaScript. The SQLite adapter, authenticated route and Web view belong to Meshfin.

Run `node --test test/*.test.mjs` for storage and command checks. With the CLI and Web built and Playwright Chromium available, run `node --test test/web.e2e.mjs` to verify the launcher, anonymous rejection, restart, approval and narrow layout using a temporary home.

To exercise the imported engine with its original test suite and the Meshfin SQLite adapter, run `node test/upstream.mjs /path/to/dsh-superagent-prototype` from this directory.
