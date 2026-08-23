import { PythonRandom, type ReducedTrialRow } from "psyflow-web";

export const CONSONANTS = [..."BCDFGHJKLMNPQRSTVWXZ"] as const;
export const RETENTION_INTERVALS = [3, 6, 9, 12, 15, 18] as const;

export interface TrialPlan {
  condition: string;
  condition_id: string;
  retention_s: number;
  decrement: 3 | 4;
  trigram: string;
  start_number: number;
  item_id: string;
  is_practice: boolean;
  trial_index_in_block: number;
}

function candidateTrigrams(): string[] {
  const result: string[] = [];
  for (const first of CONSONANTS) {
    for (const second of CONSONANTS) {
      for (const third of CONSONANTS) {
        if (new Set([first, second, third]).size === 3) result.push(`${first}${second}${third}`);
      }
    }
  }
  return result;
}

function trigramSequence(count: number, rng: PythonRandom): string[] {
  const candidates = rng.shuffle(candidateTrigrams());
  const chosen: string[] = [];
  while (chosen.length < count) {
    const previous = new Set(chosen.at(-1) ?? "");
    const nextIndex = candidates.findIndex((value) => [...value].every((letter) => !previous.has(letter)));
    if (nextIndex < 0) throw new Error("Unable to construct non-overlapping trigram sequence");
    chosen.push(candidates.splice(nextIndex, 1)[0]);
  }
  return chosen;
}

function sampleRange(start: number, stop: number, count: number, rng: PythonRandom): number[] {
  const width = stop - start;
  if (count > width) throw new Error("Sample larger than population");
  const selected = new Set<number>();
  const result: number[] = [];
  while (result.length < count) {
    let offset = rng.randBelow(width);
    while (selected.has(offset)) offset = rng.randBelow(width);
    selected.add(offset);
    result.push(start + offset);
  }
  return result;
}

export function generateSessionSchedule(
  totalBlocks: number,
  retentionIntervals: number[],
  seed: number
): TrialPlan[] {
  if (retentionIntervals.join(",") !== RETENTION_INTERVALS.join(",")) {
    throw new Error("Classic Brown-Peterson schedule requires 3, 6, 9, 12, 15, and 18 seconds");
  }
  if (totalBlocks % 2 !== 0) throw new Error("An even block count is required to balance decrement 3 and 4");

  const rng = new PythonRandom(seed);
  const totalTrials = totalBlocks * retentionIntervals.length;
  const trigrams = trigramSequence(totalTrials, rng);
  const startNumbers = sampleRange(300, 1000, totalTrials, rng);
  const schedule: TrialPlan[] = [];
  let itemIndex = 0;

  for (let blockIndex = 0; blockIndex < totalBlocks; blockIndex += 1) {
    const blockIntervals = rng.shuffle([...retentionIntervals]);
    for (let trialIndex = 0; trialIndex < blockIntervals.length; trialIndex += 1) {
      const retention = blockIntervals[trialIndex];
      const intervalIndex = retentionIntervals.indexOf(retention);
      const decrement = (blockIndex + intervalIndex) % 2 === 0 ? 3 : 4;
      const conditionId = `retention_${retention}s_step_${decrement}`;
      schedule.push({
        condition: conditionId,
        condition_id: conditionId,
        retention_s: retention,
        decrement,
        trigram: trigrams[itemIndex],
        start_number: startNumbers[itemIndex],
        item_id: `bp_${String(itemIndex + 1).padStart(3, "0")}`,
        is_practice: false,
        trial_index_in_block: trialIndex
      });
      itemIndex += 1;
    }
  }
  validateSchedule(schedule, totalBlocks, retentionIntervals);
  return schedule;
}

export function generatePracticeSchedule(seed: number): TrialPlan[] {
  const rng = new PythonRandom(seed);
  const trigrams = trigramSequence(2, rng);
  const numbers = sampleRange(300, 1000, 2, rng);
  return [
    {
      condition: "practice_3s_step_3",
      condition_id: "practice_3s_step_3",
      retention_s: 3,
      decrement: 3,
      trigram: trigrams[0],
      start_number: numbers[0],
      item_id: "practice_01",
      is_practice: true,
      trial_index_in_block: 0
    },
    {
      condition: "practice_6s_step_4",
      condition_id: "practice_6s_step_4",
      retention_s: 6,
      decrement: 4,
      trigram: trigrams[1],
      start_number: numbers[1],
      item_id: "practice_02",
      is_practice: true,
      trial_index_in_block: 1
    }
  ];
}

export function validateSchedule(schedule: TrialPlan[], totalBlocks: number, intervals: number[]): void {
  if (schedule.length !== totalBlocks * intervals.length) throw new Error("Unexpected scored-trial count");
  if (new Set(schedule.map((plan) => plan.trigram)).size !== schedule.length) throw new Error("Trigrams must be unique");
  if (new Set(schedule.map((plan) => plan.start_number)).size !== schedule.length) throw new Error("Starting numbers must be unique");
  for (let index = 1; index < schedule.length; index += 1) {
    if ([...schedule[index - 1].trigram].some((letter) => schedule[index].trigram.includes(letter))) {
      throw new Error("Successive scored trigrams must not share letters");
    }
  }
  for (let blockIndex = 0; blockIndex < totalBlocks; blockIndex += 1) {
    const block = schedule.slice(blockIndex * intervals.length, (blockIndex + 1) * intervals.length);
    if (block.map((plan) => plan.retention_s).sort((a, b) => a - b).join(",") !== intervals.join(",")) {
      throw new Error(`Block ${blockIndex + 1} does not contain every retention interval`);
    }
    if (block.filter((plan) => plan.decrement === 3).length !== 3) throw new Error("Decrement balance failed");
  }
  for (const interval of intervals) {
    const subset = schedule.filter((plan) => plan.retention_s === interval);
    if (subset.filter((plan) => plan.decrement === 3).length !== subset.length / 2) {
      throw new Error(`Retention ${interval}s is not balanced across decrement steps`);
    }
  }
}

const asBoolean = (value: unknown) => value === true || String(value).toLowerCase() === "true";

export function summarize(rows: ReducedTrialRow[], blockId?: string) {
  const scored = rows.filter(
    (row) => !asBoolean(row.is_practice) && (!blockId || String(row.block_id) === blockId)
  );
  const exactCount = scored.filter((row) => asBoolean(row.exact_recall)).length;
  const lettersCorrect = scored.reduce((total, row) => total + Number(row.letters_correct ?? 0), 0);
  return {
    completed: scored.length,
    exact_accuracy: scored.length ? exactCount / scored.length : 0,
    position_accuracy: scored.length ? lettersCorrect / (3 * scored.length) : 0,
    timeouts: scored.filter((row) => asBoolean(row.recall_timeout)).length
  };
}

