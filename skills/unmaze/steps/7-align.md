# 7. Align

The report puts the path the user took next to the one you intended. Where they differ, the map is usually wrong, not the user. Look for:

- **Left the intended path.** What did they expect at that point? Rename the link, move it, or make their way the intended one.
- **"I expected this here."** The strongest signal you get. Default to adding it.
- **Came back to a page.** They were looking for something. What?
- **Gave up, or finished on the wrong page.** The goal is not reachable in the way they think about it.
- **Pages not opened.** Either not needed, or not found.
- **Said done on the wrong page.** Read what they had in front of them when they turned off. Usually the right link was there and did not say what it was.
- **Not tried.** An approval does not cover what nobody walked. Name it, and ask whether they want to walk it or take it as it is.
- **Long pauses.** `report --trace` shows where they stopped to think. Ask what they were looking for.
- **People trip over a word.** Then the word is wrong, and not the reader. Choose a better one for everybody and put the old one under `data-not`. Two words for one thing, one for each user type, comes back on the phone between them.
- **The same remark twice.** It is a rule, not a detail. Apply it everywhere, and write it down as a decision.

**Fix each problem in the layer it comes from.** What people notice on a page often starts lower down. For every remark and every wrong turn, find the lowest layer that is off, going up from the bottom:

| Layer | Sounds like |
|---|---|
| Why, people | "Actually, they would never use this" |
| Things | "That is not the same as...", "where is the list of...?", another word for something that has one |
| Life | "And who checks this?", "what if it is sold out?" |
| Jobs | "I would not come here for that" |
| Page | "I need to see ... before I can decide" |
| Link | "I did not know that this was it" |

Settle it there first, in the brief, with the user. Then go through every page that rests on it, not only the one they were on. Patching the page leaves the cause, and it comes back elsewhere. If two or more remarks lead below the pages, stop walking and go back to that layer: the map was drawn too early, and saying so is not a failure.

Tell the user what you saw and what you propose, as a short list: what happened, which layer it comes from, what you would change. Ask where you are unsure what they meant; do not invent a reason. Do not touch the maps before they agree. Then edit, run `check`, and walk again. Work the decisions in one after the other, and `keep` a version after each: "What changed" in the browser then shows the user one decision at a time. Expect two or three rounds per part.

**Somebody else has to see it first?** `share --kind result` makes one zip to look at in any browser, with the graphs as pictures. They walk it, copy what is kept, and send that back in a message. What they answer is a remark like any other.

**Then the next part.** When the report says a part is approved, record it in the log and go straight on; do not ask whether to continue. Add the next user type or group of goals to the same map, and go through steps 4 to 7 for that part. Earlier parts stay as agreed unless the new one affects them; `changes <map>` shows whether it does. When everything in the brief has its place, let the user walk the whole once.

**Gate:** the user approves a map, with the button or in words. A part that is agreed is not the whole. A preference is not an approval. Then write the fixed points into the brief, the few parts of the structure that later features must fit into, and set `<meta name="unmaze:accepted" content="<map>">` in `brief.html`. Keep the other maps unless the user wants them gone.
