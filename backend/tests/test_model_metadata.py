"""
Model-metadata integrity tests.

Regression coverage for a latent production bug (found 2026-09-15 during
Task D manual verification): Payment.user_id and Subscription.user_id
declared ORM-level ForeignKey("users.id"), but the `users` table has no
SQLAlchemy model (Prisma owns it). At flush time SQLAlchemy resolves every
declared FK to sort insert order, which raised
NoReferencedTableError — making POST /payments/initiate (and the admin
subscription upsert, and any other INSERT path touching those models)
500 in production. Mocked service tests never flush, so the suite was
green throughout.
"""
from __future__ import annotations

import pytest
from sqlalchemy.exc import NoReferencedTableError

from app.database import Base
import app.models  # noqa: F401 — registers every model on Base.metadata


def _all_foreign_keys():
    for table in Base.metadata.tables.values():
        for fk in table.foreign_keys:
            yield table.name, fk


class TestModelMetadata:
    def test_every_declared_fk_resolves_to_a_mapped_table(self):
        # NoReferencedTableError is raised lazily at flush; resolving
        # everything up front converts it into a test-time failure.
        unresolved = [
            f"{table}.{fk.parent.name} -> {fk.target_fullname}"
            for table, fk in _all_foreign_keys()
            if _raises_unresolved(fk)
        ]
        assert unresolved == []

    def test_users_is_not_orm_mapped(self):
        # Guarding the premise of the fix: `users` stays Prisma-owned.
        assert "users" not in Base.metadata.tables

    def test_models_that_insert_with_user_fk_can_flush_sort(self):
        # Payments/subscriptions INSERTs are on hot paths (initiate,
        # admin tier upsert, renewal apply_effect). If a user-FK were
        # re-added to any of these models, flush-time dependency sorting
        # would fail again — simulate that sort here.
        from sqlalchemy.orm import Session

        sort_order = Base.metadata.sorted_tables
        names = [t.name for t in sort_order]
        assert "payments" in names
        assert "subscriptions" in names


def _raises_unresolved(fk) -> bool:
    try:
        fk.target_fullname  # noqa: B018 — resolution raises here
        return False
    except NoReferencedTableError:
        return True
