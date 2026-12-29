# 2. From the ground up

Work up from the ground, one layer at a time: why, people, things, life, jobs. Each rests on the one below it. Do not talk about pages before all five are settled: they decide most of the pages, so a mistake here costs the most.

Write each layer into the brief as it is settled.

The aim is to understand the situation well enough to disagree with it. You are not collecting a feature list.

## One layer at a time

Settle them in this order.

| Layer | You settle | You ask, in plain words |
|---|---|---|
| 1. Why | the reason, in a sentence or two | "What goes wrong today?" |
| 2. People | two to four kinds of people, and who comes first | "Who will use this?" |
| 3. Things | three to seven things the app is about, and what belongs to what | "What would you want a list of?" |
| 4. Life | what happens to the main thing, from beginning to end | "And then what happens to it?" |
| 5. Jobs | what each person comes to do with those things | "What does the agent come here to get done?" |

**For each layer:**

1. Propose a short list, made from what you already heard. Correcting is easier than inventing.
2. Ask at most three questions, all about this layer. One is better.
3. Say back what is settled, in a few lines, and get a yes. Write it down, then start the next layer.

When they answer ahead, such as naming a page or a feature while you talk about people, note it, say that you will come back to it, and do so. When a later layer changes an earlier one, say so and settle that again.

If they already told you a lot, the layers are quick: one message each, mostly to confirm. Do not skip one because you think you know, and do not put two in one message.

**Use their words.** Never say entity, object, model, role, persona or user type to the user. Say people and things.

### 1. Why

- What goes wrong today, or takes too long? Tell me about the last time.
- What can people do once this exists that they cannot do now?
- What would make this a failure even if everything worked?

Settled when you can say in one sentence what gets better, and for whom.

### 2. People

- Who uses it? What does each come for, how often, and in the middle of what?
- Without whom would there be no reason to build it? That one comes first.
- What must someone never see or do?

Two kinds of people are different only if they come to do different things, or may see different things. A job title is not enough. Someone who only gets an email may not be a user at all.

> I think there are three kinds of people. **Customers** borrow a tool, now and then. **Volunteers** hand them out, every Saturday. **The coordinator** keeps the collection in order, weekly. Volunteers come first: if it is slow for them, nobody uses it. Who is missing, or should not be here?

Settled when each has a name, one line on why they come, and it is clear who comes first.

### 3. Things

The things are what the app keeps track of. Most pages follow from them: a list of them, and a page for each one. So a mistake here is the most expensive one.

- What would you want a list of?
- When you open one, what do you want to know about it?
- What belongs to what? Can there be more than one?
- What does each person call it? Where the names differ, which one wins?

It is a thing if you can point at one and say "this one", and there will be more of them. These are not things:

- **a state**: "overdue loans" are loans, with something to say about them
- **an action**: "approval" is something that happens to a request
- **a page**: "dashboard" shows things, but is not one
- **a detail**: a phone number belongs to a person. Unless people need a list of it, leave it there

> Then I think it is about three things. A **tool**, such as the red drill. A **loan**: one person borrowing one tool, from pick-up until it is back. A **member**, who can have several loans. A reservation would be a loan that has not started yet, not something separate. Does that sound right?

Try it on a real case: "Last Saturday Kim took the drill. Which of these is that?" If the case does not fit, a thing is missing or two are mixed up.

Settled when each has one name, one line on what it is, and what it belongs to. Show that as a short table, and get the yes on it:

> | Thing | What it is | Belongs to |
> |---|---|---|
> | Tool | something to borrow | |
> | Loan | one person borrowing one tool | a tool and a member |
> | Member | someone who may borrow | |

From here on these are the only words, for both of you. Another word for the same thing is a question to settle at once.

### 4. Life

Take the one or two things that change over time, and follow one from beginning to end. Most forgotten pages, waits and exceptions show up here.

- How does it begin? And then? How do you know it is finished?
- Who makes each step happen: a person, someone outside, or nobody?
- Who is waiting at that moment, and how do they hear that it moved on?
- What if it does not happen, or goes wrong? Can it be undone?

> A loan starts when a volunteer **hands out** the tool. Then it is **out**, for a week. It ends when a volunteer takes it **back**. It can also become **overdue**, by itself, or the tool comes back **broken**. When it is overdue, who does something about it?

Write it in the brief, one line for each state, with who brings it there. `data-by` holds user ids, or `outside` or `time`:

```html
<ol data-life="loan">
  <li id="handed-out" data-by="volunteer">Handed out</li>
  <li id="overdue" data-by="time">Overdue: the member gets an email after a week</li>
  <li id="returned" data-by="volunteer">Returned</li>
</ol>
```

Say what can come after what as well, with `data-from`, and `data-end` where it may stop: see [the order of a life](../reference/format.md#the-order-of-a-life). Take it from the answers. Where they do not tell, ask, and do not fill it in from what seems logical.

The goals and actions use the same words in `data-done` and `data-does`, so `check` can tell which states nobody brings about.

Settled when every state has someone or something that brings it about, and a way on. A thing that never changes, such as a product in a catalogue, has no life to settle.

### 5. Jobs

Put the people next to the things and ask what each comes to do. Phrase it as they would: "Hand out a tool", not "Loan management".

- What does this person sit down to get done? Which happens ten times a day, and which once a year?
- What has just happened when they start? What do they know at that moment?
- How do they know they are done?
- What must they have seen before they decide?

If someone has no job with any thing, they may not belong in the app. If nobody does anything with a thing, it may be a detail of another.

These become the goals: see [5-improve.md](5-improve.md) for how to make them checkable. A story the user tells is an example to test with until they say it is the goal. Keep it in the log: it does not become the text of a goal, the name of a map, or anything on a page.

## How to ask

- **Read first.** Look at the README, routes, data model and existing docs. Never ask what the project already answers; ask whether it is still true.
- **Bring a guess.** "I think the bookkeeper only reads, and never creates. Is that right?" is easier to answer than "What does the bookkeeper do?"
- **Ask for the last time, not the usual time.** "What did you do the last time a payment was late?" gets a true story. "How do you handle late payments?" gets a policy.
- **Follow the pain.** When they sigh, or say "well, it's complicated", stay there.
- **Push back** when a goal is vague, when two requirements conflict, when a feature has no user, or when "everyone" is the user.
- **Not known is an answer.** Write it down as a guess and go on. Do not ask it again in other words.
- **Details wait.** Who checks what, how long something is held, what an email says: ask when you draw the page it is about, and only if it changes the page.

## Look for what is missing

Run `gaps` and go through its questions yourself first. Most have an obvious answer. Take the two or three that do not to the user. An empty square may be fine; what counts is that someone looked at it.

Then run `prove`. It tries every order in which things can happen, and tells the shortest story of each that goes wrong. Take those to the user as a story, in the agreed words, and not as a list.

## Try it on real cases

Before drawing any page, tell two or three stories with only what is settled. Use real ones if they have them. Take a normal one, one that goes wrong, and one with the person who comes least often.

> Kim wants the drill on Saturday. It is out, and overdue since Tuesday. Kim does not know that. What happens?

At every sentence, ask yourself: who is this, which thing, which state, whose job? If you have no word for it, there is a gap. Name the layer it belongs to, settle it there, and tell the story again.

## Once the layers are settled

Ask these only where the answer would change the structure:

- **What is coming?** Which people or features within a year? What only for some: a plan, a trial, a region? What was added before and never quite fitted?
- **What is fixed?** An existing system, a law, a deadline, a habit people will not give up?
- **What should it feel like?** A design system, a style guide, an existing product?
- **What is tempting, but out of scope?**

## When there is no app yet

People describe an app they imagine, and imagination is generous. Bring it back to what happens:

- Who has this problem today, by name? Can we ask them?
- Take me through the last time it happened. What did they use, and where did it go wrong?
- What would they stop using once this exists?
- If it could do only one thing, which one? And would anyone still use it?
- What are you least sure of?

If they answer with a list of features, ask for each one who would miss it. If they want "something like" another product, ask which part of it, and what annoys them about it.

If the developer is also the user, say so in the brief: it is a good source, and a single one.

## When there is an app

The same layers, but you propose from what the app shows: its menus and lists tell you the things, and its permissions the people. Ask what is missing, what is there under two names, and what nobody uses. Then:

- Where do people get lost, and what do they ask support?
- What do people do outside the app because the app makes it hard?
- Which part works well and must not change?
- Which page is everyone afraid to touch?

**Gate:** each layer has its own yes. Add each to the brief when it has: `<meta name="unmaze:settled" content="why people things life jobs">`. List only what the user agreed to. `check` warns when there is a map and one of them is missing.
