import { createColumnHelper } from '@tanstack/react-table'
import { Link } from 'react-router'
import type { ExperimentGame } from '../api.ts'
import type { DataTableColumns, DataTableFeatures } from '@/shared/components/dataTableFeatures.ts'

const column = createColumnHelper<DataTableFeatures, ExperimentGame>()

const STATUS_LABELS: Record<ExperimentGame['status'], string> = {
  queued: 'Queued',
  running: 'Running',
  finished: 'Finished',
  aborted: 'Aborted',
}

/**
 * The Games tab's columns, in the order the worker plays the Games: each Game links to the Game
 * viewer (replay, or live while it runs).
 */
export const gameColumns: DataTableColumns<ExperimentGame> = column.columns([
  column.accessor('id', {
    header: 'Game',
    enableSorting: false,
    meta: { isRowHeader: true, cellClassName: 'tabular-nums font-normal' },
    cell: (info) => (
      <Link
        to={`/games/${info.getValue()}`}
        className="underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {`Game ${info.row.index + 1}`}
      </Link>
    ),
  }),
  column.accessor((game) => game.white_agent.name, {
    id: 'white',
    header: 'White',
    enableSorting: false,
  }),
  column.accessor((game) => game.black_agent.name, {
    id: 'black',
    header: 'Black',
    enableSorting: false,
  }),
  column.accessor('status', {
    header: 'Status',
    enableSorting: false,
    cell: (info) => STATUS_LABELS[info.getValue()],
  }),
  column.accessor('result', {
    header: 'Result',
    enableSorting: false,
    meta: { cellClassName: 'tabular-nums' },
    cell: (info) => {
      const result = info.getValue()
      const termination = info.row.original.termination
      if (result === null) return '—'
      return termination === null ? result : `${result} (${termination})`
    },
  }),
])
