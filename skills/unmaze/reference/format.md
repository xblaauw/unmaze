# File format

Plain HTML that opens in any browser without the tool. No styles, no scripts. Close your tags.

## brief.html

`unmaze init` creates this with every part in place. The ids matter:

| Element | Holds |
|---|---|
| `<p id="purpose">` | One or two sentences |
| `<p id="system">` | The design system, and why |
| `<dl id="users">` | `<dt id="owner">Owner</dt><dd>Who they are, how often they come</dd>` |
| `<ul id="requirements">` | `<li id="R1">` |
| `<ul id="capabilities">` | `<li id="C1" data-for="R1 R2">`, with the requirements it serves. Add `data-users` when only some user types use it |
| `<ul id="goals">` | `<li id="G1" data-users="owner partner" data-for="R1">`, in the user's words. List every user type that shares the goal. Add `data-start`, `data-done` and `data-needs`, so that it can be checked: see [5-improve.md](../steps/5-improve.md) |
| `<dl id="words">` | `<dt data-not="bill, receipt">Invoice</dt><dd>What it means</dd>`. The check finds titles and labels that use a `data-not` word. For a thing with pages of its own, add an id and what it belongs to: `<dt id="invoice" data-of="customer">`. When a thing is also a user type, the id is taken: write `<dt data-thing="customer">` instead |
| `<ol data-life="loan">` | What happens to a thing: `<li id="returned" data-by="volunteer">Returned</li>` for each state, with who brings it about: user ids, `outside` or `time`. Goals and actions use these ids in `data-done` and `data-does` |
| `<ul id="parked">` | Ideas for pages, features and looks that came up early, kept until their turn |
| `<ul id="fixed">` | Fixed points: the parts of the structure that new features fit into |
| `<ul id="later">` | What is likely to change: user types, features, scale |
| `<dl id="decisions">` | `<dt>What was decided</dt><dd>Why</dd>` |
| `<ul id="questions">` | Open questions |

A user type can be a kind of another: `<dt id="partner" data-is="owner">`. A partner can then open whatever an owner can, plus whatever is marked for partners. Use it for a subset that gets something extra, such as a plan, a trial group or a senior role.

While interviewing, keep `<meta name="unmaze:settled" content="why people things life jobs">` in the head, with only the steps the user has agreed to. Add `brief` when they agree to the whole.

Once a map is approved, add `<meta name="unmaze:accepted" content="map-name">` to the head.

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
  <li>Lines and total</li>
</ul>
<h2>Goes to</h2>
<ul>
  <li><a href="invoice-send.html" data-kind="action">Send</a></li>
  <li><a href="customer.html">Customer</a></li>
</ul>
</body>
</html>
```

All pages of a map sit in one folder, with no subfolders. The file name is the page's identity, so pick it well: links, journeys and feedback all refer to it.

**The title is the kind of page**, in the words of the brief: `Invoice`, not `Invoice 2041, Jansen`. The diagram shows titles. An example belongs inside the page.

**Keep it short.** One or two sentences, at most six things it contains, and its links. If it needs more, it may be two pages.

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

The link text is the label people will click. It has to make sense to someone who knows nothing about the map. On a list, name one believable example and why it is there, not the kind of thing:

- not `A request`, but `Anna, running shoes, waiting 3 days`
- not `A product`, but `Running shoes`

Otherwise people cannot tell it from `All requests` and `Requests` next to it. One example per list is enough. The diagram leaves it out: a line to a page with `unmaze:item` shows the title of that page instead.

On the `<a>`:

| Attribute | Meaning |
|---|---|
| `data-kind="action"` | Does something, then goes there: Save, Send |
| `data-kind="back"` | Goes back or cancels |
| `data-kind="redirect"` | Happens by itself |
| `data-does="invoice-sent"` | On an action: what has happened once they click it. A goal with the same word in `data-done` is then reached |
| `data-when="payment fails"` | Only under this condition |
| `data-users="owner"` | Only these user types see it. Works on any line of a page, not only on links |

With no `data-kind`, a link just goes somewhere. Those are checked for consistent naming: one label should always lead to one page.

Put links that are on every page in `<nav class="global">`, the same on each. The diagram marks those pages "in nav" instead of drawing every line. When a user type gets an extra item, keep it in the nav of every page and mark it with `data-users`.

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
    <li><a href="invoice-send.html">Send invoice</a></li>
  </ol>
</section>
</body>
</html>
```

The `<h1>` names the map and the first `<p>` says what it bets on. Each section is the path you intend for one goal, from where the user is when they think of it to where they are done. A journey of one page cannot be walked. There must be a link between each step and the next. A goal can have more than one section, for instance when a payment fails. If user types really need different paths, mark each section with `data-users`; the check asks whether that is needed.
