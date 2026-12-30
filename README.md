![A tangled network, an arrow, and a tidy network](.github/logo.svg)

# Unmaze

An idea for an app arrives as a tangle: people, features, screens, worries and exceptions, all at once. Design it like that and the app becomes the maze.

Unmaze is a skill for coding agents that untangles the idea **before** anyone designs or builds. You pour everything out. The agent takes it apart and builds it back up with you: why, for whom, what it is about, what happens to it, what people come to do. Then it draws the app as bare linked pages that you can walk through in your browser. Designers call this the information architecture, the sitemap and the user flows.

It is the step before a visual design skill. First: what is it, for whom, and how do people get through it? Then: what does it look like?

## Install

Unmaze follows the open [Agent Skills](https://agentskills.io) format, so it works with any agent that reads it. It needs Node.js 18 or later, and nothing else: no packages, no account, no internet.

With the [skills installer](https://github.com/vercel-labs/skills), which puts it where your agent looks:

```sh
npx skills add xblaauw/unmaze
```

Or as a plugin, in Claude Code:

```
/plugin install unmaze --marketplace xblaauw/unmaze
```

Or by hand: copy the folder `skills/unmaze` into the folder where your agent looks for skills, for instance `.claude/skills/` for Claude Code or `.agents/skills/` for agents that share that folder.

## Use

Ask your agent for it, in your own words:

> Use unmaze. I want an app for our tool library: people borrow tools, volunteers hand them out on Saturday, and things go missing...

It also works on an app that exists: it draws the part you want to change as it is today, changes the drawing with you, and ends with a list of what to change in the app.

What you get is a folder `unmaze/` in your project, with a folder for each app, and in it a version for each decision you took: a short brief, one agreed word for each thing, and the approved map. The next step, a design skill or the build, starts from those.

## What it does

1. **Pour it out.** You tell everything, in any order.
2. **From the ground up.** Why, people, things, life, jobs: one at a time, each with its own yes.
3. **The brief.** Requirements, words with their icons, and goals that can be checked.
4. **The map.** The whole brief, as plain linked pages.
5. **Improve.** Agents who have never seen it try to find their way, and the weakest place is fixed. If you want, a few of them live through some workdays in it, and say what they miss.
6. **The walk.** You try it in the browser and leave notes.
7. **Align.** Each problem is fixed in the layer it comes from.
8. **Hand over.** To a design skill, then the build.

The hard part of all this is seeing what is *missing*. The tool that comes with the skill lays people, things and moments over each other and asks about the empty squares.

Step 5 works best when your agent can start subagents. Without them, the skill says that nobody new has tried the map, and goes on.

## Share it

Ask your agent to share the map. It makes one zip that you can send to anybody:

- **To look at:** unzip it and double-click `open-me.html`. It is the same dashboard that you see yourself: the graphs, every page, and goals to walk or to be shown the way of. No installation, no server, no internet. It also works on a phone. Whoever walks it can leave notes, open "Kept" at the top, copy, and paste the result in any chat or mail. Your agent knows which version it is about.
- **To go on with:** in an agent that has this skill, `/unmaze unmaze-tools-work-003-kim.zip`. It picks up where you were.

The zip also holds the graphs as pictures, in `images/`: clicks, network, groups and words, each whole and sharp enough to zoom in on. They are kept with the version they are of, and you can ask for them without sharing anything. Your own browser draws them and opens for a moment. Nothing is installed or sent.

There are three kinds of zip, and your agent asks which one you want:

- **Result:** one version: the brief and the maps, without what you said on the way there.
- **Work:** the same, with your idea and the log of the conversation. Those are in your own words, and can be left out.
- **Everything:** the whole folder of the app, with every version and its pictures, walk, test and conversation with your agent about it. Be careful who you share this with: it can hold sensitive or secret information.

Every decision is kept as a version, so you can send 003 today and 004 next week. If the other person changed nothing, they go on from 004 and hear what changed. If they did, your version is placed beside theirs, with your name, and they choose what to take over. Nothing is merged by itself.

A zip from somebody else is checked before anything is written: only the files that belong in it, and never over your own work. Scripts in its pages do not run when you walk it.

## What it does not do

It does not design how things look, choose technology or write app code. It is not meant for landing pages or tools with one screen. And agents who try a map are not people: they show where a map is unclear, never how many people will succeed. What it is based on, and how strong that is, is in [evidence.md](skills/unmaze/reference/evidence.md).

## Privacy

Everything stays on your computer. `walk` serves the map on localhost only, unless your agent names one other address where you open it, and writes your clicks and notes to `walks/` in the folder of the app, in `unmaze/`. Look at that folder before you publish a project. The page shows what is kept while you walk. In a shared file it stays in the browser of who walks, until they copy it themselves. Nothing is sent when you share: you get a file, and decide yourself who receives it.

## Development

```sh
node --test tests/unmaze.test.mjs
```

[CONTRIBUTING.md](CONTRIBUTING.md) says how to help, and [AGENTS.md](AGENTS.md) how the repo works. Report a security problem [privately](SECURITY.md).

## License

[MIT](LICENSE). The icons are from [Tabler Icons](https://tabler.io/icons), also [MIT](skills/unmaze/scripts/icons/LICENSE).
