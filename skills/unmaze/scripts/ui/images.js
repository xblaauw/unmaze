// Draws the graphs of the dashboard as pictures. It runs in the dashboard itself, in place of the script that makes it work, so what is drawn is
// what the dashboard shows. A picture of an SVG knows nothing of the page around it, so every part takes along how it looks here.
(async () => {
  const { app, graphs, under, next, files } = window.UNMAZE.draw, { say } = window.UNMAZE;
  const SCALE = 3, SIDE = 9000, AREA = 60e6; // sharp when a phone zooms in, and still small enough for it to open
  const M = 24, LEAST = 560, LOOKS = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'color', 'font-family', 'font-size', 'font-weight', 'paint-order', 'rx'];
  const post = async (path, body) => { const res = await fetch(path, { method: 'POST', body }); if (!res.ok) throw new Error(await res.text()); };
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(), family = getComputedStyle(document.body).fontFamily;

  function standAlone(svg, width, height) {
    const copy = svg.cloneNode(true), copies = [...copy.querySelectorAll('*')], gone = [];
    [...svg.querySelectorAll('*')].forEach((el, i) => {
      const look = getComputedStyle(el), to = copies[i];
      if (look.display === 'none' && !el.closest('defs') || el.matches('title, .reach')) { gone.push(to); return; }
      for (const k of LOOKS) if (look.getPropertyValue(k)) to.style.setProperty(k, look.getPropertyValue(k));
      to.removeAttribute('href');
    });
    gone.forEach((el) => el.remove());
    copy.setAttribute('width', width);
    copy.setAttribute('height', height);
    copy.removeAttribute('class');
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  }
  const load = (src) => new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('this browser cannot draw the graphs')); img.src = src; });

  /** The text above a graph, broken into lines that fit. Gives its height; draws only when there is something to draw on. */
  function head(ctx, graph, width, draw) {
    let y = M;
    for (const [text, size, weight, color] of [[app, 22, 700, '--ink'], [`${graph.name}: ${graph.asks}`, 15, 600, '--ink'], [under, 13, 400, '--soft']]) {
      ctx.font = `${weight} ${size}px ${family}`;
      ctx.fillStyle = css(color);
      let line = '';
      const write = () => { y += size * 1.35; if (draw) ctx.fillText(line, M, y - size * 0.35); };
      for (const word of text.split(' ').filter(Boolean)) {
        if (line && ctx.measureText(`${line} ${word}`).width > width - M * 2) { write(); line = word; } else line = line ? `${line} ${word}` : word;
      }
      if (line) write();
    }
    return y + 4;
  }

  async function picture(graph) {
    const svg = document.querySelector(`#views svg.full[data-view="${graph.id}"]`), box = svg.viewBox.baseVal;
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), width = Math.max(box.width, LEAST), top = head(ctx, graph, width, false), height = top + box.height;
    let scale = Math.min(SCALE, SIDE / Math.max(width, height), Math.sqrt(AREA / (width * height)));
    for (let tries = 0; tries < 3; tries++, scale *= 0.7) {
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.fillStyle = css('--paper');
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const [w, h] = [Math.round(box.width * scale), Math.round(box.height * scale)], img = await load(standAlone(svg, w, h));
      ctx.drawImage(img, Math.round((canvas.width - w) / 2), Math.round(top * scale), w, h);
      ctx.save();
      ctx.scale(scale, scale);
      ctx.textBaseline = 'alphabetic';
      head(ctx, graph, width, true);
      ctx.restore();
      // Some browsers hand a page something else than what it drew, so that nobody can recognise them by it.
      const [r, g, b] = ctx.getImageData(1, 1, 1, 1).data, paper = css('--paper').match(/\w\w/g).map((x) => parseInt(x, 16));
      if ([r, g, b].some((x, i) => Math.abs(x - paper[i]) > 2)) { if (r + g + b) throw new Error('this browser keeps a page from reading its own drawing. Another browser can do it'); continue; }
      const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });
      if (blob) return blob;
    }
    throw new Error('the graphs are too large for this browser');
  }

  const [title, line, bar] = ['h1', 'p', 'progress'].map((s) => document.querySelector(`.unmaze-over ${s}`));
  try {
    await document.fonts?.ready;
    for (const [i, graph] of graphs.entries()) {
      await post(files[graph.id], await picture(graph));
      bar.value = (i + 1) / graphs.length;
    }
    if (next) { location.replace(next); return; }
    await post('done', '');
    line.textContent = say.ready;
    bar.remove();
  } catch (err) {
    title.textContent = app;
    line.textContent = err.message;
    bar.remove();
    await post('failed', err.message).catch(() => {});
  }
})();
