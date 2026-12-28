// With scripts the long page becomes an app: one page at a time, as one person, and somebody who shows the way along a path.
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const { say, paths } = window.UNMAZE, sections = $$('main > section'), guide = $('.guide');
  let walk = null, from = 0;
  document.body.classList.add('js');
  const fill = (text, x) => text.replace('{x}', () => x);
  const lets = (el, who) => !el.dataset.for || el.dataset.for.split(' ').includes(who);
  const become = (i) => { const pick = $(`#as-${i}`); if (!pick) return; pick.checked = true; const label = $(`label[for="as-${i}"]`), bar = label.parentElement; bar.scrollLeft = label.offsetLeft - (bar.clientWidth - label.offsetWidth) / 2; };
  const now = () => $('.pick:checked')?.value ?? '';
  const tell = () => {
    $$('.here').forEach((a) => a.classList.remove('here'));
    guide.hidden = !walk;
    if (!walk) return;
    const { steps } = paths[walk.path], at = steps[walk.step], next = steps[walk.step + 1], here = location.hash.slice(1), off = here !== at.to;
    const link = !off && next && $$(`#${here} a`).find((a) => a.getAttribute('href') === `#${next.to}` && a.dataset.label === next.by && a.getClientRects().length);
    if (link) link.classList.add('here');
    $('p', guide).textContent = off ? steps[walk.step].title : next ? `${walk.step + 1}/${steps.length} · ${next.by ? fill(say.tap, next.by) : next.title}` : `${steps.length}/${steps.length} · ${at.then ? `${fill(say.tap, at.then)}. ` : ''}${say.done}`;
    const go = $('[data-next]', guide);
    go.textContent = off ? say.back : say.next; go.hidden = !off && !next;
  };
  const show = () => {
    const id = decodeURIComponent(location.hash.slice(1)), at = sections.find((s) => s.id === id) ?? sections[0];
    if (at.dataset.for && now() !== '' && !lets(at, now())) become(at.dataset.for.split(' ')[0]);
    if (walk && paths[walk.path].steps[walk.step + 1]?.to === at.id) walk.step += 1;
    if (at === sections[0]) walk = null;
    sections.forEach((s) => s.classList.toggle('away', s !== at));
    document.title = `${$('h1', at).textContent}${at === sections[0] ? '' : ` · ${say.app}`}`;
    scrollTo(0, at === sections[0] ? from : 0);
    tell();
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-path]');
    if (!sections[0].classList.contains('away')) from = scrollY;
    if (!a) return;
    walk = { path: Number(a.dataset.path), step: Number(a.dataset.step) };
    const { who } = paths[walk.path];
    if (who.length && !who.includes(Number(now() || NaN))) become(who[0]);
  }, true);
  $('[data-next]', guide).addEventListener('click', () => { const { steps } = paths[walk.path], off = location.hash.slice(1) !== steps[walk.step].to; location.hash = steps[walk.step + (off ? 0 : 1)].to; });
  $('[data-stop]', guide).addEventListener('click', () => { walk = null; tell(); });
  $$('.pick').forEach((x) => x.addEventListener('change', tell));
  addEventListener('hashchange', show);
  become(0);
  show();
})();
