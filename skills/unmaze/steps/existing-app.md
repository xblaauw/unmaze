# When the app exists

The app goes into a sketch, the sketch gets better, and the changes go back into the app. The sketch does not generate the app, and the app does not generate the sketch: you read one and write the other, so it works for anything people can click through.

**1. Interview.** The same layers as in [2-ground-up.md](2-ground-up.md), but mostly confirming when there is a brief. Is it still right? What hurts, or what is coming? Who has that problem, and who else uses the same pages? Read [reference/growth.md](../reference/growth.md) when user types or features are being added.

**2. Clear the table.** Maps in `now/` from an earlier exercise are out of date. Check that the last version holds them (`keep` says so), and then remove them from `now/` only. Keep the brief, and update it with what you just heard.

**3. Survey.** Draw the slice as it is today, as a map called `current`. Only the goals in question, for every user type that has them, including those who should not notice a change. Usually that is 5 to 20 pages, even in a system with thousands. Read [reference/survey.md](../reference/survey.md) first.

**4. Walk it as it is.** Let the user walk `current`. First ask whether it is accurate and fix what is not, then what is wrong with the flow.

**5. Change the sketch.** Copy `current` to a new name and work the changes in. Keep the file names of pages that stay, since that is how old and new are matched. Where there is a real choice, ask first, as in [step 4](4-map.md). Look for a place on an existing page before adding a page, and for a place under the fixed points before adding to the nav.

Run `check`, then `compare current <new>`. It shows what each user type notices and which goals got harder. Someone the change was not meant for should see "same" on every line. If not, say what it costs and whom. Then walk and align as in steps [6](6-walk.md) and [7](7-align.md), as each user type that changed, until the user approves.

**6. Take it back to the app.** Run `changes current <new>`. It lists every page, link and label to change, and where the survey found it. Go through the list with the user before touching the app: what is easy, what is hard, what to do first. The list says what people should get, not how to build it; that is for you and the app's own conventions. If something turns out to be too costly, go back to the sketch rather than quietly building something else.

**7. Check the result.** Survey the slice again, from the changed app and not from the approved map, as a map called `built`, with the same file names. Then run `changes <new> built`. If the structures are the same, you are done. Each line that is left is either a mistake to fix or a decision to confirm with the user.

Finish as in [step 8](8-hand-over.md): update the brief and commit.
