// The letters the film can use, by the name the code calls them: type('black', 'HELLO', ...).
// Use the product's own typeface when its licence allows it. Files can be .woff2, .ttf or .otf, variable or not. Most open
// fonts are one `npm i -D @fontsource/<name>` or `@fontsource-variable/<name>` away. Then: npm run fonts.
// `axes` are the settings of a variable font: wght, and in some wdth, opsz or slnt. `features` are the letters it keeps in reserve, such as
// ['tnum'] for figures that are all as wide as each other, which a table or a number that counts needs. A wrong one gets you the list.
// A @fontsource-variable package has a file for each set of axes: `-wght-` has weight only, `-wdth-` weight and width, `-standard-` or `-full-` more.
// Put each font's licence in assets/fonts.
const inter = 'node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2';
const mono = 'node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2';

export const faces = {
  black: { file: inter, axes: { opsz: 32, wght: 900 } }, // words that fill the frame
  bold: { file: inter, axes: { opsz: 32, wght: 780 } }, // the name
  semi: { file: inter, axes: { opsz: 32, wght: 600 } }, // lines
  ui: { file: inter, axes: { opsz: 14, wght: 440 } }, // text in windows: regular, medium and semibold
  uim: { file: inter, axes: { opsz: 14, wght: 540 } },
  uis: { file: inter, axes: { opsz: 14, wght: 640 } },
  mono: { file: mono, axes: { wght: 480 }, kern: false },
  monob: { file: mono, axes: { wght: 720 }, kern: false },
};
/** Letters beyond plain ASCII and … • · × — ’ “ ” ©. */
export const extra = '';
/** Letters that change weight or width while you watch: one variable font at two stops or more. For Flex in kit/flex.js. */
export const flex = {
  swell: { file: inter, stops: [{ opsz: 32, wght: 100 }, { opsz: 32, wght: 900 }] },
};
