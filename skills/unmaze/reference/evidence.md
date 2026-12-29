# What this is based on

What the tool measures, where the idea comes from, and how much to trust it. Most studies are from 1992 to 2010, with small groups looking for facts on websites. That they hold for apps with tasks and roles is an assumption.

## Used

| In the tool | Based on | How strong |
|---|---|---|
| Which link looks right for the goal (link test) | Information scent. How well a link matched the goal predicted what people clicked better than its position did ([Fu & Pirolli 2007](https://research.google.com/pubs/archive/25938.pdf), 74 people) | Good. Agents judging the match, instead of the original model, is our own step |
| Asking on every page how clear it is | Agents walking an app named only 3 of the 10 places where people got stuck. Asked to rate each screen, their doubts did match people's ([study](https://arxiv.org/abs/2512.03568)) | One study, 10 people. The figures were not independently checked by us |
| Links in random order, fresh agents each time | Most models favour certain positions when options are alike ([study](https://arxiv.org/abs/2509.25609)) | Tested on shopping, not on navigation |
| Compare versions, never predict success | Earlier simulated users could rank tasks from easy to hard, but were too far off on actual success ([Teo & John 2010](https://iccm-conference.neocities.org/2010/proceedings/papers/Teo.pdf); Fu & Pirolli) | Good for those models. We assume the same for agents |
| A goal is an end state, plus what must be known first | How agents are tested: [tau-bench](https://arxiv.org/abs/2406.12045), [WebArena](https://arxiv.org/abs/2307.13854) | Established there |
| Can the goal be reached, are there traps | Soundness of workflows ([Van der Aalst](https://www.vdaalst.com/publications/p628.pdf)) | A proof on the map, not about people |
| Does it say that it worked, does the link fit the goal | The questions of the [cognitive walkthrough](https://en.wikipedia.org/wiki/Cognitive_walkthrough) | An established method. The exact rules are ours |
| Look-alike and vague links | Common advice on information architecture ([Nielsen Norman Group](https://www.nngroup.com/articles/top-10-ia-mistakes/)) | Expert opinion, so only a warning |
| Small changes, tested one by one, with the user deciding | Improving sites with few changes ([Chen & Ryu](https://doi.org/10.1109/TKDE.2011.238)); in one agent-driven design loop, some areas got worse ([AUI](https://arxiv.org/abs/2511.15567)) | Reasoning from these. The loop itself has not been tested with people |
| Thinking aloud and workdays by agents | Our own, from use on one app. Agents found gaps that the goals had missed, and also wished for things that were already there | Weak. Not compared with people |

## Left out

- **An overall score.** It hides what is wrong and invites pleasing the number.
- **Compactness and stratum**, the classic measures of a link network. No known good or bad values, and they predicted success less well than the path people took ([Gwizdka & Spence 2007](https://eprints.rclis.org/13686/)).
- **Lostness.** Easy to calculate, but added little in the same study.
- **The three-click rule**, and any fixed limit on depth. Three levels were slower than two in a [well-known study](https://www.microsoft.com/en-us/research/publication/web-page-design-implications-memory-structure-scent-information-retrieval/), but that depends on how clear the labels are.
- **"A right first click means 87% success."** Often quoted; we could not trace it to a source we had read.
