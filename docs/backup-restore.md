# Backup and restore

`tools/campaign-backup.ts` saves a game (the campaign folder and the operator folder, together) and puts it back into empty
folders. **Stop the service first.**

In the commands below, `backup-tool` stands for
`node --disable-warning=ExperimentalWarning --experimental-strip-types tools/campaign-backup.ts`, run from the repository.

## Back up

```sh
backup-tool backup --campaign-dir <dir> --operator-dir <dir> --campaign-id <id> --to <new folder>
```

The new folder must not exist, or be empty. The source folders are not changed. `backup.json` is written last, and it lists every
file with its size and SHA-256: a folder without a complete one is not a backup.

If a backup is interrupted, or ends with `failed:`, delete the unfinished folder, because it can already hold secrets. Then
back up into a new one.

**The backup holds host secrets and keys.** Its folders are `0700` and its files `0600`. It is not encrypted: keep it where only
you can read it.

## Restore

```sh
backup-tool restore --from <backup> --campaign-dir <dir> --operator-dir <dir> --campaign-id <id>
```

Both destinations must not exist, or be empty. Restore checks the whole backup first and never writes over or merges into a game.

**Restore under the same user number** (`id -u`) as the one that played the game: the operator folder records it. Under
another number the restore still reports success, but the game then refuses to play.

**After a restore, change both secrets** (`IMMORTALIS_PLAYER_TOKEN` and `IMMORTALIS_REFEREE_TOKEN`) before starting the service.
Sign-in grants and spent-token records are not in a backup, because an older copy could bring a revoked or used token back.
Changing the secrets revokes every token, and every connected client signs in again. It does not change the host secrets kept
in the operator folder: a restore brings them back as they were, so anyone who has had the backup has them.

If a restore is interrupted, run exactly the same command again, without starting the service in between. Until it finishes there
is no campaign at the destination; a folder named `<campaign-dir>.restoring-…` holds the work in progress. If the rerun also fails, delete the staging folder for that restore. Delete the destination folders only if you are sure both were empty or absent before the first attempt and no game has been played there since. Otherwise, preserve both destinations and retry with two new empty folders.

## If backup refuses

If it reports that the campaign is locked by a process that is no longer running, or needs an upgrade or recovery, open it once
with the operator command, then back up again:

```sh
pnpm operator status --campaign <dir> --operator-dir <dir> [--reclaim-stale-lock]
```

Use `--reclaim-stale-lock` only for the lock of a process that has ended. A link or special file inside either folder is also
refused: the message names it.

## Limits

- This is proven on local folders only: no hosted disk, no provider restart and no real client.
- It assumes the service is stopped. The campaign lock is held while copying, but it alone cannot prove that nothing else is
  writing to the operator folder.
- Only the two folders you name are carried. If `IMMORTALIS_SCENARIO_FILE` or `IMMORTALIS_SETUP_DIR` points outside the operator
  folder, keep and restore those yourself; without its scenario file a restored game refuses to play.
- A campaign with a strict setup record is refused, because that record is tied to the campaign's folder path.
- The campaign destination must be an ordinary folder, not the root of a mounted disk: restore ends by renaming a folder onto it.
- Restore with the same build that made the backup. Nothing is converted between builds.
- Nothing stops two restored copies of one backup being played apart.
- Restoring an old backup returns the world to that moment.
