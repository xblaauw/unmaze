# 5. Improve it before the user sees it

The user knows too much about their own idea to judge how it looks to a stranger. You drew the map, so you do too. This is how to find the weak places and fix them without leaning on either of you.

If you can start subagents, let some that know nothing about the map try it, find the weakest place, change it and test again. Follow the loop below. It uses a dozen or more small agents, so tell the user in a sentence that you are doing it. If you cannot start subagents, fix what `check` lists under "To fix" and say that nobody new has tried the map.

When the user asks to improve an existing map or app, start here: for an app, survey it first.

## Goals that can be checked

A goal is met when something is true, not when a certain route was taken. Put that in the brief:

```html
<li id="G2" data-users="agent" data-for="R3"
    data-start="It is morning. You do not know yet what came in since yesterday."
    data-done="approved rejected"
    data-needs="who stock">Decide on the requests that are waiting</li>
```

- `data-start`: where the person is in their life, and what they know. Never use the words on your links: that gives the answer away.
- `data-done`: what must have happened. Any one of these counts. The action that does it carries the same word: `<a data-kind="action" data-does="approved">`.
- `data-needs`: what they must have seen before they do it. The line that shows it carries the same word: `<li data-shows="stock">`. Without `data-done`, the goal is to find these things out.
- The line that tells people it worked: `<li data-confirms="approved">Message after approving: the request is approved, and when it ships</li>`

Ask the user two things about each goal, since only they know: **is this situation real, and is this what success means?** Add what someone deserves to know before they commit. They can answer that without pretending to be new.

Once agreed, the goals are fixed. Never change a goal to make a map pass.

## What can go wrong, and what finds it

| Failure | Found by |
|---|---|
| The goal cannot be reached, by anyone or by one user type | `check` |
| Deciding without having seen what matters | `check` |
| Nothing says that it worked | `check` |
| Links that look alike and lead to different places, two links to one place, vague links, links and buttons that do not name the thing | `check`, then the link test |
| It only works under a condition, and nothing says what happens otherwise | `check` |
| Dead ends, pages nobody can find, one name for two things | `check` |
| The right link does not look like the right link | link test |
| Another link looks better | link test |
| They think they are done, but are not | rehearsal |
| Each step is clear, but the whole is not | rehearsal |
| The page does not start with what this person comes for | thinking aloud |
| Something nobody wrote a goal for: many at once, a wrong number, somebody who is ill | workdays |
| After days of use they still have wrong how it is put together | workdays |
| It is the wrong app, the wrong goal, or it asks too much of people | only real people |
| Looks, speed, forms, trust | not visible in a map |

## The link test

A walker gets one page and one goal and says which link they would take, and how clear the page made it. They go on from the right page whatever they answer, so one bad link does not hide the next. It is cheaper than a rehearsal and says exactly where things go wrong.

Start four fresh agents for each version of the map, on a small, fast model, all at once. When user types see different pages for the same goal, each agent answers as one of them, so start four for each: `improve` says where answers are missing. Give each exactly this, filled in:

> You are taking part in a usability test of an app that exists only as rough text pages. Each question gives you a person, what they want, and one page. Say which link that person, busy and new to this app, would take first.
>
> Start with: `node <skill-dir>/scripts/unmaze.mjs quiz <map> <goals> --dir <absolute path to the unmaze folder>`
>
> Answer each question with: `node <skill-dir>/scripts/unmaze.mjs pick <id> <number, or none if you would give up> --clear <yes | partly | no> --why "..." --dir <same path>`
>
> - `--clear` is about the page: `yes` if it made the choice obvious, `partly` if another link seemed about as good, `no` if you had to guess. Be honest rather than polite: hesitation is what this test looks for.
> - In `--why`, one sentence: what made you choose this, and which other link you considered.
> - Lines under "On this page" describe what would be there; take it that it is there.
> - Use only these two commands. Do not open any files: that would spoil the test.
>
> Go on until it says that was all. Reply with one sentence: what was least clear.

## The loop

1. **Run `check`** and fix what is under "To fix". This costs nothing, so do it before using any agents. When two links look alike, first ask whether both are needed.
2. **Keep something back.** With four goals or more, leave one out of the link tests until the end. With fewer, the rehearsal at the end is the only independent test, so do not skip it.
3. **Test the map as it is**, then run `improve <map>`. It lists the weakest places first.
4. **Take the worst one.** Say in one sentence what goes wrong there and why. If you cannot, do not change anything.
5. **Copy the map** to `<map>-try` and make the smallest change that could fix it. Try them in this order: rename a link in the agreed words, add what is missing to the page, add a link, change the order, split or merge pages. A new link makes every page it is on a little harder, so prefer a better name.
6. **Test the copy** on the goals it touches, since only pages that changed are compared. Then run `versus <map> <map>-try`. It compares goal by goal and says what to do:
   - KEEP: the copy replaces the map.
   - DO NOT KEEP: something else got worse. Throw it away.
   - NOT SHOWN TO BE BETTER: keep the old one, unless the change is right for a reason you can give.
   - TEST MORE: start more walkers, on both. Do this once. If it is still in doubt, keep the old one.
7. **Stop** after three rounds, after two failed attempts in a row, or when nothing is left that sent anyone the wrong way. A detour that still gets there is no reason to go on.
8. **Finish with a rehearsal** of every goal, including the one you kept back: see [rehearsal.md](../reference/rehearsal.md). If that one fails while the others pass, the map was fitted to the test. Say so, and show the user the original.

Several unrelated fixes from `check` can go in at once. For fixes that need agents, change one thing at a time, or you will not know what helped.

**Do not write for the test.** A link that repeats the words of the goal will always win with agents, and may mean nothing to people. `versus` warns about it. Name the thing behind the link instead.

Leave only the winning map in `maps/`. Record each round in `log.md`: what went wrong, what you changed, the counts, and whether you kept it.

## Beyond the goals

The tests above only find what is in a goal. When the map holds, go on with [workdays.md](../reference/workdays.md):

- **Thinking aloud.** An agent looks at one page as one person, without a goal, and says what it wants to see first. Do this for Home of each user type before the user walks.
- **Workdays.** An agent is one person for some days, learns the app, and then says what is in the wrong place and what it misses. Offer it when the user doubts the structure, or before they approve a larger app. It takes more agents, so ask first.

## What stays with the user

Which goals matter and which gives way when two conflict. What people must know before they commit. Who may do what. Removing a page or a feature. Whether what a link says is true. And the final yes.

Show them the result, not the process: at most three lines on what was weak, what you changed and what you could not settle. Then let them walk it. Better still, suggest that someone who does not know the idea walks it: one such person is worth more than all the agents.

## Reading the numbers

- They compare two versions. They never say how many people will succeed: agents are more patient than people, read everything, and resemble each other.
- Two walkers prove nothing. While making this tool, a repair looked right with two and failed with four: the walkers skipped a link with a name on it, because two other links on the page seemed to lead to the whole list. The cause was one door too many, not a vague label.
- With four answers a side, only a large difference means something. "Maybe better" can be chance.
- There is no score for the whole map, on purpose. It would hide what is wrong.

Where this comes from: [evidence.md](../reference/evidence.md).
