// The experiments feature: the Experiments list, the New Experiment form, the Experiment detail
// screen, the Experiment tiles on Home, and the Experiment API. Other code imports from here only; everything else in this
// folder is internal.
export { ExperimentsPage } from './ExperimentsPage.tsx'
export { ExperimentDetailPage } from './ExperimentDetailPage.tsx'
export { NewExperimentPage } from './NewExperimentPage.tsx'
export { ExperimentTiles } from './components/ExperimentTiles.tsx'
export { CountedMatchScore } from './countedScore.tsx'
export { FEW_GAMES, withCare } from './findings.ts'
export { experimentResultsQuery, useExperiments, useHeadToHead } from './api.ts'
export { bestOrGreatShare } from './moveShares.ts'
export type { Experiment, ExperimentGame, ExperimentResults, SpendEstimate } from './api.ts'
export { STRONGEST_TINT_PERCENT } from './components/ToolUseHeatmap.tsx'
