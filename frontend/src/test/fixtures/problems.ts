import { HttpResponse } from 'msw/http'

/** One field the API refused, as `validation_failed` lists it. */
export interface FieldError {
  loc: (string | number)[]
  msg: string
  type: string
}

/**
 * An API error as the API answers it (ADR-0029): RFC 9457 Problem Details with a stable `code`,
 * served as `application/problem+json`. `errors` only for `validation_failed`.
 */
export function problem(
  status: number,
  code: string,
  detail: string,
  errors?: FieldError[],
): HttpResponse<string> {
  const body = {
    type: `urn:kingsturn:problem:${code}`,
    title: code,
    status,
    detail,
    code,
    ...(errors === undefined ? {} : { errors }),
  }
  return new HttpResponse(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}
