import { expect, it } from "vitest";
import type { ReducedTrialRow } from "psyflow-web";
import { generateSessionSchedule, summarize } from "../src/utils";

it("matches the desktop plan and balances all delays", () => {
  const plans = generateSessionSchedule(8,[3,6,9,12,15,18],89089);
  expect(plans[0]).toMatchObject({trigram:"XMZ", start_number:367, retention_s:18});
  expect(new Set(plans.map(p=>p.trigram)).size).toBe(48);
});
it("preserves partial credit while excluding practice", () => {
  const rows = [{is_practice:true,letters_correct:3,exact_recall:true},
    {is_practice:false,letters_correct:2,exact_recall:false,recall_timeout:true}] as ReducedTrialRow[];
  expect(summarize(rows)).toMatchObject({exact_accuracy:0, position_accuracy:2/3, timeouts:1});
});
