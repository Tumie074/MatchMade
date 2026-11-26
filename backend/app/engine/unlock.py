"""Unlock: rank the next step that opens the most opportunities (FR-09, BR-07).

The knowledge graph only proposes candidate steps. The ranking is a plain calculation:
re-run the rule engine with the step added and count opportunities that turn into a "yes".
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

from .matching import YES, DocumentData, OpportunityData, ProfileData, evaluate, with_certificate


@dataclass(frozen=True)
class StepCandidate:
    name: str
    cost_zar: int = 0
    duration_hours: int | None = None
    url: str | None = None
    skills: tuple[str, ...] = ()  # (:Certificate)-[:TEACHES]->(:Skill)


@dataclass
class RankedStep:
    name: str
    opens: int
    opportunity_ids: list = field(default_factory=list)
    cost_zar: int = 0
    duration_hours: int | None = None
    url: str | None = None
    skills: list[str] = field(default_factory=list)


def rank_steps(profile: ProfileData, opportunities: list[OpportunityData], candidates: list[StepCandidate],
               docs: list[DocumentData], today: date) -> list[RankedStep]:
    held = {c.lower() for c in profile.certificates}
    current = {o.id: evaluate(o, profile, docs, today).result for o in opportunities}

    ranked: list[RankedStep] = []
    for cand in candidates:
        if cand.name.lower() in held:
            continue
        boosted = with_certificate(profile, cand.name, cand.skills)
        opened = [o.id for o in opportunities
                  if current[o.id] != YES and evaluate(o, boosted, docs, today).result == YES]
        if opened:
            ranked.append(RankedStep(cand.name, len(opened), opened, cand.cost_zar, cand.duration_hours, cand.url,
                                     list(cand.skills)))

    # Most doors first, then cheapest (free first), then quickest.
    ranked.sort(key=lambda s: (-s.opens, s.cost_zar, s.duration_hours if s.duration_hours is not None else 10**6))
    return ranked
