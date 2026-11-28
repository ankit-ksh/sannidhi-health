"""Paging for every list that grows with the app: members, alerts, calls, notes.

Lists answer with one shape, ``Page``: the items on this page plus the total, so a client
can show "11–20 of 340" and page through without ever loading everything.
"""

from dataclasses import dataclass

from fastapi import Query
from pydantic import BaseModel
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

MAX_SIZE = 100


class Page[T](BaseModel):
    items: list[T]
    total: int
    page: int
    size: int


@dataclass(frozen=True)
class PageParams:
    page: int
    size: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.size


def page_params(page: int = Query(1, ge=1),
                size: int = Query(10, ge=1, le=MAX_SIZE)) -> PageParams:
    return PageParams(page=page, size=size)


def sql_page(db: Session, stmt: Select, p: PageParams) -> tuple[list, int]:
    """Run one page of ``stmt`` in the database, plus a count of all matching rows."""
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    rows = list(db.scalars(stmt.offset(p.offset).limit(p.size)))
    return rows, total


def list_page[T](items: list[T], p: PageParams) -> tuple[list[T], int]:
    """Page a list already in memory (used where a value is computed, not stored)."""
    return items[p.offset:p.offset + p.size], len(items)


def split(value: str | None) -> set[str]:
    """``"red,amber"`` -> ``{"red", "amber"}``; empty means no filter."""
    return {v.strip() for v in (value or "").split(",") if v.strip()}


def matches(q: str | None, *texts: str | None) -> bool:
    """Case-insensitive search across several fields (any language)."""
    needle = (q or "").strip().casefold()
    return not needle or any(needle in (t or "").casefold() for t in texts)
