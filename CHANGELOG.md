# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: [SemVer](https://semver.org/).

## [Unreleased]

### Added

- Project foundation: monorepo layout, documentation system (ADRs, glossary, architecture, guides,
  thesis journal), Claude Code agent instructions and skill configuration.
- Walking skeleton: FastAPI backend with `/api/health`, React + TypeScript frontend that calls it,
  PostgreSQL, all runnable with `docker compose up`.
- Docker images (multi-stage, non-root) for backend and frontend.
- GitHub workflow: issue templates, label set, PR template with Definition of Done,
  dependency-graph helper scripts (`scripts/gh/`).
- CI (lint, type-check, test, Docker build, docs gate) and CD (images to GHCR; Azure deploy gated
  until infrastructure is provisioned).
