// Orthographic marks for the silhouettes in headgear, tailoring and
// transducers. One outer cut, material, and contrasting inlay per kind.
const designMarks=[
  // Wrist modules
  ['#cb8551','M28 12A13 13 0 1 0 19 29l-2-5A8 8 0 1 1 23 14Z','M16 5v4M5 16h4m7 7v4m-6-15 6 4 9-9'],
  ['#cf9e60','M3 25V5h3v14h3V8h3v11h3V4h3v15h3V8h3v11h3V6h2v19l-7 4H9Z','M6 22h20M16 10v7'],
  ['#8bbcc6','M3 3h7v16l6 4 6-4V3h7v19l-13 9L3 22Z','M7 6v14l9 6 9-6V6M16 8v9'],
  ['#d08251','M8 3h16l6 9v9l-7 8H9l-7-8v-9Z','M12 8h8l6 8-6 8h-8l-6-8Zm1 8h6'],
  ['#b2b7e6','M16 14 7 8 16 2l9 6ZM14 17 10 29l-8-9 3-9ZM19 16l11-3-1 11-11 5Z','M10 8l6-3 5 3M5 15l1 5 3 4m12 1 5-3 1-5'],
  ['#e1ba62','M12 10l10-8-1 11 9 10-11-2-10 9 2-12L2 9Z','M7 11l9 5 3-8m5 12-8-4-4 8'],
  ['#90c5a1','M4 13Q16-9 28 13l-6 2Q16 6 10 15ZM4 19Q16 41 28 19l-6-2q-6 9-12 0Z','M8 11q8-11 16 0M8 21q8 11 16 0M14 16h4'],
  ['#b29ad4','M16 1 31 28H1Z','M16 8l9 16H7Zm0 8v4'],
  ['#799bc7','M13 2C-2 2-2 30 13 30l-1-8c-5-3-5-9 0-12ZM19 2c15 0 15 28 0 28l1-8c5-3 5-9 0-12Z','M10 6q-10 10 0 20M22 6q10 10 0 20M14 16h4'],
  ['#95cdd4','M15 2l6 6 8 1-3 9 2 7-9-1-5 6-5-7-7-1 4-8-2-7 8 1Z','M16 7l7 5v8l-7 5-7-5v-8Zm-3 9h6'],
  // Headgear
  ['#bb9168','M4 25 6 10l8-6 8 3 6 8v11L6 28Z','M5 19l22-2M9 22l6-1'],
  ['#b68770','M5 22V10l7-6h10l6 8v9l-12-2-14 6Z','M6 16l20-2M11 9l4 2'],
  ['#94a38c','M5 10 9 5l7-2 9 4 3 8-3 11-9 4-10-4Z','M5 14l4-4 6 1-1 7H8Zm12-3 6-1 4 4-3 4h-6ZM9 22l14 2'],
  ['#80adbd','M4 20V9l7-6h10l7 6v16h-5V15H9v10H4Z','M8 11h10M6 18v4m20-4v4M10 5h12'],
  ['#7aa299','M4 13a12 11 0 1 1 24 0v9l-7 7H11l-7-7Z','M7 12q9-7 18 0v6H7ZM9 23h7'],
  ['#c5a072','M5 12 9 5l12-1 6 8 4 3v3h-5v9h-5V17H11v10H6v-9H2v-3Z','M3 15h26M12 8h8'],
  ['#a594b2','M4 12 8 5h16l4 7-2 12-6 5-2-6h-4l-2 6-6-5Z','M6 11h20l-4 7H10ZM9 7h12'],
  ['#bfc9c9','M5 8 10 3h12l5 5 3 5v9l-7 7H9l-7-7v-9Z','M8 11q8-7 16 0v8l-8 5-8-5ZM5 14v4m22-4v4'],
  ['#b39479','M3 11 7 4h17l3 5h4v8h-3v6l-7 6H10l-6-6Z','M7 11h14v6H7Zm17 0h4v3h-4ZM10 23h12'],
  ['#9caec2','M2 14 6 5l7-3h6l7 3 4 9-3 10-8 6h-6l-8-6Z','M5 12q11-7 22 0l-4 10-7 3-7-3ZM12 6h8'],
  // Coats and pressure suits
  ['#b69c81','M4 11 12 5l4 4 4-4 9 7-1 8h-5l-1 10-8-2-7 1 2-10H4Z','M11 9l6 6-3 12M9 17h3'],
  ['#c78c66','M3 8 12 5l4 5 4-5 8 5 2 10h-6v8H8v-8H2Z','M10 8l10 19m-8-11H8v4h5m5-4h5v4h-4'],
  ['#9aab79','M3 10 9 6l1-3h13v3l6 5v11h-5v7H8v-7H3Z','M11 7h10M7 12h18M8 18h16M9 23h14M14 11v17'],
  ['#969eb7','M3 16V9l6-5 7 4 4-3 7 5 2 10h-6v8H8V17Z','M9 12l14 3M9 17l14 3M9 22l14 3'],
  ['#8fb8b4','M2 9 9 4l7 4 7-4 7 5v10h-7v10H9V19H2Z','M6 9l10 7L26 9M16 16v9m3-7h4v4h-4Z'],
  ['#c48666','M3 7 9 3l8 5 6-2 6 8-3 6h-3v9H8V17H3Z','M7 8l9 9 8-7M9 17h5v6H9Zm8 3v7'],
  ['#97a3b2','M2 7 12 4v3h8V4l10 3v12h-5v10H7V19H2Z','M7 12h18v7H7ZM12 13v5m8-5v5M10 24h12'],
  ['#859ca9','M2 10 8 5V2h4v4h8V2h4v3l6 5v11h-6v8H8v-8H2Z','M8 12l16 2M8 17l16 2M8 22l16 2M5 10v5m22-5v5'],
  ['#b093a6','M1 8 9 3l7 2 7-2 8 5v13h-7v8H8v-8H1Z','M6 10l10 6 10-6M16 8v19M5 15v2m22-2v2'],
  ['#aec4c9','M1 10 6 4l5 2 1-4h8l1 4 5-2 5 6v12h-6v7H7v-7H1Z','M5 9l11 6 11-6M6 13l6 5v6l4 2 4-2v-6l6-5M14 20h4M4 16v3m24-3v3'],
  // Second line and guard
  ['#cfb3ff','M2 12 9 5l6 2 6-4 9 12-9 14-6-4-6 2-7-7 4-4Z','M7 10l6 6-6 6M16 9l7 7-7 7M12 16h7'],
  ['#68ddce','M2 8 16 2l14 6-2 12-5 6-7 4-7-4-5-6Z','M6 10l10-4 10 4-2 9-8 7-8-7ZM16 11v9M11 15h10']
].map(([ink,cut,inlay])=>[ink,'<path d="'+cut+'" fill="currentColor" fill-opacity=".29"/>'+
  '<path d="'+inlay+'" stroke-width="2.1" fill="none" stroke="#131d28"/><path d="'+inlay+'" fill="none" stroke-width="1.25" stroke="#eee0bf"/>'])
