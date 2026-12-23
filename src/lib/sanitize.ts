/** قائمة سماح صارمة لمحتوى المحرر: لا سمات ولا نصوص برمجية ولا روابط غير https */
const OK = new Set(['P', 'DIV', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'H2', 'H3', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'SPAN', 'MARK', 'A']);
export function clean(html: string): string {
  const src = new DOMParser().parseFromString(html || '', 'text/html'), out = document.implementation.createHTMLDocument('');
  const walk = (n: Node, to: Node) => n.childNodes.forEach(c => {
    if (c.nodeType === 3) to.appendChild(out.createTextNode(c.nodeValue || ''));
    else if (c.nodeType === 1) {
      const e = c as Element; if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'TEMPLATE', 'SVG', 'MATH'].includes(e.tagName.toUpperCase())) return;
      if (OK.has(e.tagName)) { const x = out.createElement(e.tagName); if (e.tagName === 'A') { const h = e.getAttribute('href') || ''; if (/^https?:\/\//i.test(h)) { x.setAttribute('href', h); x.setAttribute('target', '_blank'); x.setAttribute('rel', 'noopener noreferrer'); } } walk(e, x); to.appendChild(x); } else walk(e, to);
    }
  }); walk(src.body, out.body); return out.body.innerHTML;
}
export const plain = (html: string) => (html || '').replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
export const safeUrl = (u: string) => (/^https?:\/\//i.test(u || '') ? u : /^[\w-]+(\.[\w-]+)+/.test(u || '') ? 'https://' + u : '');
