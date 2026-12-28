# What people already expect

These hold in nearly every app people use, whatever its design system. Apply them without being asked, and mention only the exceptions. The chosen design system may say more; where it differs from this page, follow the system.

## Things have a list and a page

For every kind of thing the app is about:

- **A collection page** lists them: Products. It is named in the plural.
- **An item page** shows one: Product. It is named in the singular.
- The list leads to the item, and the item leads back to the list.
- **One list per thing.** From every related thing people come to the same list, showing only what belongs there: "Tools of this owner". Not a second list page.

People work in this rhythm: overview, one item, back to the overview, next item. Where the overview is missing, they feel lost, even if every link works.

- **A status is not a thing.** "Stalled requests" is the Requests list with a filter, and "stalled" is something a Request page says. It leads to the same Request page as everything else.
- **A queue is a list too.** If people handle items one after another, the queue still shows what is in it, and each item can still be opened from its list.
- **Even a list of one.** Someone with a single loan still looks for "My loans", and will have two one day. If someone can only ever have one, such as their own company, skip the list and say so.

## Related things link to each other

If a loan belongs to a tool and a member, the Loan page links to both. The Tool page leads to its loans, and so does the Member page, for those who may see them. Wherever the name of a thing appears, it leads to the page of that thing.

## Getting around

- **Home** answers "what needs me now?" and leads to it. It is where people land when they come back.
- **The global nav** holds Home and the few main collections, and stays the same on every page.
- **Up is not back.** Up goes to the list an item belongs to. Back goes to where the person was. Provide up; the browser or device provides back.
- **An email or notification** leads straight to the item it is about, and from there people can go up like anyone else.

## Making and changing

- Making a new one starts at the list. It may start from a related thing too.
- After making it, people land on the thing they made, or on a page that says what happens now.
- **Say that it worked.** After every action, the page people land on says what just happened and what comes next. Describe that line on the page: "Message after approving: the invoice is approved, and when it is paid". Without it people wonder, go back, or do it twice.
- **Say when it is finished.** At the end of a goal, the page says that it is done and nothing is left to do. If choices are still open, it says how many.
- Changing happens at the item, and returns to it.
- Deleting is confirmed, or can be undone, and returns to the list.
- Cancelling returns to where it started.

## The states people forget

- **Empty:** the first time, every list is empty. Say what will be here and how to start.
- **Waiting:** when someone else has to act, or something has to arrive, say who, how long, and how they will hear. People should not be able to walk on as if it had already happened: put the condition on the link, with `data-when`.
- **Gone wrong:** declined, sold out, failed, expired. Each needs a way on.
- **Not allowed or not found:** a way back to something they can open.

Mention these on the page they belong to. Give one a page of its own only when it leads somewhere different.

## Around the edges

Signing in and out, a forgotten password, a profile, settings, and help. Every app with accounts has them. Mention once that they are assumed, and draw them only when something about them is unusual.

## Telling the check

Give each thing an id in the brief's words, with what it belongs to:

`<dt id="loan" data-of="tool member">Loan</dt>`

When the thing is also a user type, such as a member, use `data-thing="member"` in place of the id.

Then mark the pages: `<meta name="unmaze:collection" content="loan">` on the list and `<meta name="unmaze:item" content="loan">` on the item page. A page can be both, such as a Tool page that lists its loans. The check then finds missing lists, missing ways back and missing links between related things, for each user type.
