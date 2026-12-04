// 1 inch = 1440 twips
export const inch = (inches: number) => Math.round(inches * 1440);

export const PAPER_SIZES = {
  "6x9": { width: inch(6), height: inch(9), name: "6 x 9 inch (Trade)" },
  "5x8": { width: inch(5), height: inch(8), name: "5 x 8 inch (Novel)" },
  "A5": { width: 8390, height: 11906, name: "A5 (148 x 210 mm)" },
  "A4": { width: 11906, height: 16838, name: "A4 (Standard)" },
};
export type PaperSizeKey = keyof typeof PAPER_SIZES;

