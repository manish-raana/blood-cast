// Moves that are heard as well as seen: when the drums are clicked, when the pointer lands, when the film is pulled. Nothing in here
// draws, so the score can read it too.

/** Which cells of the drum machine are clicked, and when: [frame, row, step]. The beat they make goes on until the film is over. */
export const CLICKS = [[390, 0, 1], [420, 1, 5], [450, 0, 11], [480, 1, 13], [495, 2, 15], [510, 2, 11], [525, 2, 7], [540, 2, 3], [570, 3, 1]];

/** Where the pointer lands on the stage: [frame, x, how high the hop was, z]. It lands on beats and half beats. */
export const HOPS = [[1290, 0, 0, 1.9], [1306, 0.0, 0.35, 1.9], [1335, -6.3, 2.0, 1.9], [1350, -5.0, 1.0, 1.9], [1365, -3.1, 1.05, 1.9], [1380, -1.2, 1.05, 1.9], [1395, 0.8, 1.05, 1.9], [1410, 2.8, 1.05, 1.9], [1425, 4.7, 1.0, 1.9], [1440, 6.35, 0.95, 1.9], [1456, 4.9, 0.55, 1.9], [1470, 6.7, 0.7, 1.9], [1515, 0, 3.4, 2.3], [1545, 0, 0.25, 2.3]];

/** When the film strip is pulled one frame on. */
export const PULLS = [2010, 2040, 2055, 2070, 2085, 2100, 2115, 2130, 2145, 2160, 2175];
