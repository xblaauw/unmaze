// Which finding is a mistake, which is a question for the user, and which is only good to know.

export const GROUPS = { fix: 'To fix', decide: 'To decide', know: 'Good to know' };

const minor = (f) => (f.level === 'info' ? 'know' : 'fix');

/** Every rule: its group, and the line above its findings when there are several. */
export const RULES = {
  // The brief
  'no-brief': ['fix', 'There is no brief'],
  'no-purpose': ['fix', 'The brief has no purpose'],
  'no-id': ['fix', 'Without an id nothing can refer to it'],
  'duplicate-id': ['fix', 'An id is used more than once'],
  'unknown-thing': ['fix', 'A thing is not in the brief'],
  'unknown-user': ['fix', 'A user type is not in the brief'],
  'unknown-state': ['fix', 'A state comes after one that is not in that life'],
  'unknown-requirement': ['fix', 'A requirement is not in the brief'],
  'unknown-capability': ['fix', 'A capability is not in the brief'],
  'unknown-goal': ['fix', 'A goal is not in the brief'],
  'unknown-relation': ['fix', 'What a word belongs to is not in the brief'],
  'unknown-icon': ['fix', 'An icon is not in the set'],
  'same-icon': ['fix', 'Different words have the same icon'],
  'gives-away': ['fix', 'Say the situation of a goal as someone would who has never seen the app'],
  'not-settled': ['decide', 'What is not agreed yet?'],
  'nobody-does': ['decide', 'Something happens to a thing, but by whom or what?'],
  'orphan-capability': ['decide', 'A capability serves no requirement: is it needed, and for what?'],
  'unmet-requirement': ['decide', 'A requirement has no capability: what should people be able to do for it?'],
  'no-goal': ['decide', 'No goal exercises a requirement: who does what for it?'],
  'idle-user': ['decide', 'A user type has no goal: what do they come to do?'],
  'no-finish': ['decide', 'A goal does not say when it is reached: when is somebody done?'],
  'no-system': ['decide', 'Which design system will it be?'],
  'no-icon': ['know', 'Words without an icon'],
  // Pages and links
  'no-start': ['fix', 'There is no page to start on'],
  'broken-link': ['fix', 'A link goes to a page that does not exist'],
  'no-label': ['fix', 'A link has no text'],
  'no-summary': ['fix', 'A page has no summary'],
  block: ['fix', 'A block cannot be drawn as it is written'],
  unreachable: ['fix', 'Nothing leads to a page'],
  'dead-end': ['fix', 'A page leads nowhere'],
  'one-way': ['fix', 'There is no way back to the start'],
  'locked-link': ['fix', 'A link leads people to a page they cannot open'],
  'cut-off': ['fix', 'A page is for someone who cannot get to it'],
  'no-item': ['fix', 'A thing is listed, but no page shows a single one'],
  'no-collection': ['fix', 'A thing has a page, but no page lists them'],
  'not-listed': ['fix', 'The list does not lead to the page of the thing'],
  'no-way-up': ['fix', 'There is no link back to the list'],
  'no-relation': ['fix', 'A page does not link to what its thing belongs to'],
  'same-title': ['fix', 'Pages have the same title'],
  'nav-drift': ['fix', 'The global nav is not the same everywhere'],
  'label-drift': ['fix', 'One link text leads to different pages'],
  'vague-label': ['fix', 'A link does not say where it goes'],
  'two-doors': [minor, 'Two links on one page lead to the same page'],
  'look-alike': [minor, 'Links look alike but lead to different pages'],
  unsure: ['decide', 'Not confirmed: is this right?'],
  'unused-thing': ['decide', 'Where do they belong, or are they not needed?'],
  'unplaced-capability': ['decide', 'A capability is not on any page: where does it belong, or is it not needed?'],
  'off-journey': ['decide', 'Which goal needs these pages, or can they go?'],
  'no-relation-back': ['know', 'A page does not lead to what belongs to its thing'],
  'many-names': ['know', 'A page is linked under several names'],
  'big-map': ['know', 'The map is big'],
  'unused-links': ['know', 'Links that no journey uses'],
  // The agreed words
  'title-word': ['fix', 'The title does not say the agreed word'],
  'link-word': ['fix', 'Links do not say the agreed word'],
  'button-word': ['fix', 'Say on the button what it is done to, in an agreed word'],
  'text-word': ['fix', 'The text of a page has none of the agreed words'],
  'wrong-word': ['fix', 'Another word is used than the agreed one'],
  example: ['fix', 'Describe what is there instead of giving an example'],
  // Goals and journeys
  'no-journey': ['fix', 'A goal has no journey'],
  'empty-journey': ['fix', 'A journey has no steps'],
  'no-walk': ['fix', 'A journey starts on its last page'],
  'journey-page': ['fix', 'A journey uses a page that does not exist'],
  'journey-access': ['fix', 'A journey uses a page its people cannot open'],
  'journey-gap': ['fix', 'A journey misses a link'],
  'goal-undoable': ['fix', 'Nothing does what a goal needs'],
  'goal-blocked': ['fix', 'A goal cannot be reached'],
  'never-shown': ['fix', 'No page shows what a goal needs'],
  'blind-decision': ['fix', 'People can decide without having seen what matters: show it there'],
  'no-confirmation': ['fix', 'A page does not say that it worked'],
  'conditional-only': ['decide', 'A goal only works under a condition: what do they see when it is not so?'],
  'split-path': ['decide', 'A goal goes differently for different people: is that needed?'],
  shortcut: [(f) => (f.much ? 'decide' : 'know'), 'A goal can be reached in fewer clicks than intended'],
  'state-not-on-map': [(f) => (f.part ? 'know' : 'decide'), 'Nobody can bring a thing to a next state: where does that happen?'],
  'mid-start': ['know', 'A journey starts where people do not arrive'],
  'other-ways': ['know', 'There are other ways to a goal'],
};

export function withGroup(f) {
  const group = RULES[f.rule][0];
  return { ...f, group: typeof group === 'function' ? group(f) : group };
}

/** Per group its points: the findings of one rule are one point, however many places it has. */
export function points(findings) {
  return Object.entries(GROUPS).map(([id, title]) => {
    const rules = new Map();
    for (const f of findings.filter((x) => x.group === id)) rules.set(f.rule, [...(rules.get(f.rule) ?? []), f]);
    return { id, title, points: [...rules].map(([rule, found]) => {
      if (found.length === 1) return { level: found[0].level, line: found[0].message, places: [] };
      const line = RULES[rule][1], end = `: ${line.split(': ').pop()}`.toLowerCase();
      // What the line says already is not said again at every place.
      const said = (m) => { const at = m.toLowerCase().indexOf(end); return at < 0 ? m : m.slice(0, at) + m.slice(at + end.length); };
      return { level: found[0].level, line, places: found.map((f) => said(f.message)) };
    }) };
  });
}
