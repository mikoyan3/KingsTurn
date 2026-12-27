// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement, ReactNode } from 'react'
import { NoWrap } from './blocks.tsx'
import { ClassBadge } from './ClassBadge.tsx'
import { moveClassOf, type Judged } from '../judgedMoves.ts'
import { fromWhite, numbered } from './judgement.ts'

// The table cells of a judged move that the carried tables and the cards' tables share (design 6.7,
// 7.3).

export function moveCell(judged: Judged): ReactElement {
  return <NoWrap key="move">{numbered(judged)}</NoWrap>
}

export function classCell({ judgement }: Judged): ReactElement {
  return <ClassBadge key="class" moveClass={moveClassOf(judgement)} />
}

/** The move, the Evaluation before it and the best move: how a table of positions starts. */
export function positionCells(judged: Judged): ReactNode[] {
  const { judgement, side } = judged
  return [moveCell(judged), fromWhite(judgement.bestEvaluation, side), judgement.best]
}
