# 0032. Accessibility lint uses the eslint-community fork `eslint-plugin-jsx-a11y-x`

- **Status:** Accepted
- **Date:** 2026-12-09
- **Issue / PR:** #158 (spec #146, CODING_STANDARDS R-14)

## Context

CODING_STANDARDS R-14 asks for `eslint-plugin-jsx-a11y` in CI, and #158 turned it on. The frontend
lints with ESLint 10. The original `eslint-plugin-jsx-a11y` (6.10.2 at the time) declares only
ESLint up to 9 as a peer dependency, and its "Support for ESLint v10" issue (#1075) was still open,
so installing it meant either forcing the peer range or holding ESLint back a major version.

## Decision

Use **`eslint-plugin-jsx-a11y-x`**, the eslint-community fork that supports ESLint 10. It carries the
same rules under the `jsx-a11y-x/` prefix, and `frontend/eslint.config.js` enables its
`recommended` set. `frontend/eslint.config.test.ts` checks that the rules are on (a clickable element
that is not a control is refused).

## Alternatives rejected

- **The original plugin with `--legacy-peer-deps` / an overrides entry:** runs a plugin on an ESLint
  major it does not claim to support, and hides the mismatch from `npm install`.
- **Staying on ESLint 9 until the original supports 10:** holds back the whole lint toolchain (and
  `typescript-eslint`'s type-aware rules, also turned on by #158) for one plugin.
- **No accessibility lint until then:** R-14 is a MUST, and the hand-checked findings of the audit
  showed the lint catches real problems (an unlabelled control in the Game viewer).

## Consequences

- Rule names in configs and disable comments read `jsx-a11y-x/...`, not `jsx-a11y/...`.
- Once the original plugin supports ESLint 10, switching back is a rename of the plugin and of
  the rule prefix; this ADR would then be superseded.
