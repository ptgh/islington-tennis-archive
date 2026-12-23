import { mappedServices, serviceTerms } from './hub.ts';
import { places } from './places.ts';
import { venues } from './venues.ts';

const prompts = [
  {
    question: 'Which courts can I use for free?',
    answer() {
      const spa = venues.find(v => v.id === 'spa-fields')!;
      return `${spa.name} on Skinner Street has a shared ball court with tennis nets. ${spa.accessNote}\nChecked ${spa.pricesChecked}. [Council park hours](${spa.pricesUrl})`;
    },
  },
  {
    question: 'Where can I play indoors in winter?',
    answer() {
      const centre = venues.find(v => v.id === 'islington-tennis-centre')!;
      return `Try ${centre.name} on Market Road. ${centre.description}\n[${centre.bookingLabel}](${centre.bookingUrl})`;
    },
  },
  {
    question: 'What landmarks are near Highbury Fields?',
    answer() {
      const landmarks = places.filter(p => p.id === 'estorick' || p.id === 'union-chapel');
      return `Look for ${landmarks.map(p => p.name).join(' and ')} near Highbury Fields. Open Places and choose Landmarks to see them on the map.`;
    },
  },
  {
    question: 'How do I find a doubles partner?',
    answer: () => 'Open Tennis hub, choose Play together, then Find a hitting partner. Sign in to browse players who have shared their cards. You can also look for social doubles in Play together.',
  },
];
export const suggestions = prompts.map(p => p.question);

type Answer = { text: string; shopIds?: string[] };
const shops = mappedServices.filter(s => s.kind === 'gear' && s.address && s.id !== 'centre-racquet-hire');

// Only resolve names and location questions here. Stock, hours, access and
// other open-ended questions still go through the regular guide.
function namedShops(query: string) {
  const names = query.replace(/^(?:please )?(?:(?:can|could) you )?(?:where (?:is|are|can i find)|wheres|is|are|show me|show|find|locate|take me to|can i see) /, '')
    .replace(/ please$/, '')
    .replace(/ (?:on (?:this|the|your) map|mapped|located)$/, '')
    .replace(/^the /, '')
    .replace(/ (?:in|at) (?:the )?regents park/, ' regents park');
  if (/^(?:the )?(?:tennis |gear )?shops$/.test(names)) return shops;
  const matches = names.split(' and ').map(name => shops.find(s => {
    const [title, area] = s.name.split(' · ');
    return [title, s.name, area && `${area} shop`, area && `tennis shop ${area}`]
      .some(term => term && serviceTerms(term) === name);
  }));
  return matches.every(s => !!s) ? [...new Set(matches)] : [];
}

/** Answers that the map can give directly, including during a guide outage. */
export function guideAnswer(question: string): Answer | undefined {
  const query = serviceTerms(question);
  const found = namedShops(query);
  if (found.length) {
    const locations = found.map(s => `${s.name.split(' · ')[0]} is at ${s.address}.`).join('\n');
    const confirm = /^(?:is|are|can i) /.test(query) ? 'Yes. ' : '';
    return { text: `${confirm}${locations}\nYou can also find ${found.length === 1 ? 'it' : 'them'} in Tennis hub → Gear.`, shopIds: found.map(s => s.id) };
  }
  const venue = venues.find(v => serviceTerms(v.name) === query.replace(/^(?:where is|show me|find) /, '').replace(/ on (?:this|the) map$/, ''));
  if (venue) return { text: `${venue.name} is at ${venue.address}. ${venue.description}\n[${venue.actionLabel}](${venue.actionUrl})` };

  const prompt = prompts.find(p => serviceTerms(p.question) === query);
  if (prompt) return { text: prompt.answer() };
}
