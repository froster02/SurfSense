# Study migration preview

Shows what moving Study Sprint's progress into FrostOS would do. It changes nothing, in the browser, in Supabase or in FrostOS. It answers one question for each of the nine pages: which saved answers agree, which exist in one place only, and which need the owner's decision.

It reads Brave on the Mac and the cloud rows. The native Mac app keeps a store of its own, which is not read, by the owner's decision of 2026-12-27. The report says so.

## What the outcomes mean

| Outcome | When | What the import may do later |
|---|---|---|
| `same` | Every source that has the page has the same answer | Take it |
| `add` | A source lacks it, and never synced this page | Take it |
| `confirm` | A source lacks it although it had synced, so it may have been cleared there | Ask |
| `conflict` | Two sources have different answers | Ask, with both shown |

The cloud keeps one time for a whole page, so that time never decides an answer. The report also lists what has no single meaning: a key whose question changed over the source's history, a key that no revision explains, a value in an unknown form and a page that cannot be read. Nothing is dropped.

## Run it

The source checkout, the captures and the results are private. Keep them outside this repository. The source needs its whole history (`git fetch --unshallow`), because old saved positions are looked up in every revision. Its page scripts are run to build the question lists, so point `--source` only at the owner's own repository: Node's `vm` is not a sandbox.

1. **Close every Study Sprint tab** in Brave, so that its sync does not change progress in between.
2. **Capture each Brave profile** that was used for Study. Open `theme.css` on the Study site in it (the address of its first page with `theme.css` at the end), which gives the site's storage without running its code. Open the console, paste [capture.js](capture.js) and press Enter. It downloads one file with the nine pages. It never reads the sign-in token.
3. **Export the cloud rows** of the owner's account only: `user_id`, `page`, `data` and `updated_at` from `user_progress`, as a JSON list.
4. **Preview.**

```bash
node scripts/study_migration/preview.mjs \
  --source <google-ae-sprint checkout> \
  --browser <capture of one profile> --browser <capture of another> \
  --cloud <cloud rows> \
  --out <private folder>
```

`--backup vd=<file>` adds the text that the page `vd.html` copies as a backup. The command prints counts only. The questions, answers and notes are in `report.md` and `preview.json` in the private folder, readable by the owner alone. A folder that git would pick up is refused, and so are files of two accounts.

## Check it

```bash
node --test scripts/study_migration/preview.test.mjs
```

Needs Node 22 or newer and git. The pages and answers in the tests are invented.
