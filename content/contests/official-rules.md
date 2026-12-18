# Official contest rules — moved

The live, published rules document is served by the application and lives at:

**`nextjs/content/contests/official-rules.md`**

It was moved there so the running site can read it at request time. On Vercel only
files inside the `nextjs/` app root are traced into the serverless bundle, so a copy
kept here would be reviewed but never served.

Edit the file at the path above. The site renders it at `/contests/rules`, and the
version string shown with it comes from `CONTEST_RULES_VERSION` in
`nextjs/lib/contests/config.ts` — bump that whenever counsel signs a new version.
