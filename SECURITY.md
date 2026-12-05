# Security policy

## Reporting a problem

Report it privately: on this repository, open **Security → Report a vulnerability**. No GitHub account? Email flowie@zunigo.net. Please don't open a public issue for it.

You can expect:

- A reply within 7 days.
- A fix in the next release when the problem is confirmed, and a note in the changelog. You are credited by the name you choose, or not at all if you prefer.

## Supported versions

Only the latest release of `flowie-check` gets fixes. Upgrade with `npx flowie-check@latest`.

## How FLOWIE is built to be safe

FLOWIE reads other people's pages, and its AI review hands what it read to an AI agent. How it stays read-only, keeps a built site off the internet, and treats page text as data rather than instructions is written down in [operator/SECURITY.md](operator/SECURITY.md).
