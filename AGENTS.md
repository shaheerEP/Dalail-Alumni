<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Git Workflow

After completing and verifying every set of changes, automatically commit and push to the remote repository (`origin/main`) without waiting to be asked:

```powershell
git status --short
git add -A
git commit -m "<concise conventional commit message>"
git push origin main
```

- Never stage or commit `.env.local` or any secrets/credentials (verify with `git diff --cached --name-only` before committing).
- Only push after relevant checks/builds pass for the changes made.
