/**
 * The six judging criteria and their weights.
 *
 * Entrants are shown these on /contests/invent and the official rules
 * publish them, so the judging form must score against exactly these
 * and nothing else. One definition, imported by all three, is what
 * keeps the public promise and the admin form from drifting apart.
 */
export interface Criterion {
  key: "originality" | "printability" | "gameplay" | "commercial" | "sphericalFit" | "assembly";
  label: string;
  weight: number;
  /** The question a judge is actually answering. */
  question: string;
}

export const JUDGING_CRITERIA: Criterion[] = [
  { key: "originality",  label: "Originality and creativity",   weight: 25,
    question: "Is this something nobody has made before?" },
  { key: "printability", label: "3D-printing feasibility",      weight: 25,
    question: "Could it actually be manufactured on commercial 3D printers?" },
  { key: "gameplay",     label: "Gameplay and entertainment",   weight: 20,
    question: "Is it genuinely fun, with a clear objective?" },
  { key: "commercial",   label: "Commercial potential",         weight: 15,
    question: "Would people want to own and play it?" },
  { key: "sphericalFit", label: "Spherical design integration", weight: 10,
    question: "Does the sphere matter, or could it be flat?" },
  { key: "assembly",     label: "Ease of assembly",             weight: 5,
    question: "Do the components fit together reliably?" },
];

/** 100, by construction — asserted so a weight change cannot pass unnoticed. */
export const TOTAL_WEIGHT = JUDGING_CRITERIA.reduce((a, c) => a + c.weight, 0);
