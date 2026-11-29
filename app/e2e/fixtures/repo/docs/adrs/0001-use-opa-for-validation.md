---
id: ADR-0001
title: Use OPA for catalog validation
status: Accepted
date: 2026-11-28
author: larsbuch
tags: [validation, policy]
supersedes: []
related_requirements: [M-001]
governs: [policies/architecture/]
---

# ADR-0001 — Use OPA for catalog validation

## Status

Accepted

## Context

The machine-readable catalog needs a deterministic validator.

## Decision

Validate the generated catalog with OPA policies; the studio runs the same
compiled bundle in-browser as a pre-flight check.

## Consequences

CI keeps validation authority.
