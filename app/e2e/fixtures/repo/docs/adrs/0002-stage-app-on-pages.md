---
id: ADR-0002
title: Stage the Authoring Studio beside the docs
status: Accepted
date: 2026-11-28
author: larsbuch
tags: [pages, studio]
supersedes: []
related_requirements: [S-001]
governs: [app/]
---

# ADR-0002 — Stage the Authoring Studio beside the docs

## Status

Accepted

## Context

Two workflows race for the GitHub Pages environment.

## Decision

One deployment: the pipeline stages app/ into the MkDocs site.

## Consequences

The studio is served at /app/ beside the docs site.
