// A map can come from somebody else. So a page is not passed on as it is: it is written again from what plain HTML may hold.
import { randomBytes } from 'node:crypto';
import { all, parseHtml, text } from './parse.mjs';

const TAGS = new Set(('h1 h2 h3 h4 h5 h6 p ul ol li dl dt dd a nav header footer main section article aside div span strong em b i u s small sub sup mark code pre kbd blockquote q cite abbr time br hr '
  + 'table caption thead tbody tfoot tr th td figure figcaption details summary button label input select option optgroup textarea fieldset legend').split(' '));
const VOID = new Set(['br', 'hr', 'input']);
const ATTRS = new Set(['id', 'lang', 'dir', 'title', 'role', 'hidden', 'open', 'type', 'value', 'placeholder', 'for', 'checked', 'selected', 'disabled', 'readonly', 'rows', 'cols', 'colspan', 'rowspan', 'scope', 'start', 'datetime']);
const CLASSES = ['global', 'contains']; // all that the format has; the others are the tool's own

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** An address that opens a page or a website, and nothing else. */
function address(href) {
  const to = href.replace(/[\x00-\x20]+/g, (c) => (/^ +$/.test(c) ? c : '')).trim().replace(/\\/g, '/');
  if (to.startsWith('//')) return `https:${to}`;
  const scheme = to.match(/^([^/?#]*?):/)?.[1];
  return scheme == null || /^(https?|mailto|tel)$/i.test(scheme) ? to : '#';
}

function write(n, change) {
  if (typeof n === 'string') return esc(n);
  if (['title', 'script', 'style'].includes(n.tag)) return '';
  const inside = n.children.map((c) => write(c, change)).join('');
  const other = change?.(n, inside);
  if (other != null) return other;
  if (!TAGS.has(n.tag)) return inside;
  let attrs = '';
  for (const [name, value] of Object.entries(n.attrs)) {
    if (name === 'href' && n.tag === 'a') attrs += ` href="${esc(address(value))}"`;
    else if (name === 'class') { const own = CLASSES.filter((c) => value.split(/\s+/).includes(c)); if (own.length) attrs += ` class="${own.join(' ')}"`; }
    else if (ATTRS.has(name) || /^(data|aria)-[a-z-]+$/.test(name)) attrs += ` ${name}="${esc(value)}"`;
  }
  return `<${n.tag}${attrs}>${VOID.has(n.tag) ? '' : `${inside}</${n.tag}>`}`;
}

/** The language, title and body of a page. The links stay in the order in which the parser counts them. `change` can give other HTML for an element, or alter its attributes. */
export function clean(source, change) {
  const tree = parseHtml(source);
  const one = (tag) => all(tree, (n) => n.tag === tag)[0];
  return { lang: esc(one('html')?.attrs.lang || 'en'), title: esc(text(one('title'))), html: (one('body') ?? tree).children.map((c) => write(c, change)).join('') };
}

// And should something slip through: the browser only runs what carries this number, and sends nothing anywhere else.
// A picture can only be one that is in the page itself: that is the empty icon in render.mjs, so that no browser asks for a favicon.ico and is refused.
export const nonce = randomBytes(16).toString('base64url');
export const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'">`;
