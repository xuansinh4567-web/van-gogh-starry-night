import manifest from './image-manifest.json';

export const img = (key, size = 'hd') => `/img/${key}-${size}.webp`;
export const aspectOf = key => manifest[key]?.aspect ?? 1.333;

// ---------------------------------------------------------------------------
// The collection hanging on the museum walls (left wall first, then right).
// ---------------------------------------------------------------------------
export const collection = [
  { key: 'starry-full', title: 'The Starry Night', year: 1889, place: 'Saint-Rémy' },
  { key: 'sunflowers', title: 'Sunflowers', year: 1888, place: 'Arles' },
  { key: 'cafe', title: 'Café Terrace at Night', year: 1888, place: 'Arles' },
  { key: 'irises', title: 'Irises', year: 1889, place: 'Saint-Rémy' },
  { key: 'selfportrait', title: 'Self-Portrait', year: 1887, place: 'Paris' },
  { key: 'almond', title: 'Almond Blossom', year: 1890, place: 'Saint-Rémy' },
  { key: 'bedroom', title: 'The Bedroom', year: 1888, place: 'Arles' },
  { key: 'rhone', title: 'Starry Night Over the Rhône', year: 1888, place: 'Arles' },
  { key: 'nightcafe', title: 'The Night Café', year: 1888, place: 'Arles' },
  { key: 'cypresses', title: 'Wheat Field with Cypresses', year: 1889, place: 'Saint-Rémy' },
  { key: 'crows', title: 'Wheatfield with Crows', year: 1890, place: 'Auvers' },
  { key: 'potato', title: 'The Potato Eaters', year: 1885, place: 'Nuenen' },
];
export const endPainting = { key: 'selfpainter', title: 'Self-Portrait as a Painter', year: '1887–88', place: 'Paris' };

// ---------------------------------------------------------------------------
// The chain of paintings the camera travels through after the museum.
// focal: point kept in view when the screen crops the painting ([x, y], y from top).
// into: how the camera reaches the NEXT painting.
//   { type: 'droste', quad: [[x,y] TL, TR, BR, BL] in % of this painting } — dive into a picture inside the picture
//   { type: 'droste', eye: [cx, cy, r, pupil] } — same, opening out of the pupil (centre in %, picture box and pupil radius in % of height)
//   { type: 'tilt' } — the camera tilts up to the sky; the next picture is painted there, sky first, then settles
//   { type: 'match', from: [x, y, r], to: [x, y, r] } — zoom into a round shape that turns into a round shape of the next picture (% , r in % of height)
//   { type: 'ink' } — the next picture blooms through spreading ink, like a Japanese wash
//   { type: 'wind' } — a gust sweeps across carrying petals    { type: 'crows' } — a flock lifts off, the sky clears
//   { type: 'brush', sweep } — the next painting is painted over this one (0 top-down, 1 centre-out, 2 left-right, 3 bottom-up)
// ---------------------------------------------------------------------------
export const chain = [
  {
    key: 'selfpainter', focal: [0.5, 0.42], swatch: '#3f6fb5',
    kicker: '1887–88 · Paris', title: 'Self-Portrait as a Painter', meta: 'Oil on canvas · Van Gogh Museum',
    line: 'Brushes in hand, palette loaded — look closer at the canvas on his easel.',
    content: { type: 'timeline', heading: 'Becoming Vincent', items: [
      ['1853', 'Born on 30 March in Zundert, the Netherlands, eldest son of a pastor.'],
      ['1869', 'At sixteen joins the art dealers Goupil & Cie — The Hague, London, Paris.'],
      ['1880', 'After failing as a preacher among Belgian miners, decides at 27 to become an artist.'],
      ['1886', 'Moves in with his brother Theo in Paris. Impressionism and Japanese prints set his palette ablaze.'],
    ] },
    into: { type: 'droste', quad: [[81, 49.5], [99.5, 46.5], [99.5, 58.5], [81, 61.5]] },
  },
  {
    key: 'bedroom', focal: [0.55, 0.4], swatch: '#e2b93b',
    kicker: 'October 1888 · Arles', title: 'The Bedroom', meta: 'Oil on canvas · Van Gogh Museum',
    line: 'His room in the Yellow House, painted to express “absolute restfulness”. On the wall: portraits of his friends.',
    content: { type: 'timeline', heading: 'The Yellow House', items: [
      ['Feb 1888', 'Leaves Paris for the light of Provence and settles in Arles.'],
      ['Sep 1888', 'Rents the Yellow House, dreaming of a “Studio of the South” for artists.'],
      ['Oct 1888', 'Paul Gauguin arrives. Two months of intense work — and quarrels.'],
      ['Dec 1888', 'A breakdown ends with Vincent cutting off part of his left ear.'],
    ] },
    into: { type: 'droste', quad: [[64.2, 2.0], [68.3, 1.0], [69.3, 11.2], [65.4, 12.6]] },
  },
  {
    key: 'boch', focal: [0.5, 0.33], swatch: '#1f2f78',
    kicker: 'September 1888 · Arles', title: 'Eugène Boch — The Poet', meta: 'Oil on canvas · Musée d’Orsay',
    line: 'Behind his friend he painted infinity: the richest blue he could mix, scattered with stars.',
    content: { type: 'legacy', num: 'I', heading: 'Colour as Emotion',
      text: 'Van Gogh used complementary colours — blue against orange, violet against yellow — not to copy nature but to make us feel. A simple background became “a star in the depths of an azure sky”.' },
    into: { type: 'droste', eye: [53.8, 32.35, 1.35, 0.37] },   // dive into his pupil: the Rhône opens out of it
  },
  {
    key: 'rhone', focal: [0.5, 0.5], swatch: '#f2c14e',
    kicker: 'September 1888 · Arles', title: 'Starry Night Over the Rhône', meta: 'Oil on canvas · Musée d’Orsay',
    line: 'He painted outdoors at night, by gaslight — the Great Bear glittering above the river.',
    content: { type: 'legacy', num: 'II', heading: 'The Living Stroke',
      text: 'Thick impasto and rhythmic, directional brushwork: every stroke carries movement, so the surface of the canvas itself seems to breathe and shimmer.' },
    into: { type: 'tilt' },   // the viewer looks up into the sky, where The Starry Night is painted
  },
  {
    key: 'starry', focal: [0.5, 0.45], swatch: '#2f5fb3',
    kicker: 'June 1889 · Saint-Rémy', title: 'The Starry Night', meta: 'Oil on canvas · MoMA, New York',
    line: 'Painted from memory in the asylum of Saint-Paul — the night sky turned into pure motion.',
    content: { type: 'quote', year: '1889',
      lead: 'In May he voluntarily entered the asylum at Saint-Rémy. Between crises he painted some 150 canvases, among them Irises and this night.',
      quote: 'For my part I know nothing with any certainty, but the sight of the stars makes me dream.', cite: 'Vincent to Theo, 1888' },
    into: { type: 'match', from: [91, 11, 13], to: [56.5, 32.5, 9] },   // the moon turns into a sunflower
  },
  {
    key: 'sunflowers', focal: [0.5, 0.36], swatch: '#e0a526',
    kicker: 'August 1888 · Arles', title: 'Sunflowers', meta: 'Oil on canvas · National Gallery, London',
    line: 'Painted to decorate the room awaiting Gauguin — yellow on yellow, a hymn to the southern sun.',
    content: { type: 'legacy', num: 'III', heading: 'Herald of Modern Art',
      text: 'Fauvism, German Expressionism and abstraction all walk through the door he opened. Matisse, Kirchner and generations after them learned that a painting may follow the heart rather than the eye.' },
    into: { type: 'ink' },   // Japanese ink blooms across the canvas
  },
  {
    key: 'plum', focal: [0.5, 0.45], swatch: '#c8402f',
    kicker: '1887 · Paris', title: 'Flowering Plum Orchard (after Hiroshige)', meta: 'Oil on canvas · Van Gogh Museum',
    line: 'His own copy of a Hiroshige print, with invented calligraphy borders and colours louder than the original.',
    content: { type: 'legacy', num: 'IV', heading: 'A New Way of Seeing',
      text: 'From Japanese woodcuts he learned flat fields of pure colour, bold outlines and daring viewpoints. He collected hundreds of prints and copied Hiroshige by hand, as here.' },
    into: { type: 'wind' },   // a gust carries the plum petals away; the wheat bends behind it
  },
  {
    key: 'crows', focal: [0.5, 0.5], swatch: '#d9a93b',
    kicker: 'July 1890 · Auvers-sur-Oise', title: 'Wheatfield with Crows', meta: 'Oil on canvas · Van Gogh Museum',
    line: 'Vast fields under troubled skies — he wrote that he wanted to express sadness and extreme loneliness.',
    content: { type: 'timeline', heading: 'Auvers, 1890', items: [
      ['May', 'Leaves the asylum for Auvers, near Paris, under the eye of Dr Gachet.'],
      ['70 days', 'Paints about seventy canvases — almost one a day.'],
      ['29 July', 'Dies at 37 from a gunshot wound, with Theo at his side.'],
      ['Jan 1891', 'Theo dies just six months later. They rest side by side in Auvers.'],
    ] },
    into: { type: 'crows' },   // the crows lift off and the storm clears into spring sky
  },
  {
    key: 'almond', focal: [0.5, 0.45], swatch: '#7fb6c2',
    kicker: 'February 1890 · Saint-Rémy', title: 'Almond Blossom', meta: 'Oil on canvas · Van Gogh Museum',
    line: 'A gift for Theo’s newborn son, named Vincent — branches of new life against a spring sky.',
    content: { type: 'stats', heading: 'What He Left Us',
      stats: [[2100, '+', 'artworks in one decade'], [860, '', 'oil paintings'], [800, '+', 'surviving letters'], [10, '', 'years as a painter']],
      text: 'Almost unknown in his lifetime, he became the world’s most beloved painter — thanks above all to Theo’s widow, Jo van Gogh-Bonger, who exhibited his work and published his letters in 1914.' },
    into: { type: 'brush', sweep: 1 },
  },
];

// Scroll budget, in screen-heights of scrolling.
/** the last painting: a modern homage (starry village), brought to life in the shader */
export const finale = { key: 'finale', focal: [0.5, 0.42] };

export const LEN = { paintIn: 1.1, walk: 5, approach: 2.6, hold: 0.85, droste: 1.4, tilt: 1.8, match: 1.7, ink: 1.4, wind: 1.4, crows: 2.0, brush: 1.2, exit: 2.2 };
