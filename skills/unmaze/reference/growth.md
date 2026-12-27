# Staying congruent while growing

An app rarely becomes confusing in one step. A user type is added, then a feature for half of them, then an exception. Each time the quickest answer is a new page, a new menu item or a new variant. After ten of those, two people looking at the same thing no longer see the same app.

What keeps it together is one shared structure that every user type sees more or less of.

## Do not keep a copy

A map of every page would have to change with every release. Nobody does that for long, and a wrong map is worse than none. So keep only what is small, slow to change, and not visible in the system itself:

- who the user types are, and which goals each has
- the words
- the fixed points
- the decisions, with their reasons

That fits on a page or two however large the system gets, and it is what the brief holds. Everything else you look up in the real system when you need it: draw the slice, decide, build, and commit the drawing as a record. The next exercise draws its own. Consistency then comes from every slice being held to the same short brief, not from one enormous map.

If the brief itself grows past what someone reads in five minutes, it is recording screens instead of agreements. Cut it back.

## Principles

**1. Design around jobs, not features.** People come to get something done. A feature earns a place by making a job possible or shorter. If you cannot name the job, it has no place yet.

**2. One page, one job.** A page may serve several user types when they do the same job there. When it serves two jobs, it is two pages.

**3. The same thing in the same place.** An invoice is one page, whoever opens it. What differs is what they can do there. Two pages for one thing, one for each user type, will drift apart.

**4. The same job along the same path.** When two user types share a goal, they share its journey. Then people can help each other, and one improvement helps everyone. A different path needs a reason you would write down.

**5. Differ by leaving out.** Give a user type the shared structure minus what is not theirs. Leave out what they can never use; do not show it locked. Something they could get, for instance by upgrading, may be shown if it says how.

**But say when the picture is incomplete.** People do not know what they do not know. When someone sees a list, a total or a search result with things left out because of their rights, tell them so and who to ask, unless even that must stay secret. Otherwise two colleagues see two totals and trust neither.

**6. One vocabulary.** A thing has one name in every title, label and conversation. New user types bring their own words: choose one, and record the others as words not to use.

**7. A fixed skeleton.** Agree on the few things that do not move: what the app hangs from, what Home is for, what is in the nav. New features go into it. Changing the skeleton is allowed, but as a decision of its own and never as a side effect.

**8. Whoever did not ask should not notice.** After a change for one group, everyone else should find their goals exactly as they were. If they must pay something, know what and decide it is worth it.

## Where does it go?

Take the first that fits:

1. **On an existing page**, as something more it contains or a link it offers
2. **As a new page under an existing one**, reached from the thing it is about
3. **As a new page in an existing area**
4. **As a new item in the global nav**, only if it is a job of its own that people come in for
5. **As a separate app**, when the user type shares no things and no jobs with the others. A customer paying from an email is one: no nav, no Home

## A new user type

1. List their goals. Most are goals someone already has: add the user type to those.
2. Are they a kind of an existing type? Then use `data-is`, and mark only what they get on top.
3. Open the existing pages to them, and mark the links they should not see.
4. Only what is left needs new pages.
5. Where do they land? Home should answer "what needs my attention?" for whoever is looking. That is often one page with different contents, not a second Home.

If most of their goals are new, or most of the shared pages would be hidden from them, stop. They may need their own app, or you may have found two jobs where you thought there was one.

## A feature for some users only

A plan, a trial group and a region work the same way: make the subset a user type with `data-is`, and mark the feature for it. Then `check` finds links that lead the others to a closed door, and `compare` shows what the others notice.

Decide right away what happens when it ends. Either it opens up to everyone and the subset disappears from the brief, or it goes. Subsets that nobody cleans up are how one app becomes six.

## When people have more than one role

Someone can be owner and bookkeeper at once. Because the pages are shared, they see everything both can see, and nothing has to be switched. If you find yourself designing a role switcher, some page is probably split by role that should have been shared.

## Signs that it is coming apart

| Sign | Where you see it |
|---|---|
| One goal goes differently for two user types | `check`: goes one way for ... and another for ... |
| A link leads people to a page they may not open | `check`: is shown to ..., who cannot open ... |
| A page exists for someone who cannot get to it | `check`: no link they can see leads there |
| Two words for one thing | `check`: the agreed word is ... |
| A goal needs more clicks or choices after a change meant for others | `compare`: HARDER |
| The nav grows with every feature | `compare`: new in their nav |
| Two pages with nearly the same contents | You: read the titles and contents side by side |
| Nobody can say what a page is for | The user, on a walk |

When you see several at once, do not patch them one by one. Draw the slices they are in, and look at the fixed points again.
