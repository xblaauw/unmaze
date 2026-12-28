# 3. The brief

The brief already holds the layers you settled. Now add the requirements and capabilities that follow from them. Then:

- **Match capabilities to requirements.** A requirement with no capability is a gap. A capability with no requirement is probably not needed: ask, don't assume.
- **Share goals.** When two user types come to do the same thing, that is one goal with two users, not two goals.
- **Make each goal checkable.** Write down the situation it starts from, what must be true at the end, and what people must have seen first. Ask the user whether the situation is real and whether that is success. See [5-improve.md](5-improve.md).
- **Fix the words.** One name for each thing, what it means, what it belongs to, and the names not to use for it.
- **Give each word an icon**, the things and the kinds of people. A picture is recognised faster than a word. Choose them yourself: search with `icons`, in English whatever the language of the brief (`icons invoice customer "hand tool"` searches for three), and write the name in `data-icon`. All different, and simple enough to tell apart when they are tiny: the plain `file`, not `file-percent`. No questions about it: the user sees them next to the words in the browser, and can have any of them changed.
- **Check the things** once more against the goals. Each goal is about at least one, and each thing is part of a goal. Most pages follow from them: see [reference/conventions.md](../reference/conventions.md).
- **Choose a design system** with the user, and write it down. See below.
- **Mark the guesses.** Put anything nobody has seen happen under open questions, starting with the one that would change the structure most.
- **Keep the first version small.** For a new app, choose the few goals without which it has no reason to exist. Put the others under what may change, so the structure leaves room for them.
- **Record what may change** and each decision with its reason. Whoever extends this in a year has only that to go on.

Then take the open questions **one at a time**, each with your best guess. This is often where the best information comes out. Stop when the rest would not change the structure.

**The design system.** People already know how apps behave from the ones they use every day. Borrowing that is worth more than any clever idea, so steer the user towards an established system early: the one their company or platform has, or else a widely known one, such as Material Design. Recommend one and say why. You know these systems; use what they say about navigation, lists and details, and going back. Leave looks and components for later, and if there is a skill for the chosen system, use it there. If the user does not want to choose yet, go on with the common conventions and leave it as an open question.

**Gate:** give the user the brief in a few lines, with the gaps and orphans, and ask whether it is right. Finishing the questions is not a yes. Then add `brief` to `unmaze:settled`, and `keep "The brief"`: the first version.
