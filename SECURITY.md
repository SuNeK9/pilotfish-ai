# Security

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's
[private vulnerability reporting](https://github.com/gAI-ventures/pilotfish-ai/security/advisories/new), or email
**support@gai.ventures**. Say what you found, how to reproduce it, and the version
(`npx @gaiventures/pilotfish-mcp --version`).

We acknowledge reports within 14 days, usually much sooner, and will keep you posted on the fix. We credit you in the advisory
and the changelog unless you would rather we did not.

## Supported versions

The latest version of each package on npm and PyPI.

## What to expect from the local MCP

- It controls a real browser on your machine. Whatever your agent can ask for, it can do in that browser.
- Pages are untrusted input. Text on a page can try to instruct your agent, and no browser tool can fully prevent that.
- Secrets you configure are typed as placeholders and masked in tool results, so the model does not see them.
- Steps it recognises as irreversible (paying, sending, deleting) ask for your confirmation when your client supports it.
- With `PILOTFISH_CONNECT` it works in your own browser, signed in as you. Use it only with an agent you trust.
- It makes no model calls, and it is not a sandbox for hostile code beyond the one Chrome provides.

## Scope

This repository: the local MCP, the managed relay and the SDKs. Report issues in the hosted service to the same address.

## Compliance

pilotfish's hosted service is SOC 2 Type II compliant. How to get a copy of the report is on
<https://pilotfish.gai.ventures/security#soc-2>.
