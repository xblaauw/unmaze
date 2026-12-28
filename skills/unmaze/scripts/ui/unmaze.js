// Runs in the overview and on every page. Records where the user goes and what they say.
(() => {
  const C = window.UNMAZE;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  // To a browser every file of a shared zip can be a site of its own. So who is looking, and the goal they walk, travel along in the address.
  let [view, carried] = location.hash.slice(1).split('&s=');
  let carry = {};
  if (C.shared && carried) try { carry = JSON.parse(decodeURIComponent(carried)) ?? {}; } catch { /* then start afresh */ }
  const hash = (v) => (Object.keys(carry).length ? `#${v}&s=${encodeURIComponent(JSON.stringify(carry))}` : v && `#${v}`);
  const mark = () => { try { history.replaceState(null, '', hash(view) || '#'); } catch { /* the address then stays as it was */ } };
  const travel = (to) => (C.shared ? to.replace(/#.*$/, '') + hash('') : to);
  if (C.shared) for (const type of ['click', 'auxclick']) {
    addEventListener(type, (e) => {
      const a = e.target.closest?.('a[href]'), to = a?.getAttribute('href');
      if (to && !/^(#|[a-z][\w+.-]*:)/i.test(to)) a.setAttribute('href', travel(to));
    }, true);
  }
  const travels = (k) => C.shared && (k === 'as' || k === 'walk');
  const store = {
    get(k) { if (travels(k)) return carry[k] ?? null; try { return JSON.parse(sessionStorage.getItem(`unmaze-${k}`)); } catch { return null; } },
    set(k, v) {
      if (travels(k)) { if (v == null) delete carry[k]; else carry[k] = v; mark(); return; }
      try { if (v == null) sessionStorage.removeItem(`unmaze-${k}`); else sessionStorage.setItem(`unmaze-${k}`, JSON.stringify(v)); } catch { /* then only for this page */ }
    },
  };
  // How someone likes to look at a map outlives the tab.
  const liked = {
    get(k) { try { return localStorage.getItem(`unmaze-${k}`); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(`unmaze-${k}`, v); } catch { /* then only for now */ } },
  };
  const tab = store.get('tab') ?? Math.random().toString(36).slice(2, 8);
  store.set('tab', tab);
  const post = async (event) => {
    if (C.shared) return; // nobody is listening, and the pages say so
    const res = await fetch('/_unmaze/event', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...event, tab }) });
    if (!res.ok) throw new Error(await res.text());
  };
  const quietly = (event) => post(event).catch(() => {}); // a missed click must not get in the way
  const pageUrl = (page) => C.at.pages + encodeURIComponent(page);

  // Explanations open on hover, focus or tap, and stay inside the window.
  const explain = (h) => {
    const button = $('button', h), tip = $('[role=tooltip]', h);
    let timer, told = false;
    const hide = () => { clearTimeout(timer); h.classList.remove('open'); };
    const show = () => {
      h.classList.add('open');
      const at = button.getBoundingClientRect(), box = tip.getBoundingClientRect();
      tip.style.left = `${Math.max(8, Math.min(at.left, innerWidth - box.width - 8))}px`;
      tip.style.top = `${at.bottom + 6 + box.height > innerHeight ? Math.max(8, at.top - box.height - 6) : at.bottom + 6}px`;
      // What people have to look up is worth knowing; passing over it is not.
      clearTimeout(timer);
      if (!told) timer = setTimeout(() => { told = true; quietly({ type: 'look', map: C.map, page: C.page ?? undefined, what: `read the explanation of ${button.dataset.word ?? button.getAttribute('aria-label').replace('Explain: ', '')}` }); }, 800);
    };
    h.addEventListener('mouseenter', show);
    h.addEventListener('mouseleave', hide);
    button.addEventListener('focus', show);
    button.addEventListener('blur', hide);
    button.addEventListener('click', show);
    addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
    addEventListener('scroll', hide, { passive: true });
  };
  $$('.hint').forEach(explain);

  // The agreed words, with their meaning: marked once in the text of the page, and on hover for links.
  function markWords() {
    if (!C.words?.length) return;
    const any = () => new RegExp(C.words.map((w) => `(${w.pattern})`).join('|'), 'giu');
    const wordOf = (m) => C.words[m.slice(1, C.words.length + 1).findIndex((x) => x != null)];
    $$('body a[href]').filter((a) => !a.closest('.unmaze-bar, .unmaze-foot')).forEach((a) => {
      const about = new Set([...a.textContent.matchAll(any())].map(wordOf));
      if (about.size && !a.title) a.title = [...about].map((w) => `${w.word}: ${w.about}`).join('\n');
    });
    const texts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('a, button, nav, script, style, [hidden], .unmaze-bar, .unmaze-foot')) texts.push(walker.currentNode);
    const told = new Set();
    for (let node of texts) {
      let gone = 0; // the part of this text that comes before the marks made so far
      for (const m of [...node.data.matchAll(any())]) {
        const w = wordOf(m);
        if (told.has(w)) continue;
        told.add(w);
        const word = node.splitText(m.index - gone);
        node = word.splitText(m[0].length);
        gone = m.index + m[0].length;
        const mark = document.createElement('span'), button = document.createElement('button'), tip = document.createElement('span');
        mark.className = 'hint word';
        button.type = 'button';
        button.dataset.word = w.word;
        tip.id = `word-${told.size}`;
        tip.setAttribute('role', 'tooltip');
        tip.textContent = `${w.word}: ${w.about}`;
        button.setAttribute('aria-describedby', tip.id);
        word.replaceWith(mark);
        if (!mark.closest('h1')) button.innerHTML = w.icon; // a title has its own
        button.append(word);
        mark.append(button, tip);
        explain(mark);
      }
    }
  }

  function onPage() {
    const output = $('.unmaze-bar output');
    const walk = () => { const w = store.get('walk'); return w && w.map === C.map ? w : null; };
    // Links in page order, before the header's own: the same order the parser counts in.
    const links = $$('body a[href]').filter((a) => !a.closest('.unmaze-bar, .unmaze-foot'));
    const as = () => { const id = store.get('as'); return C.people[id] ? id : null; };
    const showAs = () => {
      const id = as();
      links.forEach((a, i) => { (a.closest('li') ?? a).hidden = !!id && C.hidden[id].includes(i); });
      // Text meant for others goes too, so each person reads only their own page.
      $$('[data-users]:not(a)').forEach((n) => { n.hidden = !!id && !n.dataset.users.split(/[\s,]+/).some((u) => C.kinds[id].includes(u)); });
      $('#unmaze-as').innerHTML = !id ? '' : C.pages[C.page].includes(id) ? `As ${C.named[id]}` : `${C.named[id]} cannot open this page`;
    };
    const showWalk = () => {
      showAs();
      const w = walk();
      $('#unmaze-walk').hidden = !w;
      if (w) $('#unmaze-walk strong').textContent = `Goal: ${w.title}`;
      $('#unmaze-situation').textContent = w?.situation ?? '';
    };
    const visit = (back) => {
      const via = store.get('via');
      store.set('via', null);
      quietly({ type: 'visit', map: C.map, page: C.page, walk: walk()?.id, via: via?.label, from: via?.from, back });
    };
    showWalk();
    $$('h1').find((h) => !h.closest('.unmaze-bar, .unmaze-foot'))?.insertAdjacentHTML('afterbegin', C.icons.title);
    links.forEach((a, i) => a.insertAdjacentHTML('afterbegin', C.icons.links[i] ?? ''));
    markWords();
    visit(performance.getEntriesByType('navigation')[0]?.type === 'back_forward');
    addEventListener('pageshow', (e) => { if (e.persisted) { showWalk(); visit(true); } });

    document.addEventListener('click', (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a || a.closest('.unmaze-bar')) return;
      const label = a.textContent.trim();
      if (a.hasAttribute('data-unmaze')) { store.set('via', { from: C.page, label: '(comes from)' }); return; }
      const href = a.getAttribute('href').trim();
      const external = /^([a-z][\w+.-]*:|\/\/)/i.test(href);
      const to = external ? href : href.replace(/^\.\//, '').replace(/[?#].*$/, '');
      if (external || (to && !C.pages[to]) || (to && as() && !C.pages[to].includes(as()))) {
        e.preventDefault(); // nothing in the map to show: note it and stay
        quietly({ type: 'follow', map: C.map, page: C.page, to, via: label, walk: walk()?.id });
        output.textContent = external ? `"${label}" leaves the app.` : C.pages[to] ? `${C.people[as()]} cannot open that page.` : `"${label}" has no page yet.`;
      } else store.set('via', { from: C.page, label });
    });

    $('#unmaze-note')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('#unmaze-text');
      const text = input.value.trim();
      if (!text) { output.textContent = 'Type something first.'; input.focus(); return; }
      const w = walk();
      try {
        await post({ type: 'note', kind: e.submitter?.value || 'note', text, map: C.map, page: C.page, walk: w?.id, goal: w?.goal });
        input.value = '';
        output.textContent = 'Saved.';
      } catch { output.textContent = 'Not saved: Unmaze is not running.'; }
    });

    $$('#unmaze-walk [data-end]').forEach((b) => b.addEventListener('click', async () => {
      const w = walk();
      try {
        await post({ type: 'walk-end', walk: w.id, map: w.map, goal: w.goal, page: C.page, outcome: b.dataset.end });
      } catch { output.textContent = 'Not saved: Unmaze is not running.'; return; }
      store.set('walk', null);
      location.href = travel(C.at.overview);
    }));
  }

  function onOverview() {
    const V = C.compare; // several versions of the map in one drawing, of which one is shown
    let shown = V?.last, lit = new Set();
    const look = (what) => quietly({ type: 'look', map: C.map, what });
    // Start as the person who comes first: text for several people at once is hard to read. '' is a choice for everyone.
    if (store.get('as') == null && C.first) store.set('as', C.first);
    if (V) look('looked at what changed');
    else quietly({ type: 'overview', map: C.map, as: store.get('as') || undefined });
    addEventListener('pageshow', (e) => { if (e.persisted && !V) { quietly({ type: 'overview', map: C.map, back: true }); showPending(); } });

    // Few people say when they are done, so ask when they come back.
    const pending = $('#unmaze-pending');
    const showPending = () => {
      const w = store.get('walk');
      pending.hidden = !w;
      if (w) $('strong', pending).textContent = w.title;
    };
    if (pending) showPending();
    if (pending) $$('button', pending).forEach((b) => b.addEventListener('click', () => {
      const w = store.get('walk');
      if (w) quietly({ type: 'walk-end', walk: w.id, map: w.map, goal: w.goal, outcome: b.dataset.end });
      store.set('walk', null);
      showPending();
    }));
    $$('details').forEach((d) => d.addEventListener('toggle', () => { if (d.open) look(`opened "${$('summary', d).textContent.trim()}"`); }));

    const root = $('#views');
    const pick = $('#as');
    const mine = (list) => !pick?.value || list.includes(pick.value);
    const links = C.links.map((l, i) => ({ ...l, i }));
    const esc = (s) => { const el = document.createElement('i'); el.textContent = s; return el.innerHTML; };
    const nodes = $$('.node', root), edges = $$('.edge', root), boxes = $$('.box', root);
    const has = (box, id) => box.dataset.pages?.split(' ').includes(id);
    const home = (id) => boxes.find((b) => has(b, id));
    // The links behind a line of Groups or Network, where the menu has lines of its own. The first one says which way is forth.
    const behindLine = ({ dataset: { links: list, from, to }, classList }) => (list ? list.split(' ').map((i) => links[i])
      : links.filter((l) => l.global === classList.contains('global') && ((l.from === from && l.to === to) || (l.from === to && l.to === from))));
    const isIn = (where, v) => !where || where.includes(v);
    const there = (l) => isIn(l.in, shown);
    const goesForth = (line, l) => (line.dataset.links ? home(l.from) === home(behindLine(line)[0].from) : l.from === line.dataset.from);

    const showAs = () => {
      $$('[data-for]', root).forEach((n) => n.classList.toggle('shut', !mine(n.dataset.for.split(' '))));
      $$('.flow', root).forEach((f) => {
        const n = f.dataset.links.split(' ').filter((i) => mine(C.links[i].for) && there(C.links[i])).length;
        f.classList.toggle('none', !n);
        if ($('text', f)) $('text', f).textContent = n;
        else $('path:not(.reach)', f).setAttribute('stroke-width', Math.min(9, 0.6 + n * 0.7));
      });
      // An arrowhead is there when this person has a link that way. Without it, the line goes on up to the block.
      $$('.flow, .edge[data-both]', root).forEach((x) => {
        const line = $('path:not(.reach)', x), own = behindLine(x).filter((l) => mine(l.for) && (there(l) || lit.has(l.i)));
        if (!line) return;
        const gone = (end, forth) => {
          const has = own.some((l) => goesForth(x, l) === forth);
          line.style[end === 'marker-end' ? 'markerEnd' : 'markerStart'] = has ? '' : 'none';
          return !has && line.hasAttribute(end);
        };
        const d = (line.dataset.d ??= line.getAttribute('d')), at = d.match(/-?[\d.]+/g).map(Number), n = at.length;
        const head = +$('marker', x.closest('svg')).getAttribute('markerWidth');
        const on = (i, j) => { const by = head / (Math.hypot(at[i] - at[j], at[i + 1] - at[j + 1]) || 1); return `${at[i] + (at[i] - at[j]) * by} ${at[i + 1] + (at[i + 1] - at[j + 1]) * by}`; };
        line.setAttribute('d', `${gone('marker-start', false) ? `M${on(0, 2)}L${d.slice(1)}` : d}${gone('marker-end', true) ? `L${on(n - 2, n - 4)}` : ''}`);
      });
      $$('.count', root).forEach((t) => { t.textContent = t.closest('.box').dataset.pages.split(' ').filter((id) => mine(C.pages[id].for)).length; });
    };
    if (pick) {
      const wanted = store.get('as');
      if ([...pick.options].some((o) => o.value === wanted)) pick.value = wanted;
      pick.addEventListener('change', () => { store.set('as', pick.value); showAs(); again(); look(`looked as ${pick.selectedOptions[0].textContent}`); });
    }

    // The path of a goal, the same in every view.
    let traced = null;
    const clear = () => {
      root.classList.remove('tracing');
      $$('.on', root).forEach((n) => n.classList.remove('on'));
      $$('.step', root).forEach((n) => { n.textContent = ''; });
      $$('.said', root).forEach((g) => g.replaceChildren());
    };
    const trace = (path) => {
      clear();
      if (!path) return;
      root.classList.add('tracing');
      $$('.way', root).forEach((w) => w.classList.toggle('on', w.dataset.way === path.join('|')));
      path.forEach((id, i) => {
        for (const node of nodes.filter((n) => n.dataset.page === id)) {
          const step = $('.step', node);
          if (!step) continue;
          node.classList.add('on');
          step.textContent += `${step.textContent ? ', ' : ''}${i + 1}`;
        }
        boxes.filter((b) => has(b, id)).forEach((b) => b.classList.add('on'));
        const next = path[i + 1];
        const leads = (x) => ('both' in x.dataset ? behindLine(x).some((l) => l.from === id && l.to === next) : x.dataset.from === id && x.dataset.to === next)
          || x.dataset.links?.split(' ').some((l) => C.links[l].from === id && C.links[l].to === next);
        edges.filter(leads).forEach((x) => x.classList.add('on'));
      });
    };

    // What is behind a page, a box or an arrow. It stays until something else is chosen.
    const behind = $('#behind');
    let chosen = null;
    const chip = (id) => C.pages[id].chip;
    const rows = (list, both) => `<ul>${list.map((l) => `<li>${both || both == null ? chip(l.from) : ''}<span class="via">${esc(l.label)}</span>${both || both === false ? chip(l.to) : ''}</li>`).join('')}</ul>`;
    const block = (title, list, both) => (list.length ? `<div><h4>${title} (${list.length})</h4>${rows(list, both)}</div>` : '');
    const say = (title, body) => {
      behind.innerHTML = `<button type="button" class="shut-it" aria-label="Close">×</button><h3>${title}</h3>${body}`;
      behind.hidden = false;
      $('.shut-it', behind).addEventListener('click', () => choose(null));
    };
    const usable = () => links.filter((l) => !l.global && mine(l.for));
    const choose = (what) => {
      chosen = what;
      $$('.chosen', root).forEach((n) => n.classList.remove('chosen'));
      behind.hidden = !what;
      if (!what) root.style.removeProperty('--behind');
      if (!what) { trace(traced); return; }
      what.el.classList.add('chosen');
      light(what);
      if (what.page) {
        const p = C.pages[what.page];
        say(esc(p.title), `<p>${esc(p.about)} <a href="${pageUrl(what.page)}">Open this page</a> <button type="button" id="to-focus">Put it in Focus</button></p><div class="sides">${block('Leads here', usable().filter((l) => l.to === what.page), null)}${block('Leads to', usable().filter((l) => l.from === what.page), false)}</div>`);
        $('#to-focus').addEventListener('click', () => { focusOn(what.page); show('focus', true); });
      } else if (what.box) {
        const inside = what.box.dataset.pages.split(' ');
        const [from, to] = [(l) => inside.includes(l.from), (l) => inside.includes(l.to)];
        say(esc(what.box.dataset.name), `<div class="way">${inside.filter((id) => mine(C.pages[id].for)).map(chip).join(' ')}</div><div class="sides">${block('Leads here', usable().filter((l) => to(l) && !from(l)), true)}${block('Leads to', usable().filter((l) => from(l) && !to(l)), true)}${block('Between these pages', usable().filter((l) => from(l) && to(l)), true)}</div>`);
      } else {
        const seen = behindLine(what.line).filter((l) => mine(l.for)), forth = (l) => goesForth(what.line, l);
        const [one, two] = what.line.dataset.ends?.split('|') ?? [C.pages[what.line.dataset.from].title, C.pages[what.line.dataset.to].title];
        say(`${esc(one)} and ${esc(two)}`, `<div class="sides">${block(`To ${esc(two)}`, seen.filter(forth), true)}${block(`To ${esc(one)}`, seen.filter((l) => !forth(l)), true)}</div>`);
      }
      showAs();
      root.style.setProperty('--behind', `${behind.offsetHeight}px`);
      const [low, top] = [what.el.getBoundingClientRect().bottom, behind.getBoundingClientRect().top];
      if (low > top) scrollBy({ top: low - top + 24 });
    };

    /** Lights up what belongs to a page, a box or a line, and writes the texts of the links beside it. */
    const light = ({ el, page, box, line }) => {
      clear();
      const view = el.closest('svg');
      const own = $$('.edge', view);
      if (line) { own.filter((x) => x === line || (line.dataset.links && x.dataset.links === line.dataset.links)).forEach((x) => x.classList.add('on')); return; }
      const word = el.dataset.word;
      const touches = (x) => (word ? x.dataset.word === word || x.dataset.of === word
        : box ? x.dataset.links.split(' ').some((i) => has(box, C.links[i].from) || has(box, C.links[i].to))
          : 'both' in x.dataset ? [x.dataset.from, x.dataset.to].includes(page) && (!x.classList.contains('global') || root.classList.contains('show-global'))
            : x.dataset.from === page);
      const lit = own.filter((x) => touches(x) && !x.classList.contains('shut'));
      lit.forEach((x) => x.classList.add('on'));
      if (view.dataset.view !== 'network') return;
      root.classList.add('tracing');
      el.classList.add('on');
      const ends = new Set(lit.flatMap((x) => [x.dataset.from, x.dataset.to]));
      ends.delete(page);
      for (const node of $$('.node', view).filter((n) => ends.has(n.dataset.page))) {
        node.classList.add('on');
        if (view.classList.contains('small') || node.classList.contains('shut')) continue;
        const text = (list, arrow) => { if (!list.length) return []; const all = [...new Set(list.map((l) => l.label))].filter((x) => x !== C.pages[list[0].to].title); return all.length ? [`${arrow} ${all.join(' / ')}`] : []; };
        const id = node.dataset.page, r = $('rect', node);
        const seen = lit.flatMap(behindLine).filter((l) => mine(l.for));
        const said = [...text(seen.filter((l) => l.from === page && l.to === id), '→'), ...text(seen.filter((l) => l.from === id && l.to === page), '←')];
        said.forEach((line, i) => {
          const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
          t.setAttribute('x', +r.getAttribute('x') + 2);
          t.setAttribute('y', +r.getAttribute('y') + +r.getAttribute('height') + 13 + i * 13);
          t.textContent = line.length > 30 ? `${line.slice(0, 29).trimEnd()}…` : line;
          $('.said', view).append(t);
        });
      }
    };
    const rest = () => { if (chosen) light(chosen); else trace(traced); };
    const near = (el, what) => {
      if (V) return;
      for (const on of ['mouseenter', 'focus']) el.addEventListener(on, () => light(what));
      for (const off of ['mouseleave', 'blur']) el.addEventListener(off, rest);
    };
    const click = (el, what) => {
      if (V) return;
      el.addEventListener('click', (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        choose(what);
      });
      if (el.tagName !== 'a') el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(what); } });
    };
    $$('svg .node:not(.row)', root).forEach((n) => {
      const what = { el: n, page: n.dataset.page };
      near(n, what);
      if (n.closest('[data-view=network]')) click(n, what);
    });
    $$('[data-view=groups] .box', root).forEach((b) => { near(b, { el: b, box: b }); click(b, { el: b, box: b }); });
    $$('[data-view=words] .box', root).forEach((b) => near(b, { el: b }));
    $$('.flow, .edge[data-both]', root).forEach((x) => { near(x, { el: x, line: x }); click(x, { el: x, line: x }); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && chosen) choose(null); });

    // The name of a tile that only has an icon.
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.hidden = true;
    root.append(tip);
    const name = (e) => {
      const el = root.classList.contains('icons-only') && e.target.closest?.('[data-tip]');
      tip.hidden = !el;
      if (!el) return;
      tip.textContent = el.dataset.tip;
      const at = el.getBoundingClientRect(), box = tip.getBoundingClientRect();
      tip.style.left = `${Math.max(8, Math.min(at.left, innerWidth - box.width - 8))}px`;
      tip.style.top = `${at.top - box.height - 6 < 0 ? at.bottom + 6 : at.top - box.height - 6}px`;
    };
    for (const type of ['mouseover', 'focusin']) root.addEventListener(type, name);
    for (const type of ['mouseleave', 'focusout']) root.addEventListener(type, () => { tip.hidden = true; });
    addEventListener('scroll', () => { tip.hidden = true; }, { passive: true, capture: true });

    // Focus: one page in the middle, and a way back to where you were.
    let trail = (store.get('trail') ?? []).filter((id) => C.pages[id]);
    if (!trail.length) trail = [C.pages['index.html'] ? 'index.html' : Object.keys(C.pages)[0]];
    const focusOn = (id) => { trail = [...trail, id].slice(-12); drawFocus(); };
    const drawFocus = () => {
      if (V) return;
      store.set('trail', trail);
      const id = trail[trail.length - 1], p = C.pages[id];
      const order = { go: 0, action: 1, redirect: 2, back: 3 };
      const joined = (list, end) => [...new Set(list.map((l) => l[end]))].map((other) => ({ other, list: list.filter((l) => l[end] === other) })).sort((a, b) => order[a.list[0].kind] - order[b.list[0].kind]);
      const side = (list, end, menu) => (list.length ? `<ul>${joined(list, end).map(({ other, list: ls }) => {
        const via = `<span class="via${ls.every((l) => l.kind === 'back') ? ' back' : ''}">${esc([...new Set(ls.map((l) => l.label))].join(' / '))}</span>`;
        return `<li>${end === 'from' ? chip(other) + via : via + chip(other)}</li>`;
      }).join('')}</ul>` : menu ? '' : '<p>Nothing.</p>');
      const menu = Object.keys(C.pages).filter((x) => C.pages[x].nav && x !== id && mine(C.pages[x].for));
      $('#view-focus .map').innerHTML = `<p class="trail"><button type="button"${trail.length > 1 ? '' : ' disabled'}>← Back</button> ${trail.slice(-6, -1).map((x) => esc(C.pages[x].title)).join(' → ')}</p>
<div class="focus"><section><h3>Leads here</h3>${p.nav ? '<p>Every page, by the global nav.</p>' : ''}${side(usable().filter((l) => l.to === id), 'from', p.nav)}</section>
<div class="middle">${p.chip}<p>${esc(p.about)}</p>${mine(p.for) ? '' : `<p><strong>${esc(pick.selectedOptions[0].textContent)} cannot open this page.</strong></p>`}<p><a href="${pageUrl(id)}">Open this page</a></p></div>
<section><h3>From here</h3>${side(usable().filter((l) => l.from === id), 'to', menu.length)}${menu.length ? `<p>By the global nav:</p><div class="way">${menu.map(chip).join(' ')}</div>` : ''}</section></div>`;
      $('.trail button').addEventListener('click', () => { trail.pop(); drawFocus(); });
      $$('.focus a.node').forEach((a) => a.addEventListener('click', (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || a.dataset.page === id) return;
        e.preventDefault();
        focusOn(a.dataset.page);
        $('.middle a.node').focus({ preventScroll: true });
      }));
    };
    const again = () => { drawFocus(); if (chosen) choose(chosen); };

    // A drawing takes the width there is, as long as it can be read. After that it scrolls inside its frame.
    const SMALLEST = V ? 0.6 : 0.75; // to compare, the whole picture counts more than each word in it
    const slide = document.createElement('input');
    Object.assign(slide, { type: 'range', className: 'slide', min: 0, tabIndex: -1 });
    slide.setAttribute('aria-hidden', 'true'); // the frame itself scrolls with the arrow keys
    slide.addEventListener('input', () => { slide.previousElementSibling.scrollLeft = slide.value; });
    $$('.map', root).forEach((map) => map.addEventListener('scroll', () => { if (map.nextElementSibling === slide) slide.value = map.scrollLeft; }, { passive: true }));
    let scale = 1;
    const sizes = {}; // per view, '' is Fit
    const fit = () => {
      const map = $(`#view-${root.dataset.view} .map`), drawings = map ? $$(':scope > svg', map) : [];
      const drawing = drawings.find((s) => s.getClientRects().length);
      if (!drawing) return;
      const own = Number(sizes[root.dataset.view] ??= liked.get(`zoom-${root.dataset.view}`) ?? ''), { paddingLeft, paddingRight } = getComputedStyle(map);
      const room = map.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
      const middle = (map.scrollLeft + map.clientWidth / 2) / map.scrollWidth;
      scale = own || Math.max(SMALLEST, Math.min(1, room / drawing.viewBox.baseVal.width));
      drawing.style.width = `${drawing.viewBox.baseVal.width * scale}px`;
      drawing.style.height = `${drawing.viewBox.baseVal.height * scale}px`;
      const beyond = map.scrollWidth - map.clientWidth, wide = beyond > 1;
      map.classList.toggle('wide', wide);
      for (const [k, v] of Object.entries({ tabindex: 0, role: 'region', 'aria-label': 'The drawing, scrolls sideways' })) if (wide) map.setAttribute(k, v); else map.removeAttribute(k);
      if (wide) map.after(slide); else slide.remove();
      map.scrollLeft = middle * map.scrollWidth - map.clientWidth / 2;
      slide.max = beyond;
      slide.value = map.scrollLeft;
      slide.style.setProperty('--thumb', `${Math.max(40, map.clientWidth ** 2 / map.scrollWidth)}px`);
      $('.zoom output', root).textContent = `${Math.round(scale * 100)}%`;
      $('[data-zoom=fit]', root).setAttribute('aria-pressed', String(!own));
    };
    $$('[data-zoom]', root).forEach((b) => b.addEventListener('click', () => {
      const by = Number(b.dataset.zoom); // to the next ten percent
      const to = by > 0 ? Math.floor(scale * 10 + 1.01) : Math.ceil(scale * 10 - 1.01);
      sizes[root.dataset.view] = by ? Math.max(3, Math.min(20, to)) / 10 : '';
      liked.set(`zoom-${root.dataset.view}`, sizes[root.dataset.view]);
      fit();
    }));
    addEventListener('resize', fit);

    // One view at a time.
    const tabs = $$('[role=tab]', root);
    let moved = null;
    const show = (wanted, asked) => {
      const tab = tabs.find((t) => t.id === `tab-${wanted}`) ?? tabs[0];
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      root.dataset.view = tab.id.slice(4);
      fit();
      // On a small screen, begin where people do.
      const start = $$(`[data-view=${root.dataset.view}] [data-page="index.html"]`, root).find((n) => n.closest('svg')?.getClientRects().length), map = start?.closest('.map');
      if (map) map.scrollLeft += start.getBoundingClientRect().left - map.getBoundingClientRect().left - map.clientWidth / 3;
      choose(null);
      if (V) { moved?.(asked); return; }
      if (!asked) return;
      liked.set('view', root.dataset.view);
      view = root.dataset.view;
      mark();
      look(`looked at the view ${$('strong', tab).textContent}`);
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(t.id.slice(4), true));
      t.addEventListener('keydown', (e) => {
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to == null) return;
        e.preventDefault();
        const next = tabs[(to + tabs.length) % tabs.length];
        next.focus();
        show(next.id.slice(4), true);
      });
    });
    /** One change at a time: its parts light up, the rest is grey. Without a choice there are no colours. */
    function comparing() {
      const items = $$('[data-change]');
      const asked = new URLSearchParams(location.hash.slice(1));
      let at = -1, part = null, side = 'now';
      const change = () => V.changes[at] ?? { from: 0, to: V.last, parts: [] };
      const parts = () => (part == null ? change().parts : [change().parts[part]]);
      const drawing = () => $$(`[data-view=${root.dataset.view}]`, root).find((s) => s.getClientRects().length);
      const address = () => {
        const a = new URLSearchParams({ view: root.dataset.view, at: side });
        if (at >= 0) a.set('change', at + 1);
        if (part != null) a.set('part', part + 1);
        view = String(a);
        mark();
      };
      const away = (el) => {
        const { page, word, of, state, links: list, from } = el.dataset, gone = (where) => !isIn(where, shown);
        if (list || from) return !behindLine(el).some(there);
        if (state) return gone(V.in.state[state]);
        if (of) return gone(V.in.relation[`${word} > ${of}`]);
        return word ? gone(V.in.word[word]) : page ? gone(V.in.page[page]) : el.dataset.pages.split(' ').every((id) => gone(V.in.page[id]));
      };
      const all = [...nodes, ...edges, ...boxes, ...$$('.state', root)];
      const paint = () => {
        const { from, to } = change();
        shown = side === 'was' ? from : to;
        root.classList.toggle('picked', at >= 0);
        const rank = ['changed', 'gone', 'new'], kinds = new Map();
        const give = (el, kind) => { if (rank.indexOf(kind) > rank.indexOf(kinds.get(el))) kinds.set(el, kind); };
        const near = new Set(), pages = parts().filter((p) => p.on.from);
        lit = new Set(links.filter((l) => !l.global && pages.some(({ on, kind }) => on.from === l.from && on.to === l.to && (isIn(l.in, from) || isIn(l.in, to)) && (kind === 'changed' || !isIn(l.in, from) || !isIn(l.in, to)))).map((l) => l.i));
        for (const { kind, on } of parts()) {
          if (on.page) nodes.filter((n) => n.dataset.page === on.page).forEach((n) => give(n, kind));
          if (on.of) edges.filter((x) => x.dataset.word === on.word && x.dataset.of === on.of).forEach((x) => { give(x, kind); boxes.filter((b) => [on.word, on.of].includes(b.dataset.word)).forEach((b) => near.add(b)); });
          else if (on.word) boxes.filter((b) => b.dataset.word === on.word).forEach((b) => give(b, kind));
          if (on.state) $$('.state', root).filter((s) => s.dataset.state === on.state).forEach((s) => give(s, kind));
          if (on.from) nodes.filter((n) => [on.from, on.to].includes(n.dataset.page) && !n.closest('[data-view=words]')).forEach((n) => near.add(n));
        }
        for (const x of edges.filter((e) => !e.dataset.word)) {
          const own = behindLine(x).filter((l) => isIn(l.in, from) || isIn(l.in, to)), hit = own.filter((l) => lit.has(l.i));
          if (hit.length) give(x, own.every((l) => !isIn(l.in, from)) ? 'new' : own.every((l) => !isIn(l.in, to)) ? 'gone' : 'changed');
        }
        for (const el of [...kinds.keys(), ...near]) { const box = el.parentElement.closest('.box'); if (box) near.add(box); }
        $$('.badge', root).forEach((b) => b.remove());
        for (const el of all) {
          const kind = kinds.get(el);
          el.classList.remove('new', 'gone', 'changed');
          if (kind) el.classList.add(kind);
          el.classList.toggle('lit', !!kind);
          el.classList.toggle('near', near.has(el));
          el.classList.toggle('away', !!away(el) && !(kind === 'gone' && side === 'now'));
        }
        $$('[data-in]', root).forEach((n) => n.classList.toggle('away', !n.dataset.in.split(' ').includes(String(shown))));
        showAs();
        const svg = drawing(), visible = [...kinds].filter(([el]) => svg?.contains(el) && !el.classList.contains('away') && el.getClientRects().length);
        for (const [el, kind] of visible) {
          const rect = $(':scope > rect', el), line = $('path:not(.reach)', el), row = $('text', el);
          let x, y;
          if (rect) [x, y] = [+rect.getAttribute('x'), +rect.getAttribute('y')];
          else if (el.matches('.row, .state')) [x, y] = [+row.getAttribute('x') - 11, +row.getAttribute('y') - 4];
          else if (line) ({ x, y } = line.getPointAtLength(line.getTotalLength() * (row ? 0.2 : 0.5))); // not on the words of a line
          else continue;
          const b = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          b.setAttribute('class', 'badge');
          b.innerHTML = `<circle cx="${x}" cy="${y}" r="${rect ? 9 : 7}"/><text x="${x}" y="${y + 4.5}" text-anchor="middle">${{ new: '+', gone: '−', changed: '~' }[kind]}</text>`;
          el.append(b);
        }
        // How much of it each view shows, so that nobody looks for it in the wrong one.
        tabs.forEach((t) => {
          const panel = document.getElementById(t.getAttribute('aria-controls')), n = [...kinds.keys()].filter((el) => el.closest('.full') && panel.contains(el)).length;
          t.classList.toggle('empty', at >= 0 && !n);
          let c = $('.lit-here', t);
          if (!c) { c = document.createElement('em'); c.className = 'lit-here'; $('strong', t).append(c); }
          c.textContent = at < 0 ? '' : n ? `${n} ${n === 1 ? 'part' : 'parts'}` : 'nothing';
        });
        return visible.map(([el]) => el);
      };
      /** Brings what lights up into sight. */
      const reveal = (els) => {
        const map = drawing()?.closest('.map');
        if (!map || !els.length) return;
        const frame = map.getBoundingClientRect(), all4 = els.map((el) => el.getBoundingClientRect());
        for (const [low, high, size, key] of [['left', 'right', 'width', 'scrollLeft'], ['top', 'bottom', 'height', 'scrollTop']]) {
          const [from, to] = [Math.min(...all4.map((b) => b[low])), Math.max(...all4.map((b) => b[high]))];
          map[key] += to - from > frame[size] - 40 ? from - frame[low] - 20 : (from + to) / 2 - (frame[low] + frame[high]) / 2;
        }
      };
      const flip = (to) => {
        side = to;
        $$('[data-side]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.side === side)));
        paint();
        address();
      };
      moved = (asked2) => { const els = paint(); if (asked2) reveal(els); address(); };
      const go = (to, wanted = null, one = null) => {
        at = to;
        part = one;
        items.forEach((li, i) => {
          li.classList.toggle('current', i === at);
          $('.pick', li).setAttribute('aria-expanded', String(i === at));
          $('.parts', li).hidden = i !== at;
          $$('[data-part]', li).forEach((b) => b.setAttribute('aria-pressed', String(i === at && +b.dataset.part === part)));
        });
        const steps = $('.steps span');
        if (steps) steps.textContent = at < 0 ? `${items.length} in all` : `${at + 1} of ${items.length}`;
        if (items[at]) $('.pick', items[at]).scrollIntoView({ block: items[at].offsetHeight > 400 ? 'start' : 'nearest' });
        show(wanted ?? V.changes[at]?.view ?? root.dataset.view ?? 'network');
        reveal(paint());
      };
      const said = store.get('judged') ?? {};
      items.forEach((li, i) => {
        const { title, version } = V.changes[i], key = `${C.map} ${version} ${title}`, input = $('input', li), output = $('output', li);
        const showSaid = () => {
          const s = said[key];
          $$('[data-verdict]', li).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.verdict === s?.verdict)));
          $('.said-so', li).textContent = s ? [{ yes: 'Yes', no: 'No' }[s.verdict], s.text && `“${s.text}”`].filter(Boolean).join(': ') : '';
        };
        input.value = said[key]?.text ?? '';
        showSaid();
        const judge = async (verdict) => {
          const now = { verdict: verdict ?? '', text: input.value.trim() };
          try { await post({ type: 'judge', map: C.map, version, change: title, ...now }); } catch { output.textContent = 'Not saved: Unmaze is not running.'; return; }
          said[key] = now;
          store.set('judged', said);
          output.textContent = 'Saved.';
          showSaid();
        };
        $('.pick', li).addEventListener('click', () => go(i === at ? -1 : i));
        $$('[data-verdict]', li).forEach((b) => b.addEventListener('click', () => judge(said[key]?.verdict === b.dataset.verdict ? '' : b.dataset.verdict)));
        input.addEventListener('change', () => judge(said[key]?.verdict));
        $$('[data-part]', li).forEach((b) => b.addEventListener('click', () => {
          const one = part === +b.dataset.part ? null : +b.dataset.part, { on } = V.changes[i].parts[+b.dataset.part];
          go(i, one == null || on.word || on.state ? null : on.page || on.from ? (root.dataset.view === 'words' ? 'network' : root.dataset.view) : root.dataset.view, one);
        }));
      });
      const step = (by) => go(at < 0 ? (by > 0 ? 0 : items.length - 1) : (at + by + items.length) % items.length);
      $$('[data-go]').forEach((b) => b.addEventListener('click', () => step(+b.dataset.go)));
      $$('[data-side]', root).forEach((b) => b.addEventListener('click', () => flip(b.dataset.side)));
      for (const s of $$('.range select')) s.addEventListener('change', () => { location.href = `/compare?${new URLSearchParams({ map: C.map, from: $('#from').value, to: $('#to').value })}`; });
      // A part of the drawing leads to the change it belongs to, not to a page that may be gone.
      root.addEventListener('click', (e) => {
        const el = e.target.closest('.node, .state, .box');
        if (!el) return;
        e.preventDefault();
        const { page, word, state } = el.dataset;
        const i = V.changes.findIndex((c) => c.parts.some(({ on }) => (page ? on.page === page : state ? on.state === state : word && on.word === word)));
        if (i >= 0) go(i, root.dataset.view);
      });
      addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.target.closest?.('input:not([type=checkbox]), select, [role=tab], .map')) return;
        const does = { ArrowRight: () => step(1), ArrowLeft: () => step(-1), b: () => flip(side === 'now' ? 'was' : 'now'), Escape: () => go(-1) }[e.key];
        if (does && items.length) { e.preventDefault(); does(); }
      });
      if (asked.get('at') === 'was') flip('was');
      const first = Number(asked.get('change')) - 1, one = Number(asked.get('part')) - 1;
      go(items[first] ? first : -1, asked.get('view'), items[first] && V.changes[first].parts[one] ? one : null);
    }

    const only = $('#icons-only');
    const setIcons = () => { root.classList.toggle('icons-only', !!only?.checked); fit(); choose(null); };
    if (only) {
      only.checked = liked.get('icons') === '1';
      only.addEventListener('change', () => { liked.set('icons', only.checked ? '1' : ''); setIcons(); look(only.checked ? 'showed icons only' : 'showed icons and titles'); });
    }
    const bar = $('.unmaze-bar');
    const below = () => root.style.setProperty('--bar', `${bar.offsetHeight}px`);
    addEventListener('resize', below);
    below();
    showAs();
    drawFocus();
    setIcons();
    if (V) { comparing(); return; }
    show(view || liked.get('view'));

    $$('[data-path]').forEach((b) => b.addEventListener('click', () => {
      const same = traced?.join('|') === b.dataset.path;
      traced = same ? null : b.dataset.path.split('|');
      $$('[data-path]').forEach((x) => x.setAttribute('aria-pressed', String(!same && x === b)));
      choose(null);
      if (same) return;
      look(`showed the path ${b.dataset.path.split('|').join(' > ')}`);
      if (root.dataset.view === 'focus') focusOn(traced[0]);
      ($('.way.on', $('[role=tabpanel]:not([hidden])', root)) ?? $('[role=tabpanel]:not([hidden]) .map', root)).scrollIntoView({ block: 'center' });
    }));
    $('#show-global')?.addEventListener('change', (e) => root.classList.toggle('show-global', e.target.checked));

    $$('[data-walk]').forEach((b) => b.addEventListener('click', async () => {
      const journey = Number(b.dataset.walk), j = C.journeys[journey];
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const as = j.users.includes(store.get('as')) ? store.get('as') : j.users[0] ?? null;
      try { await post({ type: 'walk-start', walk: id, map: C.map, goal: j.goal, journey, as }); } catch { alert('Unmaze is not running.'); return; }
      store.set('walk', { id, map: C.map, goal: j.goal, title: j.title, situation: j.situation });
      store.set('as', as);
      location.href = travel(pageUrl(j.start));
    }));

    if (C.shared) return;
    const closing = $('#closing');
    closing.value = store.get('closing') ?? '';
    closing.addEventListener('input', () => store.set('closing', closing.value));
    const handBack = async (approved) => {
      try {
        if ($('#prefer')?.checked) await post({ type: 'prefer', map: C.map });
        await post({ type: 'hand-back', map: C.map, approved, text: closing.value.trim() });
      } catch { alert('Not sent: Unmaze is not running.'); return; }
      store.set('closing', null);
      waitForNext(approved ? 'Approved' : 'Handed back');
    };
    $('#hand-back').addEventListener('click', () => handBack(false));
    $('#approve').addEventListener('click', () => handBack(true));
  }

  async function waitForNext(title) {
    const over = document.createElement('div');
    over.className = 'unmaze-over';
    over.setAttribute('role', 'status');
    over.innerHTML = '<div><h1></h1><p>Return to your agent. This page reloads when there is something new to walk.</p></div>';
    $('h1', over).textContent = title;
    document.body.append(over);
    let stopped = false; // the old server may answer for a moment longer
    setInterval(async () => {
      try {
        await fetch('/_unmaze/alive');
        if (stopped) location.href = '/';
      } catch { stopped = true; }
    }, 1500);
  }

  if (C.page) onPage();
  else if (C.map) onOverview();
})();
