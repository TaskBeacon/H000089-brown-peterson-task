import {
  StimBank,
  SubInfo,
  TaskSettings,
  TrialBuilder,
  mountTaskApp,
  preloadPsyflowAudio,
  next_trial_id,
  parsePsyflowConfig,
  reset_trial_counter,
  set_trial_context,
  type CompiledTrial,
  type ReducedTrialRow
} from "psyflow-web";

import { runTrial } from "./src/run_trial";
import { generatePracticeSchedule, generateSessionSchedule, summarize, type TrialPlan } from "./src/utils";

type SettingsView = TaskSettings & Record<string, unknown>;
const TASK_ID = "H000089-brown-peterson-task";

async function loadConfig() {
  const response = await fetch(new URL("./config/config.yaml", import.meta.url));
  if (!response.ok) throw new Error(`Failed to load config: ${response.status} ${response.statusText}`);
  const parsed = parsePsyflowConfig(await response.text(), import.meta.url);
  const ticks = parsed.stim_config.metronome_ticks;
  if (ticks.type !== "sound") throw new Error("Expected a metronome sound");
  ticks.file = new URL("./assets/audio/metronome_2hz_18s.wav", import.meta.url).href;
  await preloadPsyflowAudio([ticks]);
  return parsed;
}

function waitScreen(
  stimBank: StimBank,
  id: string,
  stimId: string,
  trialIndex: number,
  values?: (rows: ReducedTrialRow[]) => Record<string, unknown>
): CompiledTrial {
  const trial = new TrialBuilder({ trial_id: id, block_id: id, trial_index: trialIndex, condition: id });
  const unit = trial.unit(id).addStim(
    values ? (_snapshot, runtime) => stimBank.get_and_format(stimId, values(runtime.getReducedRows())) : stimBank.get(stimId)
  );
  set_trial_context(unit, {
    trial_id: id,
    phase: id,
    deadline_s: null,
    valid_keys: ["space"],
    block_id: id,
    condition_id: id,
    task_factors: { stage: id },
    stim_id: stimId
  });
  unit.waitAndContinue({ keys: ["space"] });
  return trial.excludeFromReduced().build();
}

function compileTrial(settings: SettingsView, stimBank: StimBank, plan: TrialPlan, blockId: string): CompiledTrial {
  const trial = new TrialBuilder({
    trial_id: next_trial_id(),
    block_id: blockId,
    trial_index: plan.trial_index_in_block,
    condition: plan.condition_id
  });
  runTrial(trial, plan, { settings, stimBank });
  return trial.build();
}

export function buildTrials(settings: SettingsView, stimBank: StimBank): CompiledTrial[] {
  reset_trial_counter();
  const seed = Number(settings.plan_seed);
  const totalBlocks = Number(settings.total_blocks);
  const trialsPerBlock = Number(settings.trial_per_block);
  const intervals = (settings.retention_intervals_s as unknown[]).map(Number);
  const practice = generatePracticeSchedule(seed + 101);
  const scored = generateSessionSchedule(totalBlocks, intervals, seed);
  const trials: CompiledTrial[] = [waitScreen(stimBank, "instruction_general", "instruction_general", -3)];

  practice.forEach((plan) => trials.push(compileTrial(settings, stimBank, plan, "practice")));
  trials.push(waitScreen(stimBank, "scored_instruction", "scored_instruction", -2));

  for (let blockIndex = 0; blockIndex < totalBlocks; blockIndex += 1) {
    const blockId = `block_${String(blockIndex + 1).padStart(2, "0")}`;
    const block = scored.slice(blockIndex * trialsPerBlock, (blockIndex + 1) * trialsPerBlock);
    block.forEach((plan) => trials.push(compileTrial(settings, stimBank, plan, blockId)));
    if (blockIndex < totalBlocks - 1) {
      trials.push(waitScreen(stimBank, `block_break_${blockIndex + 1}`, "block_break", 9000 + blockIndex, (rows) => {
        const result = summarize(rows, blockId);
        return {
          block_num: blockIndex + 1,
          total_blocks: totalBlocks,
          accuracy: `${(result.exact_accuracy * 100).toFixed(1)}%`
        };
      }));
    }
  }
  trials.push(waitScreen(stimBank, "good_bye", "good_bye", 9999, (rows) => {
    const result = summarize(rows);
    return {
      exact_accuracy: `${(result.exact_accuracy * 100).toFixed(1)}%`,
      position_accuracy: `${(result.position_accuracy * 100).toFixed(1)}%`,
      timeouts: result.timeouts
    };
  }));
  return trials;
}

export async function main(root: HTMLElement) {
  const parsed = await loadConfig();
  const settings = TaskSettings.from_dict(parsed.task_config) as SettingsView;
  settings.triggers = parsed.trigger_config;
  const stimBank = new StimBank(parsed.stim_config);
  return mountTaskApp({
    root,
    task_id: TASK_ID,
    task_name: "Brown-Peterson Task",
    task_description: "Browser companion for canonical T000089, preserving six filled retention intervals, paced backward counting, serial consonant recall, and positional scoring.",
    settings,
    subInfo: new SubInfo(parsed.subform_config),
    stimBank,
    buildTrials: () => buildTrials(settings, stimBank)
  });
}

export default main;
