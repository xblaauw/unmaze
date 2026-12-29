# 6. The walk

Run `walk` in the background, so you hear when it ends. It opens the browser. Tell the user, briefly:

- everything is in one screen, in the language of the brief where Unmaze has it: the agreed words, the graphs, the goals and all pages. A colour stands for a group of pages, the same in every graph, and yellow is what is chosen or next. Click any page to go in, and "Overview" at the top to come back
- the agreed words are at the top, above the graphs, and on a page a dotted word shows its meaning: do they still hold? If an icon does not fit its word, they can say so
- the row of views draws the same map in six ways, each for its own question: clicks away, what belongs together, groups, one page at a time, goals, words. Clicks comes first; if the lines are too many there, suggest Focus or Groups. "Icons only" makes them compact, once the icons are known
- after a change, "What changed" goes through it one decision at a time, with a yes, a no or a note on each
- the names at the top show the map as one user type gets it, starting with the one who comes first
- the card at the top has a goal to start with. After a walk it names the next one, and each goal that was walked says what they answered
- "Walk it" gives them a goal without showing the intended path. "Show me the way" is something else: it marks the button they need on each page, and does not count as a walk. Suggest "Walk it" first, since somebody who has seen the way can no longer show whether it can be found
- tables, lists and graphs on a page show what kind of thing is there, and what is in them is made up. What they type in a form is not kept
- they can leave a note on any page, or say what they expected to find there
- "Kept" at the top opens what you get to read, while it happens. During a walk it holds only the steps of that walk, and pages do not show what leads to them, so that nothing gives the way away. They can copy it for somebody else, with the version in it
- at the top right a plug shows whether they are still connected. When it is cut through, `walk` has stopped and nothing is saved: start it again
- at the end, hand back for changes or approve a map. "End session" at the top can be pressed at any moment: it asks why, with those same answers or "Only stop for now", and has room for a note

**Can the user open it?** The address works on the computer where you run. In another app, on a phone or in the cloud, localhost is not theirs. Then it is up to you to bring the page to them, with what your surroundings offer: a preview, a forwarded port, a browser that is built in. Start it with the address that they will open: `walk --at https://<that address>`. Without `--at` everything but localhost is refused. Where there is no browser at all `walk` does not start, and says what you can do.

- Use only a way that is private to the user. If others could open the address, or it goes through a service that the user does not use yet, ask first: the map can be confidential.
- **Know that it is open, do not assume it.** `walk` prints "The page is open in a browser" when it is. Look at its output before you say that they can begin, and again after a few minutes: when nobody has opened it, it says so then. Ask the user what they see.
- Is there no such way? Say so, and give them the `open-me.html` from a zip that `share` makes. They can walk it and leave notes there. Then they open "Kept" at the top, copy, and paste it in the chat: SKILL.md says how to read that.

Then wait. Do not change the maps while they are walking. Everything they do is saved in `walks/`, together with the version they saw, so you can change the maps freely afterwards.

If the command ends without a hand-back, nothing is approved. When the report says that the user ended the session, ask what they want next, and do not start another walk by yourself. If they answer in chat instead, that counts just as much.
