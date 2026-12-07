<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Mandatory GitHub and Vercel Deployment Protocol

Whenever instructed to push or deploy the Veena Driving School application:

1. Inspect all modified, deleted, staged, unstaged, untracked, and ignored files.
2. Verify that every intended application update is included.
3. Run security checks, TypeScript validation, linting, and production build.
4. Commit all verified changes.
5. Confirm that no intended application changes remain uncommitted.
6. Push the development branch and verify its remote commit hash.
7. Verify the Preview deployment.
8. Safely integrate the approved changes into the production branch, main.
9. Push main and verify its remote commit hash.
10. Monitor the automatic Vercel production deployment until READY.
11. Confirm that the active Vercel production commit matches GitHub main.
12. Inspect the actual production website and compare the updated features with localhost.
13. Report commit hashes, deployment ID, committed file count, remaining uncommitted files, validation results, and production verification evidence.

Never declare deployment successful based solely on a successful Git commit, Git push, or Vercel build.

Preserve the existing GitHub repository, Vercel project, Singapore function region, environment variables, and production database.

Never force-push, discard local work, execute destructive migrations, or fabricate verification results.

Report all skipped tests and unresolved blockers explicitly.
