# BookIt feature branches and pull requests

BookIt uses `develop` for integration. Keep releases to `main` separate. Run these commands from the repository root. The local branches and commits for this change already exist.

## 1. Inspect the two changes

The seating work was pending when discovery began. It has its own branch. The movie branch builds on that commit, so compare against its parent branch to see the movie changes alone.

```sh
git status -sb
git log --graph --decorate --oneline -5
git diff --stat develop...feat/venue-selection
git diff --stat feat/venue-selection...feat/discovery-showtimes
git fetch origin
git log --oneline develop..origin/develop
```

If the last command shows new commits, review them before integration. Do not force-push over teammates' changes.

## 2. Verify locally

Run on the movie branch. The Java suite uses the test configuration.

```sh
(cd backend && ./mvnw test)
(cd frontend && npm ci && npm run lint && npm run test:venue && npm run test:cinema && npm run build)
git diff --check feat/venue-selection...HEAD
```

With sample data enabled, open Movies, filter by Bengaluru, and open The Last Orbit. Confirm that sold-out shows are disabled. Choose a date, English and IMAX. Verify the price and screen before selecting seats. Change showtime and check the date. Try the same flow on a small screen and with location permission denied. Check that a concert still opens its venue map.

## 3. Publish and review seating first

Check GitHub CLI authentication and confirm the expected repository. Publishing a branch shares code with collaborators. A PR proposes a change. Merging updates the target branch.

```sh
gh auth status
gh repo view --json nameWithOwner
git push -u origin feat/venue-selection
gh pr create --base develop --head feat/venue-selection --title "Add venue-specific 2D and 3D seat selection" --body "Adds venue inventories, seat labels and Three.js selection. Review sample expansion safeguards, seat IDs, and mobile selection. Local checks include venue tests and a browser walkthrough."
gh pr view feat/venue-selection --web
gh pr checks feat/venue-selection
```

Request a teammate's review in GitHub. Check Files changed, discuss issues, and resolve them on the feature branch. An empty checks list means no checks ran. After approval and required checks, the designated maintainer can merge. Use a merge commit here to preserve the shared parent.

```sh
gh pr merge feat/venue-selection --merge
git fetch origin
git switch develop
git pull --ff-only origin develop
git merge-base --is-ancestor feat/venue-selection develop && echo "Shared parent present"
```

If the shared parent is present, continue on the existing branch.

```sh
git switch feat/discovery-showtimes
git merge develop
```

If the repository required a squash or rebase merge and the shared parent is missing, use this alternative **before the first movie push**. It replays just the unpublished movie commits on current develop.

```sh
git switch feat/discovery-showtimes
git branch backup/discovery-before-rebase
git rebase --onto develop feat/venue-selection
```

For rebase conflicts, resolve the marked lines, stage the resolved files and run `git rebase --continue`. To return to the pre-rebase state use `git rebase --abort`. For a merge conflict use `git merge --continue` or `git merge --abort` instead.

## 4. Publish and review discovery

Check that the diff excludes the seating implementation. Repeat the local checks after integrating develop.

```sh
git diff --stat origin/develop...HEAD
git push -u origin feat/discovery-showtimes
gh pr create --base develop --head feat/discovery-showtimes --title "Add nearby discovery and movie showtimes" --body "Groups movie screenings into one listing. Adds city and date discovery, cinema filters and screening metadata. Each show retains separate prices, holds and bookings. Test the sample film on desktop and mobile. Review nullable screening columns and location fallback."
gh pr view feat/discovery-showtimes --web
gh pr checks feat/discovery-showtimes
```

To address review comments, edit the files locally, then run these commands and repeat relevant tests before pushing.

```sh
git diff
git add -p
git diff --cached
git commit -m "fix: keep the chosen date when switching cinemas"
git push
```

Use a commit message that describes your actual change. Stage new files explicitly with `git add path/to/file`. The push updates the open PR. After approval and green checks, a maintainer can run the following if squash merges are enabled.

```sh
gh pr merge feat/discovery-showtimes --squash
git switch develop
git pull --ff-only origin develop
git fetch --prune origin
```

## 5. Start the next ticket

Start with a clean working tree and agree on acceptance criteria. For example, a digital ticket should show a QR code for a confirmed booking and reject a cancelled ticket at the gate.

```sh
git status -sb
git switch develop
git pull --ff-only origin develop
git switch -c feat/digital-tickets
```

Keep each new PR focused on one reviewable outcome. Include test results, screenshots for UI changes, database rollout steps and any known limitations. For this feature the local app uses Hibernate schema updates. Before production, roll out the nullable screening columns via a reviewed database migration, disable demo seeding, and test rollback with the prior API.
