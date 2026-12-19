---
name: setup
description: Check that this machine and session have what Claudit's audits need (Node, Chrome, BrowserStack, the Google sign-in, API keys, MCP servers), and walk the user through whatever is missing. Use when someone installs Claudit, asks how to set it up, or an audit stops on a missing tool or sign-in.
argument-hint: "[audit name]"
user-invocable: true
---

# Set up Claudit

Find out what's missing, then fix it with the user one piece at a time. With an audit's name in the arguments, cover only
what that audit needs.

| Audit | Needs |
|---|---|
| All of them | Node, Chrome, the audits folder |
| `accessibility-audit` | the Claude in Chrome extension |
| `seo-audit` | the Claude in Chrome extension, with the user signed in to the store's admin there |
| `performance-audit` | the Claude in Chrome extension; DevTools MCP for throttling and traces; `CRUX_API_KEY` is optional |
| `analytics-audit` | the Claude in Chrome extension, DevTools MCP, `gcloud`, and the Google sign-in |
| `browser-audit` | BrowserStack credentials and Safari's remote automation |
| `qa-sheet` | Python 3 and the Google Drive and Sheets connectors; the Shopify CLI for a Shopify store |

## 1. Check

Run the script, which prints one line per piece and never prints a credential:

```sh
"${CLAUDE_SKILL_DIR}/scripts/check" "${user_config.audits_folder}" "${user_config.google_client_file}"
```

Then check what only the session knows:

- **Claude in Chrome:** load `mcp__claude-in-chrome__tabs_context_mcp` with `ToolSearch` and call it. An error that says the
  extension isn't connected means Chrome is closed, or the extension is missing or signed out.
- **DevTools MCP:** look for `mcp__chrome-devtools__*` tools.
- **Google Drive and Sheets connectors:** look for Drive's `create_file` and Sheets' `update_spreadsheet`.
- **Jira:** look for `getJiraIssue`. Optional; audits read a ticket with it when they're given one.
- **Cadgentic:** look for `cadgentic:commit` in the skills list. Optional; audits that go on to fix things use it for commits
  and pull requests.

Tell the user what's ready and what's missing, grouped by the audit it blocks. Nothing missing is a one-line answer.

## 2. Fix what's missing

Ask which audits they plan to run before fixing anything optional. Explain each step, and run only the commands that
install or write nothing without asking.

**Never ask for a key, password, or client file's contents in chat, and never read a credentials file back.** The user
creates those themselves. Suggest `! <command>` for anything that opens a sign-in.

- **Audits folder:** `/plugin configure claudit@claudit` changes it. It holds client data, so it can't be inside a git repo,
  and it shouldn't be in a folder shared more widely than the client's work.
- **Node:** `brew install node`, or their version manager.
- **Claude in Chrome:** install the extension from https://claude.ai/chrome, sign in, then run `/chrome` in Claude Code.
- **DevTools MCP:** `claude mcp add --scope user chrome-devtools -- npx -y chrome-devtools-mcp@latest`, then restart Claude
  Code.
- **Google sign-in** for analytics:
  1. `brew install --cask gcloud-cli`, if `gcloud` is missing.
  2. The team's OAuth client file, from a teammate, through the team's password manager. It goes where the
     `google_client_file` setting says: `${user_config.google_client_file}`. It never goes in a repo.
  3. The sign-in, with the user's work Google account, which has the clients' properties:

     ```sh
     gcloud auth application-default login --client-id-file="${user_config.google_client_file}" --scopes=https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/analytics.readonly,https://www.googleapis.com/auth/tagmanager.readonly
     ```

     Write out a leading `~` in the path. This replaces any other Application Default Credentials on the machine, so ask
     first if they use them for something else.
- **`CRUX_API_KEY`** for performance: in the Google Cloud console, create or pick a project, enable the Chrome UX Report API,
  and create an API key restricted to that API. The key is free. The user adds `export CRUX_API_KEY=...` to their shell
  profile in their own editor, and starts Claude Code from a new terminal.
- **BrowserStack:** the user's own username and access key, from BrowserStack under Account > Settings > Automate, in
  `~/.config/browserstack/credentials.env`:

  ```
  BROWSERSTACK_USERNAME=...
  BROWSERSTACK_ACCESS_KEY=...
  ```

  Offer to create the folder and an empty file that only they can read (`chmod 600`), and let them fill it in.
- **Safari:** Safari > Settings > Advanced > "Show features for web developers," then Developer > "Allow remote automation."
- **Google Drive and Sheets connectors:** in claude.ai under Settings > Connectors, with the work account the sheets should
  belong to.
- **Shopify CLI:** `brew tap shopify/shopify && brew install shopify-cli`. Reading a store's products also needs the store's
  own sign-in, which the `qa-sheet` skill covers when it gets there.

## 3. Prove it

Run the check again. For the browser audit, also run its `doctor`, which installs its packages and signs in to
BrowserStack without starting a session:

```sh
"${CLAUDE_PLUGIN_ROOT}/skills/browser-audit/scripts/bs" --audits "${user_config.audits_folder}" doctor
```

Finish with the audits that are ready to run, what's still missing for the rest, and one example to start with, like
`/claudit:seo-audit https://www.example.test`.
