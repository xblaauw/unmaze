# Surveying an existing system

The aim is a rough, honest skeleton of one slice, quickly. It is a snapshot for this exercise, not documentation. You draw it from the system every time and never start from an old one, because an old one is wrong in places nobody can point to.

## 1. Find a way in

Any of these works, in this order of preference. Combine them where you can.

1. **The running system.** Open it and click through the goals, as each user type if you have a way to sign in. This shows what people really get. Do not submit, delete, pay or send anything on a system with real data; stop at the button and note what it says it does.
2. **The code.** Whatever the technology, look for four things: what screens there are, what leads from one to another, who may see what, and the words on the buttons.
3. **Screenshots, manuals or recordings.**
4. **The user**, telling you what they click.

Code shows everything that is possible, including what nobody can reach. The running system shows only what you happened to see. Where they disagree, trust the running system and mention the difference.

## 2. Pick the slice

Take the goals in question and follow each one from where the person starts to where they are done. Add what they can step off to on the way, one step deep. Stop there with a stub.

For a large system, first list the user types and main areas in a few lines, let the user choose, and survey only that. Do not start by listing every screen.

## 3. Draw what is there

- One page per thing a person can be on, whatever the code calls it. One component may be three pages, and three files may be one.
- Use the real titles and labels, letter for letter. Inconsistent names are what you are looking for. Do not tidy them up. Only where the app shows the name of one thing, write which thing it is: `Open loan`.
- Keep dead ends, duplicates and odd detours.
- Mark who can see each page and link, as far as you can tell.
- Say on each page where you found it, with `<meta name="unmaze:source" content="...">`: a file, an address or a screen name. This is how the changes find their way back.
- Say what you could not confirm, with `<meta name="unmaze:unsure" content="...">`. Never fill a gap with what would make sense.

Large slices can be split by goal and surveyed in parallel, if you agree on the file names first.

## 4. Check it with someone who knows

Run `check`. Then tell the user what you covered, what you left out, and what you are unsure of, and let them walk it. The question at this point is only "is this how it is?", not "is this good?". People will tell you what is missing within minutes.
