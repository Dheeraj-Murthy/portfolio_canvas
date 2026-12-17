import data from './data.json';

const out = document.querySelector('#out')!;
const add = (tag: string, textContent: string, parent: Element = out) =>
  parent.appendChild(Object.assign(document.createElement(tag), { textContent }));
const link = (label: string, href: string, parent: Element) =>
  Object.assign(add('a', label, parent), { href });

add('h1', data.character.fullName);
add('p', data.character.level);
link('GitHub', data.github, add('p', ''));
for (const b of data.islands) {
  if (b.id === 'me') continue;
  add('h2', b.name);
  const list = add('ul', '');
  for (const l of 'links' in b && b.links ? b.links : []) link(l.label, l.url, add('li', '', list));
  for (const l of 'lines' in b && b.lines ? b.lines : []) add('li', l, list);
  for (const s of 'stops' in b && b.stops ? b.stops : []) add('li', s.title + ', ' + s.when, list);
}
link('back to the map', './', add('p', ''));
