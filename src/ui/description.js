import { Link } from '@camunda/design-system';

const ANCHOR_PATTERN = /<a\s+[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi;

/**
 * Render the description of a template field, turning `<a href>` into links.
 * Only http(s) links are linkified. Everything else is rendered as escaped
 * text, so no markup injects.
 *
 * @param {string} description
 *
 * @return {Array<string|JSX.Element>}
 */
export function renderDescription(description) {
  const nodes = [];

  let lastIndex = 0;
  let key = 0;

  for (const match of description.matchAll(ANCHOR_PATTERN)) {
    const [ full, href, text ] = match;

    if (match.index > lastIndex) {
      nodes.push(description.slice(lastIndex, match.index));
    }

    if (/^https?:\/\//i.test(href)) {
      nodes.push(
        <Link inline key={ key++ } href={ href } target="_blank" rel="noopener noreferrer">{ text }</Link>
      );
    } else {
      nodes.push(text);
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < description.length) {
    nodes.push(description.slice(lastIndex));
  }

  return nodes;
}
