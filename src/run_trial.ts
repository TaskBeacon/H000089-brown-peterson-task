import {
  set_trial_context,
  type StimBank,
  type StimUnit,
  type TaskSettings,
  type TrialBuilder,
  type TrialSnapshot
} from "psyflow-web";

import type { TrialPlan } from "./utils";

type SettingsView = TaskSettings & Record<string, unknown>;

function numberSetting(settings: SettingsView, key: string, fallback: number): number {
  const value = Number(settings[key]);
  return Number.isFinite(value) ? value : fallback;
}

function triggerMap(settings: SettingsView): Record<string, number> {
  const triggers = settings.triggers as Record<string, unknown>;
  return ((triggers?.map && typeof triggers.map === "object") ? triggers.map : triggers) as Record<string, number>;
}

function responseOf(snapshot: TrialSnapshot, position: number): string | null {
  const value = snapshot.units[`recall_position_${position}`]?.response;
  return value == null ? null : String(value).toUpperCase();
}

function recallElapsed(snapshot: TrialSnapshot, positions: number): number {
  let elapsed = 0;
  for (let position = 1; position <= positions; position += 1) {
    const rt = Number(snapshot.units[`recall_position_${position}`]?.rt);
    if (Number.isFinite(rt)) elapsed += rt;
  }
  return elapsed;
}

export function runTrial(
  trial: TrialBuilder,
  plan: TrialPlan,
  options: { settings: SettingsView; stimBank: StimBank }
): TrialBuilder {
  const { settings, stimBank } = options;
  const triggers = triggerMap(settings);
  const encodingDuration = numberSetting(settings, "encoding_duration", 1.5);
  const recallWindow = numberSetting(settings, "recall_window", 15);
  const feedbackDuration = numberSetting(settings, "feedback_duration", 1);
  const itiDuration = numberSetting(settings, "iti_duration", 0.75);
  const recallKeys = (settings.recall_keys as unknown[]).map(String);

  trial.setTrialState("subject_id", settings.subject_id);
  trial.setTrialState("run_mode", settings.preview_mode === "demo" ? "demo" : "human");
  trial.setTrialState("phase", "recall");
  Object.entries(plan).forEach(([key, value]) => trial.setTrialState(key, value));
  trial.setTrialState("block_idx", Number(String(trial.block_id ?? "").replace(/\D/g, "")) - 1 || 0);

  const context = (
    unit: StimUnit,
    phase: string,
    duration: number,
    validKeys: string[],
    stimId: string,
    extras: Record<string, unknown> = {}
  ) => set_trial_context(unit, {
    trial_id: trial.trial_id,
    phase,
    deadline_s: duration,
    valid_keys: validKeys,
    block_id: trial.block_id,
    condition_id: plan.condition_id,
    task_factors: { ...plan, stage: phase, ...extras },
    stim_id: stimId
  });

  const encoding = trial.unit("encoding").addStim(
    stimBank.get_and_format("encoding_trigram", { trigram: plan.trigram }),
    stimBank.get_and_format("encoding_number", { start_number: plan.start_number }),
    stimBank.get_and_format("encoding_step", { decrement: plan.decrement })
  );
  context(encoding, "encoding", encodingDuration, [], "encoding_display");
  encoding.show({ duration: encodingDuration, onset_trigger: triggers[`encoding_${plan.retention_s}s`] }).to_dict();

  const distractor = trial.unit("distractor").addStim(
    stimBank.get("counting_fixation"),
    stimBank.get("metronome_ticks")
  );
  context(distractor, "distractor", plan.retention_s, [], "counting_fixation_metronome");
  distractor.show({ duration: plan.retention_s, onset_trigger: triggers[`distractor_${plan.retention_s}s`] }).to_dict();

  for (let position = 1; position <= 3; position += 1) {
    const label = `recall_position_${position}`;
    const target = plan.trigram[position - 1].toLowerCase();
    const duration = (snapshot: TrialSnapshot) => Math.max(0.001, recallWindow - recallElapsed(snapshot, position - 1));
    const recall = trial.unit(label).addStim(
      stimBank.get("recall_cue"),
      (snapshot) => {
        const typed = Array.from({ length: position - 1 }, (_, index) => responseOf(snapshot, index + 1))
          .filter((value): value is string => value !== null)
          .join(" ") || "_";
        return stimBank.get_and_format("recall_entry", { position, typed });
      }
    );
    context(recall, "recall", recallWindow, recallKeys, "recall_entry", {
      serial_position: position,
      correct_key: target
    });
    if (position > 1) recall.when((snapshot) => responseOf(snapshot, position - 1) !== null);
    recall.captureResponse({
      keys: recallKeys,
      correct_keys: [target],
      duration,
      onset_trigger: position === 1 ? triggers.recall_cue : null,
      response_trigger: triggers.letter_response,
      timeout_trigger: triggers.recall_timeout,
      terminate_on_response: true
    }).to_dict();
  }

  if (plan.is_practice) {
    const feedback = trial.unit("practice_feedback").addStim((snapshot) => {
      const response = [1, 2, 3].map((position) => responseOf(snapshot, position) ?? "").join("");
      const exact = response === plan.trigram;
      return stimBank.get_and_format(exact ? "feedback_correct" : "feedback_incorrect", {
        target: plan.trigram,
        response: response || "无作答"
      });
    });
    context(feedback, "practice_feedback", feedbackDuration, [], "practice_feedback");
    feedback.show({
      duration: feedbackDuration,
      onset_trigger: (snapshot) => {
        const response = [1, 2, 3].map((position) => responseOf(snapshot, position) ?? "").join("");
        return response === plan.trigram ? triggers.feedback_correct : triggers.feedback_incorrect;
      }
    }).to_dict();
  }

  const iti = trial.unit("iti").addStim(stimBank.get("fixation"));
  context(iti, "iti", itiDuration, [], "fixation");
  iti.show({ duration: itiDuration, onset_trigger: triggers.iti }).to_dict();

  trial.finalize((snapshot, _runtime, helpers) => {
    const responseLetters = [1, 2, 3].map((position) => responseOf(snapshot, position));
    const recalled = responseLetters.filter((value): value is string => value !== null).join("");
    const responseRts = [1, 2, 3].filter(position => responseOf(snapshot, position) !== null)
      .map((position) => snapshot.units[`recall_position_${position}`]?.rt)
      .filter((rt): rt is number => typeof rt === "number" && Number.isFinite(rt));
    const positionCorrect = [0, 1, 2].map((index) => responseLetters[index] === plan.trigram[index]);
    const recallComplete = responseLetters.every((value) => value !== null);
    const exactRecall = recallComplete && recalled === plan.trigram;
    const recallTimeout = !recallComplete;
    helpers.setTrialState("recalled_trigram", recalled);
    helpers.setTrialState("response_letters", responseLetters.filter((value) => value !== null));
    helpers.setTrialState("response_rts", responseRts);
    helpers.setTrialState("recall_latency_s", responseRts.length && responseRts.length === recalled.length ? responseRts.reduce((a, b) => a + b, 0) : null);
    helpers.setTrialState("position_1_correct", positionCorrect[0]);
    helpers.setTrialState("position_2_correct", positionCorrect[1]);
    helpers.setTrialState("position_3_correct", positionCorrect[2]);
    helpers.setTrialState("letters_correct", positionCorrect.filter(Boolean).length);
    helpers.setTrialState("recall_complete", recallComplete);
    helpers.setTrialState("recall_timeout", recallTimeout);
    helpers.setTrialState("exact_recall", exactRecall);
    helpers.setTrialState("correct", exactRecall);
    helpers.setTrialState("outcome", exactRecall ? "correct" : recallTimeout ? "timeout" : "incorrect");
  });
  return trial;
}

export { runTrial as run_trial };
export default runTrial;
