# 4. The map

**One map, built from the whole brief.** Every user type, every goal and every thing in the brief gets its place in it, under the brief's own words.

**Zero in by asking, not by drawing everything.** When you see more than one good structure, find the question that decides between them. Put it in terms of what people do, with your guess:

> When the agent starts the day, is it "what needs me now", across all companies? Or "how is this one company doing"? I think the first, because speed is the point.

Ask about the one or two forks that change the most, then draw the version that fits the answer. Record the other as a decision: what it was, and why not now. It can always be drawn later.

Draw an alternative only when the user asks for one, or cannot answer without seeing it. Then draw just the part that differs, for the same goals, and tell them that the two maps are alternatives for the same thing. Never show more than two.

**Start each page with what people come for every day.** For each user type, ask what they deal with daily, and put that at the top, first of all on Home. What only happens sometimes, such as messages, exceptions and explanations, goes below it. More than about seven buttons on a page stand in groups, each under a heading that names what they are about. Two buttons that do nearly the same become one. A message that something worked stays where people see it right away.

**Start from what people expect.** Read [reference/conventions.md](../reference/conventions.md) and apply it without asking: every list has its item pages, every item leads back to its list, and related things link to each other. Depart from it only for a reason you can give.

With more than one user type, read [reference/growth.md](../reference/growth.md) first. It explains how to give each type what it needs without splitting the app into several.

In the map's first paragraph, say in one sentence what it bets on and what it gives up.

Be quick and rough. Each page is a title, which is the kind of page in the words of the brief ("Invoice", not "Invoice 2041, Jansen"), what it is, what is on it, and where you can go. Every page says in its text, not only in its title and links, which of the agreed things or people it is about. Mark a line as a table, list, form, graph, picture, text or message where that is what people come for on the page, so that who walks does not have to imagine it. No styling, no scripts, and no examples: see [reference/format.md](../reference/format.md). Start with the pages the goals need, and add others only when something requires them.

Run `gaps <map>` too: it shows who can open what, and which moments no page tells anyone about.

Run `prove <map>` as well. It presses every button in every order, and finds what nobody thinks of: a button that changes two things while one of them cannot change any more, or a thing that nobody can get going again. Each comes with the story that leads to it. Fix what is a mistake in the map. When the brief does not say what should happen, ask the user: tell them the story, with your guess.

Then write the intended journeys. Start each one where the person is when they think of it, usually Home or an email, and not on the page where it ends. End it on a page that says it is done. Run `check`. Fix what is under "To fix", put "To decide" to the user with your own guess, and leave "Good to know" unless something there surprises you. Change nothing only to empty the list, and say what you left on purpose and why. For each page that no journey passes, add the goal it serves, asking the user when it is new, or name the list or thing that needs it. Otherwise drop the page.

An idea parked in step 1 may have its turn now. Look at the list, and tell the user which ones you used.

**Done when** `check` shows no errors and you can say why anything left under "To fix" is right. Go to [5-improve.md](5-improve.md) before you show it.
