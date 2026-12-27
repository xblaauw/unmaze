# Rehearsing a map

You drew the map, so you cannot see it with fresh eyes: you know what every link means. The user can, but only once, and their patience is limited. A rehearsal lets agents who know nothing about the map go first, so the user does not spend their fresh look on a vague label.

## How

Only if you can start subagents. Never play the walker yourself: you know the answers.

A rehearsal tests whole goals. To find out which link is the problem, use the link test in [5-improve.md](../steps/5-improve.md) first.

Start one fresh agent for each goal and each user type that has it, and a second one for the goal that matters most. Six is plenty. A small, fast model is a good choice: what confuses it often confuses a hurried person. Do not fork yourself, and tell them nothing about the map. Give each exactly this, filled in:

> You are taking part in a usability test of an app that exists only as rough text pages. Play the person you are told you are, someone busy who has never seen this app, and try to do what they want to do.
>
> Start with: `node <skill-dir>/scripts/unmaze.mjs rehearse <map> <goal> --as <user> --dir <absolute path to the unmaze folder>`
>
> It shows one page and what you can click. Take each step with: `node <skill-dir>/scripts/unmaze.mjs step <id> <choice> --clear <yes | partly | no> --why "..." --dir <same path>`
>
> - In `--why`, say what made you choose this and what you expect to see next, in one sentence.
> - In `--clear`, say how clear this page is to you: `yes`, `partly` if another choice seemed about as good, or `no` if you have to guess. Be honest rather than polite, and name the other choice in `--why`.
> - The pages are sketches. Lines under "On this page" describe what would be there; take it that it is there and in order.
> - Go by what the page says. Do not try things out just to see what is there.
> - Say `done` when you believe you have done what you came for, or `stuck` when you would give up or ask someone.
> - Use only these two commands. Do not open any files: that would spoil the test.
>
> Reply with one sentence: what was least clear.

When all have finished, run `unmaze rehearsals <map>`.

## What to do with it

- **Someone went wrong or gave up:** look at that page as they saw it. Usually the right link was there but did not say what it was.
- **Two or more stumbled in the same place:** fix it.
- **One was unsure but chose right:** read why. Fix it if it costs nothing.
- **They thought they were done, but were not:** the page looks like an end. Or your journey is wrong, and theirs makes more sense.
- **Everyone went straight there:** good, and no proof. Agents read every word and are patient. People are not.

Fix labels and missing links yourself. When the rehearsal questions the structure, do not redesign: keep it as a question for the user. After fixing, rehearse only what you changed, once. Then let the user walk.

Tell the user in a sentence or two what the rehearsal found and what you changed. Never present it as their feedback, or as a reason to skip their walk. It finds what is unclear. Whether it is right, only they can say.
