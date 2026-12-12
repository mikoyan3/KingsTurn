import { createColumnHelper } from '@tanstack/react-table'
import { Link } from 'react-router'
import { accuracyOf, agentOn, endingWords, type MatchGame } from '../miniMatches.ts'
import { formatDecimal } from '../resultsFormat.ts'
import { AdvantageLine } from './AdvantageLine.tsx'
import type { DataTableColumns, DataTableFeatures } from '@/shared/components/dataTableFeatures.ts'

const column = createColumnHelper<DataTableFeatures, MatchGame>()
const NUMBER = { cellClassName: 'tabular-nums' }

/**
 * The columns of the view with one row per Game, in the order the worker plays the Games: each Game
 * links to the Game viewer (replay, or live while it runs).
 */
export const gameColumns: DataTableColumns<MatchGame> = column.columns([
  column.accessor('number', {
    header: 'Game',
    enableSorting: false,
    meta: { isRowHeader: true, cellClassName: 'tabular-nums font-normal whitespace-nowrap' },
    cell: (info) => (
      <Link
        to={`/games/${info.row.original.game.id}`}
        className="underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {`Game ${String(info.getValue())}`}
      </Link>
    ),
  }),
  column.accessor((row) => row.game.pair ?? '—', {
    id: 'pair',
    header: 'Mini match',
    enableSorting: false,
    meta: NUMBER,
  }),
  column.accessor((row) => agentOn(row, 'white').name, {
    id: 'white',
    header: 'White',
    enableSorting: false,
  }),
  column.accessor((row) => agentOn(row, 'black').name, {
    id: 'black',
    header: 'Black',
    enableSorting: false,
  }),
  column.accessor((row) => row.game.result ?? '—', {
    id: 'result',
    header: 'Result',
    enableSorting: false,
    meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
  }),
  column.accessor(endingWords, { id: 'ending', header: 'How it ended', enableSorting: false }),
  column.accessor((row) => formatDecimal(accuracyOf(row, 'white'), 1), {
    id: 'whiteAccuracy',
    header: 'White’s Accuracy',
    enableSorting: false,
    meta: NUMBER,
  }),
  column.accessor((row) => formatDecimal(accuracyOf(row, 'black'), 1), {
    id: 'blackAccuracy',
    header: 'Black’s Accuracy',
    enableSorting: false,
    meta: NUMBER,
  }),
  column.display({
    id: 'advantage',
    header: 'Who was ahead',
    meta: { cellClassName: 'w-44 min-w-36' },
    cell: ({ row: { original } }) =>
      original.game.winning_chances?.length ? (
        <>
          <AdvantageLine matchGame={original} className="h-6" />
          <span className="text-xs text-muted-foreground">{`${original.top.name} on top`}</span>
        </>
      ) : (
        '—'
      ),
  }),
])
