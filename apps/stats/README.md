# stats.weekwise.dev

A page with the usage of the hosted MCP server, mcp.weekwise.dev: messages over time, tool
calls, client programs, methods and statuses. It reads the Workers Analytics Engine dataset
`weekwise_mcp_usage` that `packages/mcp/src/usage.ts` writes. No IPs or arguments are recorded
there, only method, tool, client name and status.

The page is for the owner only. Cloudflare Access signs the visitor in, and the Worker checks
Access's token on every request: without it, or without the Access settings, the answer is 403.
The Analytics Engine token stays in the Worker's secrets and never reaches the browser.

## Setup, once

1. **API token.** My Profile → API Tokens → Create Token → Custom, with one permission:
   Account → Account Analytics → Read.
2. **Worker.** Workers & Pages → Create → Import a repository → this repository, with
   root directory `apps/stats`, deploy command `npx wrangler deploy`. It serves
   `stats.weekwise.dev` and nothing else: workers.dev and preview URLs are off.
3. **Access.** Zero Trust → Access → Applications → Add → Self-hosted: domain
   `stats.weekwise.dev`, a policy that allows only your email. Note the team domain
   (`<team>.cloudflareaccess.com`) and the application's Audience (AUD) tag.
4. **Secrets.** weekwise-stats → Settings → Variables and Secrets:
   `CF_ACCOUNT_ID`, `CF_API_TOKEN`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`.

## Locally

```bash
CF_ACCOUNT_ID=… CF_API_TOKEN=… CLOUDFLARE_INCLUDE_PROCESS_ENV=true pnpm dev
```

On localhost the page opens without Access. The credentials can also go in `.dev.vars`,
which git ignores.
