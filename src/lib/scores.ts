/** The sets of colours for the scores from 1 to 10. The colours are in theme.css. */
export const scoreSets = {
	bronze: 'Wine to green',
	blue: 'Blue to yellow, also for colour blindness',
	porphyry: 'Shades of wine'
} as const;
export type ScoreSet = keyof typeof scoreSets;

export const isScoreSet = (value: string): value is ScoreSet => Object.hasOwn(scoreSets, value);
