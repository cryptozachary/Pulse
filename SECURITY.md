# Security Policy

Pulse handles wallet sessions, payment flows, and on-chain transaction building. Security reports are taken seriously and credited.

## Reporting a vulnerability

**Do not open a public GitHub issue for security problems.** Public reports give attackers a head start.

Email **security@pulse.app** (replace with your real address) with:

- A description of the vulnerability and its impact
- Steps to reproduce (a minimal proof-of-concept is ideal)
- Your name / handle for credit (or "anonymous" if you'd prefer)
- Any suggested mitigation

You should get an acknowledgement within **2 business days**. We aim to ship a fix within **14 days** for high/critical issues and within **30 days** for everything else.

If you don't hear back in 5 days, please follow up — the original mail may have been filtered.

## Scope

In scope:

- The Pulse server (`server/`) — auth, sessions, billing, webhook handling, RPC interaction
- The Pulse frontend (`public/`) — wallet connection, transaction building, local storage handling
- Build/deploy scripts (`Dockerfile`, `scripts/`)
- The runbook and operational guidance (logic errors that would lead to disclosure)

Out of scope:

- Vulnerabilities in third-party dependencies — please report those upstream first; if upstream is unresponsive, then contact us
- Social-engineering attacks against the maintainers
- Issues requiring physical access to a victim's device
- Denial-of-service via expensive RPC calls (we're aware; rate limits + per-wallet caps mitigate)
- Theoretical issues without a demonstrated exploit path

## What we ask

- Give us a reasonable opportunity to fix the issue before public disclosure
- Don't access data you don't own (wallet addresses are public; private keys, sessions, emails are not)
- Don't perform testing that could degrade the service for real users

## Public-disclosure timeline

After a fix is shipped:

1. We publish a security advisory in the GitHub Security tab
2. The advisory credits the reporter (unless they requested anonymity)
3. We tag a release with the fix
4. After 30 days, the original report becomes part of the public record

## Past advisories

None yet. (When we ship one, it'll be linked here.)
