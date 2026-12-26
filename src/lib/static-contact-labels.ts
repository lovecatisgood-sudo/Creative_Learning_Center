import routes from "./approved-phone-routes.json";

const oldNumber = "+66 095 241 3028";
const correctedNumber = "+66 95 241 3028";
const prefix = '<a href="tel:+66952413028"';

export function approvedDocument(path: string) {
  return Object.prototype.hasOwnProperty.call(routes.static, path)
    ? routes.static[path as keyof typeof routes.static]
    : undefined;
}

export function formatCallLabels(path: string, html: string): string {
  const page = approvedDocument(path);
  if (!page || !html.includes(`<link rel="canonical" href="https://creative.siamesecat.cafe${path}">`)) return html;
  const footer = html.indexOf('<footer class="site-footer"');
  const end = html.indexOf("</footer>", footer);
  if (footer < 0 || end < 0 || html.lastIndexOf('<footer class="site-footer"') !== footer) return html;
  const footerLinks = ["", " data-phone"].map(attr => prefix + attr + ">" + oldNumber + "</a>");
  const matches = footerLinks.filter(link => html.includes(link));
  if (matches.length !== 1) return html;
  const link = matches[0];
  const position = html.indexOf(link);
  if (position < footer || position >= end || position !== html.lastIndexOf(link)) return html;

  let result = html.replace(link, link.replace(oldNumber, correctedNumber));
  if (page.contact) {
    const label = path === "/EN/contact" ? "Telephone" : "โทรศัพท์";
    const card = prefix + "><strong>" + label + "</strong><span>" + oldNumber + "</span></a>";
    const index = html.indexOf(card);
    if (index < 0 || index >= footer || index !== html.lastIndexOf(card)) return html;
    result = result.replace(card, card.replace(oldNumber, correctedNumber));
  }
  return result;
}
