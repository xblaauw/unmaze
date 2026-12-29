// Runs in the dashboard, and in the comparing of versions. Shows one place at a time, and records where the user goes and what they say.
(() => {
  const C = window.UNMAZE, { say } = C;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const fill = (text, values) => { const [one, more] = text.split('|'); return (more != null && values.n !== 1 ? more : one).replace(/\{([nxy])\}/g, (all, k) => values[k] ?? all); };
  const store = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(`unmaze-${k}`)); } catch { return null; } },
    set(k, v) { memory[k] = v; try { if (v == null) sessionStorage.removeItem(`unmaze-${k}`); else sessionStorage.setItem(`unmaze-${k}`, JSON.stringify(v)); } catch { /* then only until it is loaded again */ } },
  };
  const memory = {}; // a browser can refuse to store anything for a file
  const recall = (k) => (k in memory ? memory[k] : (memory[k] = store.get(k)));
  // How someone likes to look at a map outlives the tab.
  const liked = {
    get(k) { try { return localStorage.getItem(`unmaze-${k}`); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(`unmaze-${k}`, v); } catch { /* then only for now */ } },
  };
  const tab = store.get('tab') ?? Math.random().toString(36).slice(2, 8);
  store.set('tab', tab);
  // Where no agent listens, what somebody does is kept in the browser, for them to copy. Of this version and map only.
  const DIARY = `unmaze-diary-${C.about ?? C.app}-${C.map}`;
  const diary = {
    read() { try { const list = JSON.parse(localStorage.getItem(DIARY)); return Array.isArray(list) ? list : memory.diary ?? []; } catch { return memory.diary ?? []; } },
    write(list) { memory.diary = list; try { if (list.length) localStorage.setItem(DIARY, JSON.stringify(list)); else localStorage.removeItem(DIARY); } catch { /* then only until it is closed */ } },
  };
  let showTold = () => {};
  const post = async (event) => {
    if (C.shared) { diary.write([...diary.read(), JSON.parse(JSON.stringify({ t: new Date().toISOString(), ...event, tab }))]); showTold(); return; }
    const res = await fetch('/_unmaze/event', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...event, tab }) });
    if (!res.ok) throw new Error(await res.text());
    showTold();
  };
  const quietly = (event) => post(event).catch(() => {}); // a missed click must not get in the way
  const look = (what) => quietly({ type: 'look', map: C.map, page: here ?? undefined, what });
  const placeOf = (id) => `#${encodeURIComponent(id)}`;
  const at = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
  /** Another address for the same place, without going anywhere. */
  const mark = (hash) => { try { history.replaceState({ unmaze: true }, '', hash); } catch { /* the address then stays as it was */ } };
  let here; // the page that is shown, or null for the overview
  /** Who is looking: one person, or '' for everyone. */
  const as = () => (Object.hasOwn(C.people, recall('as') ?? '') ? recall('as') : '');
  const mine = (list) => !as() || list.includes(as());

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
      if (!told) timer = setTimeout(() => { told = true; look(`read the explanation of ${button.dataset.word ?? button.dataset.about}`); }, 800);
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

  // The agreed words, with their meaning: marked once in the text of each page, and on hover for links.
  let marks = 0;
  function markWords(section) {
    if (!C.words?.length) return;
    const any = () => new RegExp(C.words.map((w) => `(${w.pattern})`).join('|'), 'giu');
    const wordOf = (m) => C.words[m.slice(1, C.words.length + 1).findIndex((x) => x != null)];
    $$('[data-label]', section).forEach((a) => {
      const about = new Set([...a.dataset.label.matchAll(any())].map(wordOf));
      if (about.size && !a.title) a.title = [...about].map((w) => `${w.word}: ${w.about}`).join('\n');
    });
    const texts = [], walker = document.createTreeWalker($('.body', section), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('a, button, nav, summary, label, select, textarea, .made, [hidden]')) texts.push(walker.currentNode);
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
        tip.id = `unmaze-word-${++marks}`;
        tip.setAttribute('role', 'tooltip');
        tip.textContent = `${w.word}: ${w.about}`;
        button.setAttribute('aria-describedby', tip.id);
        word.replaceWith(mark);
        button.innerHTML = w.icon;
        button.append(word);
        mark.append(button, tip);
        explain(mark);
      }
    }
  }

  /** The whole dashboard: which place is shown, as whom, and what is going on there. */
  function onDashboard() {
    const over = $('#overview'), pages = $$('main > .page'), note = $('#unmaze-note'), toast = $('.toast'), walkDock = $('#unmaze-walk'), guideDock = $('#unmaze-guide'), pending = $('#unmaze-pending'), start = $('#unmaze-start');
    const ready = new WeakSet();
    let via = null, scrolled = 0, guide = null, stepped = false, quiet = 0, after = null;
    document.documentElement.classList.add('js');
    try { history.scrollRestoration = 'manual'; } catch { /* then the browser does it its own way */ }
    // Start as the person who comes first: text for several people at once is hard to read. '' is a choice for everyone.
    if (recall('as') == null && C.first) store.set('as', C.first);
    const walk = () => { const w = recall('walk'); return w && w.map === C.map ? w : null; };
    const tell = (text) => { clearTimeout(quiet); toast.textContent = text; if (text) quiet = setTimeout(() => { toast.textContent = ''; }, 6000); };
    const section = () => pages.find((p) => p.id === here) ?? over;

    const showAs = () => {
      const id = as(), w = walk();
      document.documentElement.classList.toggle('as-one', !!id);
      $$('.people [data-as]').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.as === id)); b.disabled = !!(w && here); });
      const chip = $('.people [aria-pressed=true]'), bar = chip?.parentElement;
      if (chip) bar.scrollLeft = chip.offsetLeft - bar.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2;
      // What is meant for others goes, so each person reads only their own page.
      const own = $$('[data-for]', section()).filter((n) => !n.closest('#views'));
      own.forEach((n) => n.classList.toggle('off', !mine(n.dataset.for.split(' '))));
      $$('.body li', section()).forEach((li) => {
        const links = $$('[data-label]', li);
        if (links.length) li.classList.toggle('off', links.every((a) => a.classList.contains('off')) || (!!li.dataset.for && !mine(li.dataset.for.split(' '))));
      });
      const others = $$('.goals > .off', over).length, more = $('#more-goals');
      more.hidden = !others;
      if (others) $('span', more).textContent = fill(say.othersGoals, { n: others });
      showStart();
    };
    // Which goals were walked, and what was said at the end. The next one is always one button away.
    const walked = () => recall('walked') ?? {};
    const keyOf = (j) => `${C.map} ${j.id}`;
    const nextUp = () => {
      const own = C.journeys.filter((j) => Object.keys(j.ways).length && (!j.users.length || mine(j.users))), had = new Set(own.filter((j) => walked()[keyOf(j)]).map((j) => j.goal));
      return { own, had, next: own.find((j) => !had.has(j.goal)) };
    };
    const showStart = () => {
      $$('[data-walk]', over).forEach((b) => {
        const said = walked()[keyOf(C.journeys[b.dataset.walk])], p = $('.walked', b.closest('.card'));
        p.hidden = !said;
        p.textContent = said ? fill(say.walked, { x: say[said] }) : '';
      });
      const { own, had, next } = nextUp();
      start.hidden = !own.length || !!walk();
      $('p', start).textContent = next ? fill(had.size ? say.nextGoal : say.startHere, { x: next.title }) : say.allWalked;
      $('.main', start).hidden = !next;
    };
    const toGoals = () => { const h = $('#unmaze-goals'); h.scrollIntoView(); h.focus({ preventScroll: true }); };
    const become = (id) => { store.set('as', id); showAs(); graphs.become(); };
    $$('button[data-as]').filter((b) => !b.closest('.body')).forEach((b) => b.addEventListener('click', () => {
      become(b.dataset.as);
      look(`looked as ${C.people[b.dataset.as] ?? 'Everyone'}`);
      showGuide();
    }));

    // Somebody who shows the way: which button to press next, on the page where it is. This is not a walk, so it is not counted as one.
    const links = (el) => $$('.body [data-label]', el).filter((a) => a.getClientRects().length);
    const showGuide = () => {
      $$('.here').forEach((a) => a.classList.remove('here'));
      guideDock.hidden = !guide;
      if (!guide) return;
      const { steps } = guide, now = steps[guide.at], next = steps[guide.at + 1], off = here !== now.to, count = `${guide.at + 1}/${steps.length} · `;
      const link = !off && next?.by && links(section()).find((a) => a.getAttribute('href') === placeOf(next.to) && a.dataset.label === next.by);
      if (link) { link.classList.add('here'); if (link.getBoundingClientRect().bottom > innerHeight - guideDock.offsetHeight) link.scrollIntoView({ block: 'center' }); }
      $('p', guideDock).textContent = off ? C.pages[now.to].title : count + (!next ? say.wasIt : next.by ? fill(say.tap, { x: next.by }) : C.pages[next.to].title);
      const go = $('[data-next]', guideDock);
      go.textContent = off ? say.toPath : say.next;
      go.hidden = !off && !next;
    };
    const startGuide = (journey) => {
      const j = C.journeys[journey], who = j.ways[as()] ? as() : Object.keys(j.ways)[0], w = walk();
      // Who is shown the way does not find it alone any more, so a walk that is going on ends here.
      if (w) { if (w.goal === j.goal) quietly({ type: 'walk-end', walk: w.id, map: w.map, goal: w.goal, outcome: 'gave-up' }); store.set('walk', null); }
      if (who !== as() && (as() || j.users.length)) become(who);
      guide = { steps: j.ways[who], at: 0 };
      look(`was shown the way for ${j.goal}`);
      stepped = true;
      go(guide.steps[0].to);
    };
    $('[data-next]', guideDock).addEventListener('click', () => { if (here === guide.steps[guide.at].to) guide.at++; stepped = true; go(guide.steps[guide.at].to); });
    $('[data-stop]', guideDock).addEventListener('click', () => { guide = null; showGuide(); });

    const showWalk = () => {
      const w = walk();
      walkDock.hidden = !w || !here;
      pending.hidden = !w || !!here;
      document.documentElement.classList.toggle('walking', !!w);
      if (!w) return;
      $('strong', walkDock).textContent = fill(say.goal, { x: w.title });
      $('#unmaze-situation').textContent = w.situation ?? '';
      $('p', pending).textContent = pending.dataset.asks.replace('{x}', () => w.title);
    };

    /** Shows a place. `back` says that somebody was there before and went back, or forward again. */
    const arrive = (id, back) => {
      const page = pages.find((p) => p.id === id), first = here === undefined, was = here;
      here = page ? id : null;
      if (page && !stepped && guide?.steps[guide.at + 1]?.to === id && (was !== id || via)) guide.at++;
      else if (page && back && guide?.steps[guide.at - 1]?.to === id) guide.at--;
      stepped = false;
      if (!page) guide = null;
      over.hidden = !!page;
      pages.forEach((p) => { p.hidden = p !== page; });
      if (note) note.hidden = !page;
      tell('');
      if (page && !ready.has(page)) { ready.add(page); markWords(page); }
      showAs();
      showWalk();
      document.title = page ? `${C.pages[id].title} · ${C.app}` : C.app;
      if (page) {
        scrollTo(0, 0);
        if (!first) $('h1', page).focus({ preventScroll: true });
        if (!mine(C.pages[id].for)) tell(fill(say.cannotHere, { x: C.people[as()] }));
        quietly({ type: 'visit', map: C.map, page: id, walk: walk()?.id, via: via?.label, from: via?.from, back });
      } else {
        if (first || was) quietly({ type: 'overview', map: C.map, as: as() || undefined, back: back || undefined });
        graphs.enter(id);
        if (!first) scrollTo(0, was ? scrolled : 0);
        if (!first && was && walk()) after = () => { pending.scrollIntoView({ block: 'center' }); $('p', pending).focus({ preventScroll: true }); };
      }
      via = null;
      showGuide();
      after?.();
      after = null;
    };
    /** Goes to a place. Where somebody is already, the address does not change, but it counts all the same. */
    const go = (id) => { if (here === id) arrive(id, false); else location.hash = placeOf(id); };

    document.addEventListener('click', (e) => {
      if (here === null) scrolled = scrollY;
      const a = e.target.closest?.('.page a[href], .page [data-nowhere]');
      if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (a.closest('.foot')) { via = { from: here, label: '(comes from)' }; return; }
      const { label, nowhere } = a.dataset, to = nowhere ? a.dataset.to : decodeURIComponent(a.getAttribute('href').slice(1));
      if (nowhere || !mine(C.pages[to].for)) {
        e.preventDefault(); // nothing in the map to show: note it and stay
        quietly({ type: 'follow', map: C.map, page: here, to, via: label, walk: walk()?.id });
        tell(nowhere ? fill(say[nowhere], { x: label }) : fill(say.cannot, { x: C.people[as()] }));
        return;
      }
      via = { from: here, label };
      if (to === here) { e.preventDefault(); arrive(to, false); }
    });
    addEventListener('hashchange', () => {
      const back = !!history.state?.unmaze; // a place gets this mark when somebody is there, so it has it only the next time
      if (back) via = null;
      mark(location.hash);
      arrive(at(), back);
    });
    addEventListener('pageshow', (e) => { if (e.persisted) arrive(at(), true); });

    note?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('#unmaze-text'), text = input.value.trim(), w = walk();
      if (!text) { tell(say.typeFirst); input.focus(); return; }
      try {
        await post({ type: 'note', kind: e.submitter?.value || 'note', text, map: C.map, page: here, walk: w?.id, goal: w?.goal });
        input.value = '';
        tell(say.saved);
      } catch { tell(say.notSaved); }
    });

    // Few people say when they are done, so the overview asks it too.
    $$('[data-end]', walkDock).concat($$('[data-end]', pending)).forEach((b) => b.addEventListener('click', async () => {
      const w = walk();
      try { await post({ type: 'walk-end', walk: w.id, map: w.map, goal: w.goal, page: here ?? undefined, outcome: b.dataset.end }); } catch { tell(say.notSaved); return; }
      store.set('walk', null);
      const said = { done: 'done', 'gave-up': 'stuck' }[b.dataset.end], card = $(`[data-walk="${w.journey}"]`, over)?.closest('.card');
      if (said && card) store.set('walked', { ...walked(), [keyOf(C.journeys[w.journey])]: said });
      // It was saved, and here is the goal it was about.
      after = () => {
        tell({ done: say.endDone, stuck: say.endStuck }[said] ?? say.saved);
        if (!card) return;
        card.scrollIntoView({ block: 'center' });
        $('h3', card).focus({ preventScroll: true });
      };
      if (here) go('overview'); else { showWalk(); showAs(); after(); after = null; }
    }));
    const startWalk = async (journey) => {
      const j = C.journeys[journey];
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const who = j.users.includes(as()) ? as() : j.users[0] ?? null;
      try { await post({ type: 'walk-start', walk: id, map: C.map, goal: j.goal, journey, as: who }); } catch { tell(say.notSaved); return; }
      guide = null;
      store.set('walk', { id, map: C.map, goal: j.goal, journey, title: j.title, situation: j.situation });
      become(who ?? '');
      go(j.start);
    };
    $$('[data-walk]', over).forEach((b) => b.addEventListener('click', () => startWalk(Number(b.dataset.walk))));
    $('.main', start).addEventListener('click', () => { const { next } = nextUp(); if (next) startWalk(C.journeys.indexOf(next)); });
    $('[data-goals]', start).addEventListener('click', toGoals);
    $('.skip', over).addEventListener('click', toGoals);
    $$('[data-guide]', over).forEach((b) => b.addEventListener('click', () => startGuide(Number(b.dataset.guide))));

    const graphs = onOverview();
    onTold(walk);
    const again = performance.getEntriesByType('navigation')[0]?.type === 'back_forward', wanted = at();
    mark(location.hash || '#overview');
    arrive(wanted, again);
  }

  /** What is kept, at the side, while it happens. It is what the agent reads, but not during a walk: it says what the way was meant to be. */
  function onTold(walk) {
    const side = $('#unmaze-told'), open = $('#unmaze-told-open'), box = $('pre', side), says = $('output', side);
    let text = '', asked = 0;
    const get = async () => {
      if (!C.shared) return (await fetch('/_unmaze/told')).json();
      const events = diary.read();
      return { told: events.length ? TELLING.tell(C.unmaze, events, { open: 'Walked in a shared file, where nothing can be handed back.' }) : '', steps: TELLING.timeline(C.unmaze, events) };
    };
    showTold = async () => {
      if (side.hidden) return;
      const mine = ++asked;
      try {
        const { told, steps } = await get(), walking = !!walk();
        if (mine !== asked) return; // a later one is on its way
        const own = walking ? TELLING.ofThisWalk(steps) : steps, order = own.length ? `## Everything in order\n\n${own.join('\n')}` : '';
        text = walking ? order : [told, order].filter(Boolean).join('\n\n');
        $('[data-walking]', side).hidden = !walking;
        const low = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
        if (box.textContent !== (text || say.nothingYet)) { box.textContent = text || say.nothingYet; says.textContent = ''; }
        if (low) box.scrollTop = box.scrollHeight;
      } catch { /* what was there stays */ }
      $('[data-copy]', side).disabled = !text;
    };
    // Over the whole screen, nothing under it can be reached by accident.
    const cover = () => { for (const el of document.body.children) if (el !== side && !el.matches('script, .toast')) el.inert = !side.hidden && innerWidth < 1000; };
    addEventListener('resize', cover);
    const turn = (on) => {
      side.hidden = !on;
      document.body.classList.toggle('told', on);
      open.hidden = on;
      open.setAttribute('aria-expanded', String(on));
      dispatchEvent(new Event('resize')); // the graphs have another width now
      return showTold();
    };
    const choose = (on) => { liked.set('told', on ? 'open' : 'shut'); turn(on); (on ? $('.shut-it', side) : open).focus(); };
    open.addEventListener('click', () => choose(true));
    $('.shut-it', side).addEventListener('click', () => choose(false));
    side.addEventListener('keydown', (e) => { if (e.key === 'Escape') choose(false); });
    addEventListener('focus', () => showTold()); // another tab can have gone on

    $('[data-copy]', side).addEventListener('click', async () => {
      const all = TELLING.message(C.app, [C.about, `Map: "${C.map}"`].filter(Boolean).join('\n'), text);
      try { await navigator.clipboard.writeText(all); says.textContent = say.copied; return; } catch { /* the older way, then */ }
      const area = document.createElement('textarea');
      area.value = all;
      area.readOnly = true;
      side.append(area);
      area.select();
      let done = false;
      try { done = document.execCommand('copy'); } catch { /* then by hand */ }
      if (done) { area.remove(); says.textContent = say.copied; return; }
      says.textContent = say.copyYourself;
      area.addEventListener('blur', () => area.remove());
    });
    $('[data-clear]', side)?.addEventListener('click', () => { if (confirm(say.startOverSure)) { diary.write([]); store.set('walk', null); store.set('walked', null); location.reload(); } });
    turn(innerWidth >= 1000 && liked.get('told') === 'open');
  }

  /** The graphs, and what goes with them on the overview. Gives back what has to happen when somebody comes there, or looks as another person. */
  function onOverview() {
    const V = C.compare; // several versions of the map in one drawing, of which one is shown
    let shown = V?.last, lit = new Set();
    if (V) look('looked at what changed');
    $$('#overview details, .compare details').forEach((d) => d.addEventListener('toggle', () => { if (d.open) look(`opened "${$('summary', d).textContent.trim()}"`); }));

    const root = $('#views');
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
      $$('[data-for]', root).forEach((n) => {
        const shut = !mine(n.dataset.for.split(' '));
        n.classList.toggle('shut', shut);
        if (n.matches('.node')) { if (shut) n.setAttribute('tabindex', -1); else n.removeAttribute('tabindex'); } // the keyboard goes past what this person cannot open
      });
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
    const openIt = (id) => `<a class='open-it' href='${placeOf(id).replace(/'/g, '%27')}'>${say.openPage}</a>`;
    const rows = (list, both) => `<ul>${list.map((l) => `<li>${both || both == null ? chip(l.from) : ''}<span class="via">${esc(l.label)}</span>${both || both === false ? chip(l.to) : ''}</li>`).join('')}</ul>`;
    const block = (title, list, both) => (list.length ? `<div><h4>${title} (${list.length})</h4>${rows(list, both)}</div>` : '');
    const tellOf = (title, body) => {
      behind.innerHTML = `<button type="button" class="shut-it" aria-label="${say.close}">×</button><h3>${title}</h3>${body}`;
      behind.hidden = false;
      $('.shut-it', behind).addEventListener('click', leave);
    };
    /** Closes it, and goes back to what it was about. */
    const leave = () => { const { el } = chosen; choose(null); el.focus({ preventScroll: true }); };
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
        tellOf(esc(p.title), `<p>${esc(p.about)} ${openIt(what.page)} <button type="button" id="to-focus">${say.toFocus}</button></p><div class="sides">${block(say.leadsHere, usable().filter((l) => l.to === what.page), null)}${block(say.leadsTo, usable().filter((l) => l.from === what.page), false)}</div>`);
        $('#to-focus').addEventListener('click', () => { focusOn(what.page); show('focus', true); });
      } else if (what.box) {
        const inside = what.box.dataset.pages.split(' ');
        const [from, to] = [(l) => inside.includes(l.from), (l) => inside.includes(l.to)];
        tellOf(esc(what.box.dataset.name), `<div class="way">${inside.filter((id) => mine(C.pages[id].for)).map(chip).join(' ')}</div><div class="sides">${block(say.leadsHere, usable().filter((l) => to(l) && !from(l)), true)}${block(say.leadsTo, usable().filter((l) => from(l) && !to(l)), true)}${block(say.between, usable().filter((l) => from(l) && to(l)), true)}</div>`);
      } else {
        const seen = behindLine(what.line).filter((l) => mine(l.for)), forth = (l) => goesForth(what.line, l);
        const [one, two] = what.line.dataset.ends?.split('|') ?? [C.pages[what.line.dataset.from].title, C.pages[what.line.dataset.to].title];
        tellOf(esc(fill(say.and, { x: one, y: two })), `<div class="sides">${block(esc(fill(say.to, { x: two })), seen.filter(forth), true)}${block(esc(fill(say.to, { x: one })), seen.filter((l) => !forth(l)), true)}</div>`);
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
        const byKeyboard = el.matches(':focus-visible');
        choose(what);
        if (byKeyboard) behind.focus({ preventScroll: true });
      });
      if (el.tagName !== 'a') el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(what); behind.focus({ preventScroll: true }); } });
    };
    $$('svg .node:not(.row)', root).forEach((n) => {
      const what = { el: n, page: n.dataset.page };
      near(n, what);
      if (n.closest('[data-view=network]')) click(n, what);
    });
    $$('[data-view=groups] .box', root).forEach((b) => { near(b, { el: b, box: b }); click(b, { el: b, box: b }); });
    $$('[data-view=words] .box', root).forEach((b) => near(b, { el: b }));
    $$('.flow, .edge[data-both]', root).forEach((x) => { near(x, { el: x, line: x }); click(x, { el: x, line: x }); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && chosen) { if (behind.contains(document.activeElement)) leave(); else choose(null); } });
    // Not every browser brings a part of a drawing into sight when the keyboard comes to it, or knows how large a link in it is.
    root.addEventListener('focusin', ({ target: el }) => {
      if (!el.closest('svg') || !el.matches(':focus-visible')) return;
      const { top, bottom, left, right } = ($(':scope > rect', el) ?? $$('text:not(.step)', el).find((t) => t.getClientRects().length) ?? el).getBoundingClientRect();
      const high = bar.offsetHeight, low = (behind.hidden ? innerHeight : behind.getBoundingClientRect().top) - 20, map = el.closest('.map'), frame = map.getBoundingClientRect();
      if (left < frame.left || right > frame.right) map.scrollLeft += (left + right - frame.left - frame.right) / 2;
      if (top < high || bottom > low) scrollBy(0, (top + bottom - high - low) / 2);
    });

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
    let trail = (recall('trail') ?? []).filter((id) => C.pages[id]);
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
      }).join('')}</ul>` : menu ? '' : `<p>${say.nothing}</p>`);
      const menu = Object.keys(C.pages).filter((x) => C.pages[x].nav && x !== id && mine(C.pages[x].for));
      $('#view-focus .map').innerHTML = `<p class="trail"><button type="button"${trail.length > 1 ? '' : ' disabled'}>← ${say.back}</button> ${trail.slice(-6, -1).map((x) => esc(C.pages[x].title)).join(' → ')}</p>
<div class="focus"><section><h3>${say.leadsHere}</h3>${p.nav ? `<p>${say.everyPage}</p>` : ''}${side(usable().filter((l) => l.to === id), 'from', p.nav)}</section>
<div class="middle">${p.chip}<p>${esc(p.about)}</p>${mine(p.for) ? '' : `<p><strong>${esc(fill(say.cannotHere, { x: C.people[as()] }))}</strong></p>`}<p>${openIt(id)}</p></div>
<section><h3>${say.fromHere}</h3>${side(usable().filter((l) => l.from === id), 'to', menu.length)}${menu.length ? `<p>${say.byMenu}</p><div class="way">${menu.map(chip).join(' ')}</div>` : ''}</section></div>`;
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
    const SMALLEST = V ? 0.6 : 0.9; // to compare, the whole picture counts more than each word in it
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
      for (const [k, v] of Object.entries({ tabindex: 0, role: 'region', 'aria-label': say.scrolls })) if (wide) map.setAttribute(k, v); else map.removeAttribute(k);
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
      mark(`#${root.dataset.view}`);
      look(`looked at the view ${tab.dataset.name}`);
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
        mark(`#${a}`);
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
      const said = recall('judged') ?? {};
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
    if (V) { comparing(); return null; }

    $$('[data-path]', $('#overview')).forEach((b) => b.addEventListener('click', () => {
      const same = traced?.join('|') === b.dataset.path;
      traced = same ? null : b.dataset.path.split('|');
      $$('[data-path]', $('#overview')).forEach((x) => x.setAttribute('aria-pressed', String(!same && x === b)));
      choose(null);
      if (same) return;
      look(`showed the path ${b.dataset.path.split('|').join(' > ')}`);
      if (root.dataset.view === 'focus') focusOn(traced[0]);
      ($('.way.on', $('[role=tabpanel]:not([hidden])', root)) ?? $('[role=tabpanel]:not([hidden]) .map', root)).scrollIntoView({ block: 'center' });
    }));
    $('#show-global')?.addEventListener('change', (e) => root.classList.toggle('show-global', e.target.checked));

    let drawn = false;
    const enter = (wanted) => {
      const known = tabs.some((t) => t.id === `tab-${wanted}`);
      if (!drawn || (known && wanted !== root.dataset.view)) show(known ? wanted : root.dataset.view ?? liked.get('view'));
      else fit();
      drawn = true;
    };
    const become = () => { showAs(); again(); };
    if (C.shared) return { enter, become };
    const closing = $('#closing');
    closing.value = recall('closing') ?? '';
    closing.addEventListener('input', () => store.set('closing', closing.value));
    $('#hand-back').addEventListener('click', () => finish('back', closing.value));
    $('#approve').addEventListener('click', () => finish('approve', closing.value));
    return { enter, become };
  }

  /** The end of the session: handed back for changes, approved, or only stopped. */
  async function finish(why, note) {
    const text = note.trim();
    try {
      if (why !== 'stop' && $('#prefer')?.checked) await post({ type: 'prefer', map: C.map });
      await post(why === 'stop' ? { type: 'end-session', map: C.map, text: text || undefined } : { type: 'hand-back', map: C.map, approved: why === 'approve', text });
    } catch { alert(say.notSaved); return; }
    for (const key of ['closing', 'walk', 'walked']) store.set(key, null);
    $('#unmaze-why').close();
    waitForNext({ back: say.isBack, approve: say.isApproved, stop: say.isEnded }[why]);
  }

  /** Whether the agent still listens. It is asked every few seconds, and when something could not be saved. */
  let ended = false;
  function onSession() {
    const line = $('#unmaze-line'), lost = $('#unmaze-lost'), end = $('#unmaze-end');
    if (!line) return;
    let on = true;
    const tell = (now) => {
      if (now === on || ended) return;
      on = now;
      line.classList.toggle('broken', !on);
      line.title = on ? say.connected : say.lost;
      line.setAttribute('aria-label', line.title);
      lost.textContent = on ? '' : say.lost;
      end.disabled = !on;
      dispatchEvent(new Event('resize')); // the bar has another height now
    };
    const ask = async () => { try { tell((await fetch('/_unmaze/alive', { signal: AbortSignal.timeout(3000) })).ok); } catch { tell(false); } };
    setInterval(ask, 4000);
    addEventListener('focus', ask);
    // The note is the one at the bottom of the overview: what is typed in one place is there in the other.
    const why = $('#unmaze-why'), note = $('textarea', why);
    end.addEventListener('click', () => { note.value = recall('closing') ?? ''; why.showModal(); });
    note.addEventListener('input', () => { store.set('closing', note.value); if ($('#closing')) $('#closing').value = note.value; });
    $$('[data-why]', why).forEach((b) => b.addEventListener('click', async () => { await finish(b.dataset.why, note.value); ask(); }));
    $('[data-stay]', why).addEventListener('click', () => why.close());
  }

  async function waitForNext(title) {
    ended = true;
    const over = document.createElement('div');
    over.className = 'unmaze-over';
    over.setAttribute('role', 'status');
    over.innerHTML = '<div><h1></h1><p></p></div>';
    $('h1', over).textContent = title;
    $('p', over).textContent = say.toAgent;
    document.body.append(over);
    let stopped = false; // the old server may answer for a moment longer
    setInterval(async () => {
      try {
        await fetch('/_unmaze/alive');
        if (stopped) location.href = '/';
      } catch { stopped = true; }
    }, 1500);
  }

  onSession();
  if (C.compare) onOverview();
  else if (C.map) onDashboard();
})();
