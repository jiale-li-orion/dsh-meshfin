# Meshfin task inbox

English | [中文](README.zh.md)

Open **Settings → Task inbox** in Meshfin Web. The inbox keeps manual work across conversations and Host restarts. A project name is a label. Creating a ticket grants no repository or shell access.

## Run

After building the checkout, run `bash community/inbox.sh` from its root on Linux or WSL. This installs the inbox into a dedicated Web profile on first use. The default home is `~/.local/share/meshfin/inbox`. Set `MESHFIN_INBOX_HOME` to choose another directory. Stop the foreground host with Ctrl+C. The general community installer also includes the inbox.

## Review a task

Create a task with a project, title, goal and acceptance criteria. Claim it, then submit a result draft. Only acceptance marks it complete. Adding instructions during review returns it to work and preserves the previous draft. Stopping is final. Refresh the list to see changes from another device. A stale update is refused.

## Storage and access

The authenticated owner uses the Connection Fetch endpoint `POST /api/meshfin/inbox`. The client sends JSON and the `X-Meshfin-Inbox: 1` header. The Host derives the actor. Each mutation has a unique request ID and updates require the last observed revision. The same request can be retried after a lost response. Reusing its ID with different data fails.

The Host writes plain text and task history to `$DSH_HOME/state/meshfin-inbox/<profile>/inbox.sqlite`. Keep credentials out of tickets. The inbox has no automatic execution, IM listener, repository connection, or external publishing. It never opens a prototype database.

## Development

The [MIT-licensed SuperAgent prototype](https://github.com/deepseek-ai/dsh-superagent-prototype/tree/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/src/core) supplies the domain logic in `core/`. From here, run `node import-core.mjs /path/to/dsh-superagent-prototype` with the pinned commit available to reproduce the JavaScript. The SQLite adapter, authenticated route and Web view belong to Meshfin.

Run `node --test test/inbox.test.mjs` for storage and command checks. With the CLI and Web built and Playwright Chromium available, run `node --test test/web.e2e.mjs` to verify the launcher, anonymous rejection, restart, approval and narrow layout using a temporary home.

To exercise the imported engine with its original test suite and the Meshfin SQLite adapter, run `node test/upstream.mjs /path/to/dsh-superagent-prototype` from this directory.
