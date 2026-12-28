// One html file with the whole map in it, to click through on a phone. Everything is inside, and nothing is fetched. An app on a phone may show a
// file from a chat without running scripts: then it is one long page, with links from place to place.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { access } from './analyse.mjs';
import { drawIcon, wordOfLink, wordOfPage } from './icons.mjs';
import { clean, nonce, policy } from './safe.mjs';
import { pageNumber } from './story.mjs';
import { fill } from './speak.mjs';
import { esc } from './views.mjs';
import { agreedWords } from './words.mjs';
import { COLORS } from '../ui/media.mjs';

const ui = (name) => readFileSync(new URL(`../ui/${name}`, import.meta.url), 'utf8');
const list = (s) => (s ?? '').split(/[\s,]+/).filter(Boolean);
const text = (n) => (typeof n === 'string' ? n : n.children.map(text).join(''));

export function phonePage(unmaze, map, story) {
  const { brief } = unmaze, { say } = story, agreed = agreedWords(brief), open = access(brief), several = brief.users.length > 1;
  // Fixed words are English in a language they do not exist in. In one that is written from the right they keep their own direction.
  const fixed = (s) => (story.rtl ? `<bdi>${esc(s)}</bdi>` : esc(s));
  const wordOf = (name) => agreed.find((w) => w.word === name), icon = (name, size = 22) => drawIcon(wordOf(name), { beside: name, size });
  const at = (id) => `p${pageNumber(map, id)}`;
  /** Who may see this, as numbers of people. Nothing when everyone may. */
  const who = (users) => { const ids = brief.users.flatMap((u, i) => (open(users, u.id) ? [i] : [])); return several && ids.length < brief.users.length ? ids : null; };
  const names = (ids) => ids.map((i) => brief.users[i].name).join(', ');
  const forWhom = (ids, tell = true) => (ids ? ` data-for="${ids.join(' ')}"${tell ? ` data-who="${esc(names(ids))}"` : ''}` : '');
  const labels = (ids) => ids.map((i) => `<span class="who who-${i % COLORS.length}">${esc(brief.users[i].name)}</span>`).join('');

  const pageBody = (p) => {
    let menu = '';
    const { html } = clean(readFileSync(join(unmaze.dir, 'maps', map.name, p.id), 'utf8'), (n, inside) => {
      delete n.attrs.id; delete n.attrs.for; // these would clash with those of the other pages
      const ids = who(list(n.attrs['data-users']));
      if (n.tag === 'nav' && list(n.attrs.class).includes('global')) { menu ||= `<details class="menu"><summary>${fixed(say.menu)}</summary>${inside}</details>`; return ''; }
      if (n.tag === 'h1') return '';
      if (n.tag !== 'a') { if (ids) { n.attrs['data-for'] = ids.join(' '); n.attrs['data-who'] = names(ids); } return null; }
      const label = text(n).replace(/\s+/g, ' ').trim(), to = (n.attrs.href ?? '').trim().replace(/[?#].*$/, '').replace(/^\.\//, '') || p.id, when = n.attrs['data-when'];
      const more = when ? ` <small>(${esc(when)})</small>` : '';
      if (!map.pages.some((x) => x.id === to)) return `<span class="nowhere"${forWhom(ids)}>${esc(label)}${more}</span>`;
      const kind = n.attrs['data-kind'] === 'action' ? 'action' : 'go';
      return `<a class="${kind}" href="#${at(to)}" data-label="${esc(label)}"${forWhom(ids, false)}>${drawIcon(wordOfLink({ to, label, kind: n.attrs['data-kind'] || 'go' }, map, agreed), { beside: label, size: 20 })}<span>${ids ? `<i class="for">${esc(names(ids))}</i>` : ''}${esc(label)}${more}</span></a>`;
    });
    return `${html}${menu}`;
  };

  const steps = (g, i) => `<ol class="path">${g.steps.map((s, k) => `<li><a href="#p${s.at}" data-path="${i}" data-step="${k}">${esc(s.title)}</a>${s.then ? `<small>${fixed(fill(say.tap, { x: s.then }))}</small>` : ''}${g.steps[k + 1]?.by ? `<small>${fixed(fill(say.tap, { x: g.steps[k + 1].by }))}</small>` : ''}</li>`).join('')}</ol>`;
  const goal = (g, i) => `<li class="card">${several ? labels(g.people) : ''}<h3>${esc(g.text)}</h3>${g.start ? `<p class="soft">${esc(g.start)}</p>` : ''}<details><summary>${fixed(say.open)}</summary>${steps(g, i)}</details></li>`;
  const word = (w) => `<div class="named">${icon(w.word)}<div><dt><strong>${esc(w.word)}</strong></dt><dd>${esc(w.meaning)}${w.of.length ? `<br><small>${esc(w.of.map((o) => `${o.as} ${o.word}`).join(' · '))}</small>` : ''}</dd></div></div>`;
  const start = `<section id="start"><p class="soft">${fixed(say.sketch)}${story.by ? ` · ${esc(story.by)}` : ''}</p><h1>${esc(story.app)}</h1><p>${esc(story.purpose)}</p><p class="soft">${fixed(say.note)}</p>
${story.people.length ? `<h2>${fixed(say.whom)}</h2>${story.people.map((p) => `<div class="named">${icon(p.name)}<p><strong>${esc(p.name)}</strong><br>${esc(p.about)}</p></div>`).join('')}` : ''}
${story.goals.length ? `<h2>${fixed(say.goals)}</h2><p class="soft">${fixed(say.path)}</p><ul>${story.goals.map(goal).join('')}</ul>` : ''}${story.undrawn.length ? `<h2>${fixed(say.undrawn)}</h2><ul>${story.undrawn.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
${story.words.length ? `<h2>${fixed(say.words)}</h2><p class="soft">${fixed(say.one)}</p><dl>${story.words.map(word).join('')}</dl>` : ''}
<h2>${fixed(say.allPages)}</h2><div class="list">${story.parts.map((g) => `<details><summary>${icon(g.name, 20)}${esc(g.name)} <small>${fixed(fill(say.pages, { n: g.pages.length }))}</small></summary>${g.pages.map((p) => `<a href="#p${p.at}">${esc(p.title)}</a>`).join('')}</details>`).join('')}</div></section>`;

  const pages = map.pages.map((p) => { const ids = who(p.users); return `<section id="${at(p.id)}"${forWhom(ids, false)}><h1>${drawIcon(wordOfPage(p, agreed), { beside: p.title, size: 26 })} ${esc(p.title)}</h1>${ids?.length ? `<p class="soft">${fixed(fill(say.only, { x: names(ids) }))}</p>` : ''}<div class="body">${pageBody(p)}</div><p><a href="#start">${fixed(say.start)}</a></p></section>`; });
  // Who is looking works without scripts too: a choice, and one rule for each person.
  const picks = several ? ['', ...brief.users.map((_, i) => i)] : [];
  const styles = [...COLORS.map((c, i) => `.who-${i}{background:${c}}`), ...picks.map((i) => `#as-${i === '' ? 'all' : i}:checked~.top label[for="as-${i === '' ? 'all' : i}"]{background:var(--main);color:var(--on);border-color:var(--main)}`),
    ...picks.filter((i) => i !== '').map((i) => `#as-${i}:checked~main [data-for]:not([data-for~="${i}"]){display:none}#as-${i}:checked~main [data-who]::before,#as-${i}:checked~main .for{display:none}`)].join('\n');
  const paths = story.goals.map((g) => ({ who: g.people, steps: g.steps.map((s) => ({ to: `p${s.at}`, title: s.title, by: s.by, then: s.then })) }));
  const state = { say: { app: story.app, tap: say.tap, next: say.next, back: say.back, done: say.done }, paths };
  return `<!doctype html><html lang="${esc(story.lang)}"${story.rtl ? ' dir="rtl"' : ''}><head><meta charset="utf-8">${policy.replace("connect-src 'self'; ", '')}<meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(story.app)}</title><link rel="icon" href="data:,"><style nonce="${nonce}">${ui('phone.css')}${styles}</style></head><body>
${picks.map((i) => `<input class="pick" type="radio" name="as" id="as-${i === '' ? 'all' : i}" value="${i}"${i === '' ? ' checked' : ''}>`).join('')}
<header class="top"><a href="#start">${fixed(say.start)}</a>${picks.map((i) => `<label for="as-${i === '' ? 'all' : i}">${i === '' ? fixed(say.all) : `${icon(brief.users[i].name, 18)}${esc(brief.users[i].name)}`}</label>`).join('')}</header>
<main>${[start, ...pages].join('\n')}</main>
<div class="guide" hidden><div><p aria-live="polite" dir="auto"></p><button type="button" class="plain" data-stop>${fixed(say.stop)}</button><button type="button" data-next>${fixed(say.next)}</button></div></div>
<script nonce="${nonce}">window.UNMAZE=${JSON.stringify(state).replace(/</g, '\\u003c')}</script><script nonce="${nonce}">${ui('phone.js')}</script></body></html>`;
}
