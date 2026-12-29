# File format

Plain HTML that opens in any browser without the tool. No styles, scripts, forms or pictures of your own: `walk` and `share` leave them out. A line can say that it is a form or a picture, see [below](#mapsnamepagehtml). Close your tags. Name maps and pages with letters, digits and hyphens, so that the files work on every computer.

## brief.html

`unmaze init` creates this with every part in place. The ids matter:

| Element | Holds |
|---|---|
| `<p id="purpose">` | One or two sentences |
| `<p id="system">` | The design system, and why |
| `<dl id="users">` | `<dt id="owner" data-icon="user">Owner</dt><dd>Who they are, how often they come</dd>`. The icon is optional: a name that `icons` found |
| `<ul id="requirements">` | `<li id="R1">` |
| `<ul id="capabilities">` | `<li id="C1" data-for="R1 R2">`, with the requirements it serves. Add `data-users` when only some user types use it |
| `<ul id="goals">` | `<li id="G1" data-users="owner partner" data-for="R1">`, in the user's words. List every user type that shares the goal. Add `data-start`, `data-done` and `data-needs`, so that it can be checked: see [5-improve.md](../steps/5-improve.md) |
| `<dl id="words">` | `<dt data-not="bill, receipt" data-icon="file-invoice">Invoice</dt><dd>What it means</dd>`. The meaning is shown wherever the word is used. The check finds titles, labels and text that use a `data-not` word. It knows a word only as a word of its own: "Toolbar" does not say "Tool". If the word for several is irregular, or your language writes words together, add those forms: `data-many="people"`. For a thing with pages of its own, add an id and what it belongs to: `<dt id="invoice" data-of="customer">`. "Belongs to" too vague? Name it, in the same order as `data-of`: `data-of="customer job" data-of-as="sent to, bills"`. When a thing is also a user type, the id is taken: write `<dt data-thing="customer">` instead, and give it its icon in one of the two places |
| `<ol data-life="loan">` | What happens to a thing: `<li id="returned" data-by="volunteer">Returned</li>` for each state, with who brings it about: user ids, `outside` or `time`. Goals and actions use these ids in `data-done` and `data-does`. Add `data-from` and `data-end` for the order: see [below](#the-order-of-a-life) |
| `<ul id="parked">` | Ideas for pages, features and looks that came up early, kept until their turn |
| `<ul id="fixed">` | Fixed points: the parts of the structure that new features fit into |
| `<ul id="later">` | What is likely to change: user types, features, scale |
| `<dl id="decisions">` | `<dt>What was decided</dt><dd>Why</dd>` |
| `<ul id="questions">` | Open questions |

A user type can be a kind of another: `<dt id="partner" data-is="owner">`. A partner can then open whatever an owner can, plus whatever is marked for partners. Use it for a subset that gets something extra, such as a plan, a trial group or a senior role.

While interviewing, keep `<meta name="unmaze:settled" content="why people things life jobs">` in the head, with only the steps the user has agreed to. Add `brief` when they agree to the whole.

Once a map is approved, add `<meta name="unmaze:accepted" content="map-name">` to the head.

### The order of a life

With the order told, `prove` can try everything that can happen:

```html
<ol data-life="loan">
  <li id="handed-out" data-by="volunteer">Handed out</li>
  <li id="overdue" data-by="time" data-from="handed-out">Overdue</li>
  <li id="returned" data-by="volunteer" data-from="handed-out overdue" data-end>Returned</li>
</ol>
```

- `data-from`: the states it can come from, in the same life. The first state always begins a life. Another state that can begin one too says `new`.
- `data-end`: it may stay like this forever. Without it, a state needs a way on.

A life with neither is not looked at.

## maps/&lt;name&gt;/&lt;page&gt;.html

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Invoice</title>
<meta name="unmaze:area" content="Invoices">
<meta name="unmaze:capabilities" content="C2 C3">
</head>
<body>
<nav class="global">
  <a href="index.html">Home</a>
  <a href="invoices.html">Invoices</a>
</nav>
<h1>Invoice</h1>
<p>One invoice: what it says, and whether it has been paid.</p>
<ul class="contains">
  <li>Status and amount due</li>
  <li data-as="table" data-has="Product, Number, Price">Lines and total</li>
  <li data-confirms="invoice-saved">Message after saving: the invoice is saved, and not sent yet</li>
</ul>
<h2>Where you can go</h2>
<ul>
  <li><a href="invoice-sent.html" data-kind="action" data-does="invoice-sent">Send invoice</a></li>
  <li><a href="customer.html">Customer of this invoice</a></li>
</ul>
</body>
</html>
```

All pages of a map sit in one folder, with no subfolders. The file name is the page's identity, so pick it well: links, journeys and feedback all refer to it.

**The title is the kind of page**, in the words of the brief: `Invoice`, not `Invoice 2041, Jansen`.

**Every page has the same three parts:** what it is, in one or two sentences; what is on it, at most six things; and where you can go. If it needs more, it may be two pages.

**Describe, never imitate.** No examples, names or numbers, and no text as the app would print it: next to an explanation nobody can tell which is which. Describe a message by when it appears: `Message after saving: ...`.

**Say what kind of thing a line is**, when somebody who walks would otherwise have to guess. Put `data-as` on the line, and Unmaze draws it, always in the same way. A line without it stays a line.

| `data-as` | Is | `data-has` |
|---|---|---|
| `table` | Things to compare, in columns | The columns, at most eight: `Member, Borrowed, Returned` |
| `list` | Things below each other | What each one says: `Tool, Due back` |
| `form` | What people fill in | The fields |
| `graph` | A picture of numbers | What is counted, and for each what: `Loans, Month`. Optional |
| `picture` | A photo, drawing or map | None |
| `text` | Something longer to read | None |
| `message` | What the app says after or about something | None |

Give the names in the words of the brief, and never a value: what stands in the cells is made up by Unmaze, as in "Member 1", so that nobody discusses it. Buttons and links are not a block. They stay under "Where you can go", and a form is sent by an action there. What somebody types in a form is not kept, and does not come back on the next page.

**Write for whoever is looking.** When a page serves several user types, mark each line that is for some of them, instead of starting it with "For agents:". The viewer then sees only their own page: `<li data-users="agent">Requests waiting for a decision</li>`. Do the same with a summary that differs, using one `<p>` for each.

**Mark what the goals depend on.** On any line or paragraph: `data-shows="stock"` when it tells people something a goal needs, and `data-confirms="invoice-sent"` when it tells them that an action worked. Mark only what the page really says.

**What counts as a page?** Anything the user can be *on*, with a decision to make there: a screen, a wizard step, a dialog with a choice in it. Not a tooltip or a sort order. Give a state its own page only when it leads somewhere else, such as an empty first-run list or a failed payment.

### Page settings

All optional, as `<meta name="unmaze:...">`:

| Name | Meaning |
|---|---|
| `area` | The part of the app it belongs to |
| `item` | This page shows one of these things: an id from the words |
| `collection` | This page lists these things: ids from the words |
| `capabilities` | Capability ids from the brief that live here |
| `users` | User ids who can open it. Leave out when everyone can |
| `entry` | People can arrive here from outside. The content says how: `email link` |
| `source` | In a survey: where this page is in the real system, as a file, address or screen name |
| `unsure` | In a survey: what you could not confirm |
| `end` | Leading nowhere is right here. The content says why |

### Links

The link text is the label people will click. It names the thing or page it goes to, in the brief's word, and says no more than is needed to choose:

- **One from a list:** `Open invoice`, not `Jansen, 3 days late`. Where only some are meant, say which: `Open invoice that is overdue`.
- **The same list, from a related thing:** name the relation, `Invoices of this customer`. It leads to the one Invoices page, which then shows only those.
- **A button names the thing too:** `Approve invoice`, not `Approve`.

On the `<a>`:

| Attribute | Meaning |
|---|---|
| `data-kind="action"` | Does something, then goes there: Save, Send |
| `data-kind="back"` | Goes back or cancels |
| `data-kind="redirect"` | Happens by itself |
| `data-does="invoice-sent"` | On an action: what has happened once they click it. A goal with the same word in `data-done` is then reached. When one click changes several things, name first what the button is about: `data-does="returned tool-free"` |
| `data-when="payment fails"` | Only under this condition |
| `data-users="owner"` | Only these user types see it. Works on any line of a page, not only on links |

With no `data-kind`, a link just goes somewhere. Those are checked for consistent naming: one label should always lead to one page.

Put links that are on every page in `<nav class="global">`, the same on each. The views leave those lines out, and Clicks marks the pages "in nav". When a user type gets an extra item, keep it in the nav of every page and mark it with `data-users`.

Links out of the app are full URLs.

### Slices

A map does not have to cover the whole system. In the head of `_journeys.html`, name the goals it covers: `<meta name="unmaze:goals" content="G2 G4">`. The check then ignores the rest of the brief. `index.html` is where people start within the slice.

Where the slice stops, use a stub: a page with a title, one sentence, and `<meta name="unmaze:end" content="outside this slice">`.

## maps/&lt;name&gt;/_journeys.html

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Journeys</title></head>
<body>
<h1>Hub</h1>
<p>Bets that people come to see what needs attention. Gives up guidance for first-time users.</p>
<section data-goal="G1">
  <h2>Send an invoice</h2>
  <ol>
    <li><a href="index.html">Home</a></li>
    <li><a href="invoice-new.html">New invoice</a></li>
    <li><a href="invoice-sent.html">Invoice sent</a></li>
  </ol>
</section>
</body>
</html>
```

The `<h1>` names the map and the first `<p>` says what it bets on. Each section is the path you intend for one goal, from where the user is when they think of it to where they are done. The last page says that it is done and that nothing is left to do. A journey of one page cannot be walked. There must be a link between each step and the next. A goal can have more than one section, for instance when a payment fails. If user types really need different paths, mark each section with `data-users`; the check asks whether that is needed.

## Versions

`keep` writes a version; never write or change one by hand. Its `unmaze.json` holds the `title` (the decision in full), `number`, `author`, `kept` (when), and ids that stay the same wherever the version goes: `app`, `id`, `from` (the version it was made from) and `after` (all versions before it, the first one first). A version that came in a zip also has `received`. Numbers are only for people: when two people go on from 003, both make a 004, and the one that comes in gets the next free number. `now/goes-on-from.json` holds the `app` and the version that the work goes on from; leave it alone. When a newer version takes the place of `now/`, pages it no longer has go to `now/gone/`; they are also in the version before. Line endings do not count as a change.

Between two versions a page or word is the same one as long as its id is. With the same id and another name it is renamed; with another id it is gone and new. So never give an old file name to a page that is about something else. Requirements, capabilities and page settings are not compared, except who can open a page and what it is about.
