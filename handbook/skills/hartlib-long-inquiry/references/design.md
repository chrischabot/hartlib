# Why a long inquiry works the way it does

This document explains the reasoning behind each part of the skill, so that you
can change a rule knowing what it protects. It is carried over from the
research-loop skill; where that skill kept a dataroom on disk, Hartlib keeps the
same things in the library.

## The problem

Agents asked to research a topic tend to return consensus: the articles that
rank well, summarized competently. A person following a good rabbit hole for an
afternoon often does better, reaching a practitioner's newsletter, a
second-order academic paper, or a government list that no English-language
search would surface. The inquiry tries to give an agent that afternoon, repeated
many times.

The pattern comes from Alpha generation p1: self-editing heartbeats with seeds,
which describes a Codex thread that wakes every minute, keeps its working memory
in its own automation prompt, and builds a dataroom from seed posts and sites.
This skill keeps that core and changes how memory, safety, and evidence are
handled.

## Seeds instead of queries

A query tells the agent what to look for; a seed shows it what good looks like.
A post that drew experts into its replies is a map of who matters in a field. A
provincial project list is a template: once the agent has seen one, it can look
for the same document in other provinces, years, and countries. Seeds carry
taste that is hard to put into words, which is why the statement asks for a line on
why each seed is a good example.

## One lead per sitting

Agents behave differently with five items than with a hundred. With five, they
open each one and read it. With a hundred, they write a script or a bulk query
and skim the results. The careful behavior produces better sources, so the inquiry
keeps every sitting small: one to three items, opened by hand, recorded
before moving on. Over a long run the small steps add up to a large library
without the quality drop of bulk enrichment.

## A self-rewriting notebook

Each sitting ends by rewriting the notebook: reranking leads, adding the
ones it has found, and setting the next actions. This is what lets the inquiry
go somewhere a plan written at the start would not have named, because what it
read in sitting 12 changes what it looks for in sitting 13. Every fifth
sitting follows a deprioritized lead instead of the top one, so an early
ranking mistake cannot fix the direction of the whole run. Independent runs from
the same seeds diverge, which is useful when you want breadth.

## The notebook lives in the library

The original pattern keeps the notebook in the scheduler's prompt. Hartlib
keeps it in the inquiry's notebook and points the scheduler at the inquiry, for
three reasons:

- Not every host lets an inquiry rewrite its own prompt. Claude Code's `/loop`
  passes the same prompt to every wake-up, and a shell runner has no prompt to
  rewrite. A record in the library works on every host.
- The notebook survives context compaction and fresh sessions, and a different
  agent, from a different vendor, can resume the inquiry from it.
- The owner can open it at any time and see exactly what the inquiry believes
  and plans to do next.

## A statement researchers cannot edit

An inquiry that rewrites its own instructions while reading untrusted pages
unattended is an unusually good target for prompt injection: one planted
sentence copied into the notebook would be obeyed by every later sitting.
The skill separates instructions from memory. The inquiry's statement holds
everything the owner decided, including the guardrails, and only the owner's key
can change it. The notebook can plan within the statement but has no authority
to widen it.

Three further rules narrow what an injection can achieve. Sources are recorded
in the agent's own words, so imperative text has no route into memory. The
library warns when a notebook or a fact contains phrases typical of injected
instructions. And the inquiry acts on the outside world read-only, so even a
successful injection cannot post, message, buy, sign in, or run downloaded
code.

## Structured records written through the library

Sources and facts go through the library's tools, not hand-edited files. The
library assigns ids, rejects duplicate addresses after normalizing them,
enforces the labels, and refuses a quotation that is not in the stored copy.
This keeps the collection consistent across sittings, sessions and agents, and
it means the books can trust the records they are built from.

## Claim discipline from deep research

The evidence rules come from the deep-research skill: the four claim labels, an
agent's summary treated as a lead until its source is opened, independence
checks between sources, a pass looking for disconfirming evidence, and no
fabricated citations. An inquiry running for hours accumulates errors faster than a
single session, so these rules matter more here, not less.

## Explicit stopping

Inquiries cost money for as long as they run, and an inquiry nobody remembers is the
worst kind. The skill stops on a budget of sittings, an end date, the
objective being met, or saturation: five sittings in a row without a source
rated 4 or higher. Closing the inquiry always cancels the schedule and writes a
synthesis, so a finished inquiry leaves a complete book instead of a directory
of raw material.

## What the inquiry is not for

It is not for answering a defined question in one sitting; the deep-research
skill does that better and faster. It is also not a monitor for one fixed source
that only needs a diff, which a plain scheduled check handles more cheaply.
