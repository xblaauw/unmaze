# Working on Unmaze

This repo holds one [Agent Skill](https://agentskills.io): instructions for a coding agent, and a tool in plain Node.js. This file is for who changes the skill. Who uses it starts at [SKILL.md](skills/unmaze/SKILL.md).

## Where things are

- `skills/unmaze/` is all that a user installs. Nothing in it may need a file outside it.
  - `SKILL.md` is always read by the agent, so keep it short. `steps/` and `reference/` are read when needed.
  - `reference/format.md` describes the files of an `unmaze/` folder. Change it together with the code that reads them.
  - `scripts/unmaze.mjs` holds the commands and the help. The work is in `scripts/lib/`; each file says in its first line what it is for.
  - `scripts/ui/` runs in the browser.
  - `scripts/icons/` is packed by `tools/pack-icons.mjs`. Do not edit it by hand.
- `tests/unmaze.test.mjs` holds all tests.

## Check your work

```sh
node --test tests/unmaze.test.mjs
node --test --test-name-pattern="zip" tests/unmaze.test.mjs   # only some
```

To see a change, run `node skills/unmaze/scripts/unmaze.mjs walk --dir <a copy of an unmaze folder>`. Look at the dashboard on a wide screen and at 390 px, in light and dark, and at the file that `share` makes.

Never make a test weaker to get it to pass. A change in what the tool does comes with a test.

## What has to stay true

- **No dependencies.** Only what Node.js 18 has built in, on Linux and Windows. No `package.json`, no build step.
- **No network.** Everything stays on the computer of the user. Servers listen on 127.0.0.1 only. `walk` lets in one other address, and only when `--at` names it.
- **Work of the user is never lost.** A kept version does not change. Opening a zip or upgrading a folder does not write over what is there. Zips and folders of older versions keep working.
- **A map or a zip can come from a stranger.** Pages go through `clean()` in `lib/safe.mjs`, the Content Security Policy stays, and `lib/zip.mjs` refuses everything unusual. The tests with hostile input guard this.
- **One source for the dashboard.** What `walk` serves and what `share` writes is the same document, and the pictures are drawn from it.
- **A walk is a test without help.** Being shown the way is not a walk, and is not recorded as one.
- **Sharing says what goes along.** `result` holds the brief and the maps, and no idea, log, walks or conversations. `work` holds no walks or conversations. `author.txt` never goes along.
- **Who walks sees what is kept.** The page shows the text that the agent reads: both come from `lib/telling.mjs`, which imports nothing so that it runs in the page too. During a walk it shows only the steps, since the rest gives the way away. What is copied names no folder of the computer.
- **A browser is optional.** Without one, everything but the pictures works, and the tool says that they are missing.

## Words

- Plain, short English, in the docs, the code and the messages. One word for each thing, the same everywhere.
- The fixed words of the dashboard are in `lib/speak.mjs`, in every language that is there. A new text needs all of them.
- Examples are about a tool library: people who borrow and lend tools. Never use the name, words or data of a real project or person, also not in tests, commits and issues.

## Commits and pull requests

- Work on a branch and open a pull request to `main`. It is merged when the tests pass on Linux and Windows.
- Say what changes for the user, and what you did not try.
- Something a user notices raises `version` in `SKILL.md`, `plugin.json` and `.claude-plugin/plugin.json`: the middle number for new or changed behaviour, the last one for a fix.
- No lines that say which tool or machine made the change.
