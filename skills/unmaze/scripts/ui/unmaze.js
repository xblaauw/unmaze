// Runs in the overview and on every page. Records where the user goes and what they say.
(() => {
  const C = window.UNMAZE;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const store = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(`unmaze-${k}`)); } catch { return null; } },
    set(k, v) { if (v == null) sessionStorage.removeItem(`unmaze-${k}`); else sessionStorage.setItem(`unmaze-${k}`, JSON.stringify(v)); },
  };
  const tab = store.get('tab') ?? Math.random().toString(36).slice(2, 8);
  store.set('tab', tab);
  const post = async (event) => {
    const res = await fetch('/_unmaze/event', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...event, tab }) });
    if (!res.ok) throw new Error(await res.text());
  };
  const quietly = (event) => post(event).catch(() => {}); // a missed click must not get in the way
  const pageUrl = (map, page) => `/m/${encodeURIComponent(map)}/${encodeURIComponent(page)}`;

  // Explanations open on hover, focus or tap, and stay inside the window.
  $$('.hint').forEach((h) => {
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
      if (!told) timer = setTimeout(() => { told = true; quietly({ type: 'look', map: C.map, page: C.page ?? undefined, what: `read the explanation of ${button.getAttribute('aria-label').replace('Explain: ', '')}` }); }, 800);
    };
    h.addEventListener('mouseenter', show);
    h.addEventListener('mouseleave', hide);
    button.addEventListener('focus', show);
    button.addEventListener('blur', hide);
    button.addEventListener('click', show);
    addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
    addEventListener('scroll', hide, { passive: true });
  });

  function onPage() {
    const output = $('#unmaze-note output');
    const walk = () => { const w = store.get('walk'); return w && w.map === C.map ? w : null; };
    // Links in page order, before the header's own: the same order the parser counts in.
    const links = $$('body a[href]').filter((a) => !a.closest('.unmaze-bar, .unmaze-foot'));
    const as = () => { const id = store.get('as'); return C.people[id] ? id : null; };
    const showAs = () => {
      const id = as();
      links.forEach((a, i) => { (a.closest('li') ?? a).hidden = !!id && C.hidden[id].includes(i); });
      // Text meant for others goes too, so each person reads only their own page.
      $$('[data-users]:not(a)').forEach((n) => { n.hidden = !!id && !n.dataset.users.split(/[\s,]+/).some((u) => C.kinds[id].includes(u)); });
      $('#unmaze-as').textContent = !id ? '' : C.pages[C.page].includes(id) ? `As ${C.people[id]}` : `${C.people[id]} cannot open this page`;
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

    $('#unmaze-note').addEventListener('submit', async (e) => {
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
      location.href = `/?map=${encodeURIComponent(C.map)}`;
    }));
  }

  function onOverview() {
    const look = (what) => quietly({ type: 'look', map: C.map, what });
    quietly({ type: 'overview', map: C.map, as: store.get('as') ?? undefined });
    addEventListener('pageshow', (e) => { if (e.persisted) { quietly({ type: 'overview', map: C.map, back: true }); showPending(); } });

    // Few people say when they are done, so ask when they come back.
    const pending = $('#unmaze-pending');
    const showPending = () => {
      const w = store.get('walk');
      pending.hidden = !w;
      if (w) $('strong', pending).textContent = w.title;
    };
    showPending();
    $$('button', pending).forEach((b) => b.addEventListener('click', () => {
      const w = store.get('walk');
      if (w) quietly({ type: 'walk-end', walk: w.id, map: w.map, goal: w.goal, outcome: b.dataset.end });
      store.set('walk', null);
      showPending();
    }));
    $$('details').forEach((d) => d.addEventListener('toggle', () => { if (d.open) look(`opened "${$('summary', d).textContent.trim()}"`); }));

    const svg = $('.map svg');
    const pick = $('#as');
    const showAs = () => {
      const id = pick?.value;
      $$('[data-for]', svg).forEach((n) => n.classList.toggle('shut', !!id && !n.dataset.for.split(' ').includes(id)));
    };
    if (pick) {
      const wanted = store.get('as');
      if ([...pick.options].some((o) => o.value === wanted)) pick.value = wanted;
      pick.addEventListener('change', () => { store.set('as', pick.value || null); showAs(); look(`looked as ${pick.selectedOptions[0].textContent}`); });
    }
    showAs();
    const nodes = $$('.node', svg), edges = $$('.edge', svg);
    let traced = null;
    const clear = () => {
      svg.classList.remove('tracing');
      [...nodes, ...edges].forEach((n) => n.classList.remove('on'));
      nodes.forEach((n) => { $('.step', n).textContent = ''; });
    };
    const trace = (path) => {
      clear();
      if (!path) return;
      svg.classList.add('tracing');
      path.forEach((id, i) => {
        const node = nodes.find((n) => n.dataset.page === id);
        if (node) {
          const step = $('.step', node);
          node.classList.add('on');
          step.textContent += `${step.textContent ? ', ' : ''}${i + 1}`;
        }
        edges.find((x) => x.dataset.from === id && x.dataset.to === path[i + 1])?.classList.add('on');
      });
    };
    nodes.forEach((n) => {
      const near = () => { clear(); edges.forEach((x) => x.classList.toggle('on', x.dataset.from === n.dataset.page)); };
      for (const on of ['mouseenter', 'focus']) n.addEventListener(on, near);
      for (const off of ['mouseleave', 'blur']) n.addEventListener(off, () => trace(traced));
    });
    $$('[data-path]').forEach((b) => b.addEventListener('click', () => {
      const same = traced?.join('|') === b.dataset.path;
      traced = same ? null : b.dataset.path.split('|');
      $$('[data-path]').forEach((x) => x.setAttribute('aria-pressed', String(!same && x === b)));
      trace(traced);
      if (!same) look(`showed the path ${b.dataset.path.split('|').join(' > ')}`);
      if (!same) $('.map').scrollIntoView({ block: 'center' });
    }));
    $('#show-global')?.addEventListener('change', (e) => svg.classList.toggle('show-global', e.target.checked));

    $$('[data-walk]').forEach((b) => b.addEventListener('click', async () => {
      const journey = Number(b.dataset.walk), j = C.journeys[journey];
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const as = j.users.includes(store.get('as')) ? store.get('as') : j.users[0] ?? null;
      try { await post({ type: 'walk-start', walk: id, map: C.map, goal: j.goal, journey, as }); } catch { alert('Unmaze is not running.'); return; }
      store.set('walk', { id, map: C.map, goal: j.goal, title: j.title, situation: j.situation });
      store.set('as', as);
      location.href = pageUrl(C.map, j.start);
    }));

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
