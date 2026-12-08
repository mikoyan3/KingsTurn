import type { Health } from '@/app/health.ts'

/** `GET /api/health` of a healthy API. */
export const healthy: Health = { status: 'ok', version: '1.2.3', environment: 'test' }
