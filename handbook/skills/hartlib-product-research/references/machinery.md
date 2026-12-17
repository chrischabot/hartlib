# Machinery: what an agent is built from

A prompt or a skill file says what an agent is told to do. Its machinery is what it can actually do: the command-line tools, MCP servers, connectors, browser stack, scheduler and stores underneath. A builder who wants the same capability needs the machinery named, because "it reads your email" does not say whether to ship an IMAP client, call a provider's API, or wrap someone's CLI.

Name the thing. "It uses a command-line tool for Gmail" is not a finding. "Its mail skill calls `gog gmail search`, defined in `skills/gog/SKILL.md`" is. Record tool names, command names, file paths and configuration keys exactly as the source has them, with the commit or the date you read them at.

## The layers to establish

| Layer | What to find out |
|---|---|
| Mail | How it reads and sends: a CLI and which one, an MCP server, a built-in connector on the provider's API, a push trigger, or a mailbox of its own. Which providers. |
| Calendar and contacts | The same. |
| Browser | The stack that drives it (the DevTools protocol, Playwright, the vendor's own Chromium, an accessibility-tree snapshot, a screenshot-and-click model, a hosted browser service). The tool names the model calls. Where the browser runs. How sign-in, second factors and CAPTCHAs are handled. Whether the user can watch or take over. |
| MCP | Whether it is a client. How a server is added: a config file, a registry, reviewed connectors only, a bridging CLI. Whether servers are wrapped behind the agent's own commands. |
| Skills | The file format and its fields. Where skills live. How one is chosen. How many ship. Whether the agent writes or revises its own. The registry for others'. |
| Other tools and services | The command-line tools and outside services its skills depend on: a password manager, a notes app, a messaging bridge, a maps or flights API, a wallet. Which skill uses each. |
| Channels | How the user reaches it: its own app, messaging bridges and which ones, voice, phone calls, email. |
| Scheduling | Cron, heartbeats, triggers on mail or calendar events, webhooks. Where configured. |
| Memory | Files, a database or a vendor service, and where it is kept. |
| Credentials and payment | A vault, a password-manager integration, a form the model cannot see, a wallet or virtual card. |
| Runtime | Where the agent's code runs, what isolates it, and what its shell and file tools are called. |
| System prompt | Whether it is published, and how it is assembled: one file, sections, an injected index of skills. |

## Where each shows

**An open-source agent** shows all of it. Read in this order: the README, the documentation index, the directory of shipped skills, the tool registry in the source, the configuration schema, and the changelog. The source outranks the documentation where they differ; say which you read.

**A closed agent** shows it in pieces:

- its **skill files and prompts**, as specimens: the commands a skill tells the agent to run are the plainest evidence of the tools underneath;
- a **mirror** of what it ships, where one exists with dated history, which also shows what changed and when;
- an **export** a user made of the agent's own files, and a **reconstruction** of its app;
- **developer documentation**: connector guides, plugin and skill guides, the MCP page;
- the **help centre** and the **security or privacy pages**, which often name the browser, the vault and the sandbox;
- **engineering posts and talks** by the people who built it;
- **job advertisements**, which support an inference and nothing more.

Capture a repository file by an address that pins the commit, not one that follows a branch, so that the stored copy says which version it is. Code hosts often close their browsing pages to automated readers while serving the same file raw, or through their API, to anyone; use the raw address or the API through `capture`, which is the route the host offers. A fact may state a commit or a date only if the stored copy shows it.

Read a specimen under the rules in [specimens](specimens.md). A skill file shows what the agent is told to call. It does not show that the tool works, or that this version is the one running today.

## How to file it

Each layer is an attribute of the product, filed as a fact with its key and value; [attributes](attributes.md) lists the machinery keys. Put the exact name in the value and the path or page in the evidence. The dossier's "Machinery" chapter is a table of the layers, one row each, with what is known and what is not.

Where a layer could not be established, file an absence that says where you looked. An empty row in the table is information: it tells the next researcher where to go.

## Across products

The same layer compared across products is what a builder reads first. A survey of the field carries a machinery table, products across and layers down, computed from these facts. When you finish one product's machinery, look at the same layer in the others on the shelves and note in your report where this product differs.
