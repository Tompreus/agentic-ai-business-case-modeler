import type { Inputs, ModelResult } from '../engine/types';

export type Update = (fn: (draft: Inputs) => void) => boolean;

export type TabKey = 'dashboard' | 'units' | 'usecase' | 'assumptions' | 'llm' | 'rollout' | 'scenarios' | 'sensitivity' | 'qualitative' | 'decision' | 'method';

export interface TabProps {
  inputs: Inputs;
  result: ModelResult;
  update: Update;
  go: (t: TabKey) => void;
}
