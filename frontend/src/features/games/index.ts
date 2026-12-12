// The games feature: the Game viewer, the preview of one Game on Home, and the Game and Evaluation
// API they read. Load it on demand only (`React.lazy`): it brings the board and chart libraries.
// Other code imports from here only; everything else in this folder is internal.
export { GameViewerPage } from './GameViewerPage.tsx'
export { GamePreview } from './GamePreview.tsx'
