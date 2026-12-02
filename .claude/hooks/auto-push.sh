#!/bin/bash
# Stop hook: commit any changes and push to origin on the current branch.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0
branch=$(git symbolic-ref --short HEAD 2>/dev/null) || exit 0
git add -A
if ! git diff --cached --quiet; then
  git commit -q -m "Auto-commit: $(git diff --cached --name-only | head -5 | tr '\n' ' ')" \
    -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" || exit 0
fi
if [ -n "$(git log "origin/$branch..HEAD" 2>/dev/null || echo new)" ]; then
  git push -q -u origin "$branch" 2>&1 || echo '{"systemMessage":"Auto-push failed — check git remote/auth."}'
fi
exit 0
