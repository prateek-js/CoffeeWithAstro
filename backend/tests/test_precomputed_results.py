"""Service-level tests for app/services/precomputed_results.py.

The router tests mock this module away; these exercise the real statement
builders (compiled for the Postgres dialect), including the regression for
the production NotNullViolation on 2026-11-13: the INSERT must generate its
own `id` because the PK has no database default for SQLAlchemy writes.
"""
from __future__ import annotations

from datetime import datetime, timezone

import pytest
from sqlalchemy.dialects import postgresql

from app.services import precomputed_results as pr

pytestmark = pytest.mark.asyncio


class _CaptureDB:
    def __init__(self):
        self.statements = []

    async def execute(self, stmt):
        self.statements.append(stmt)

    async def commit(self):
        pass


class _Result:
    def __init__(self, value):
        self._value = value

    def scalar_one_or_none(self):
        return self._value


class _ResultDB(_CaptureDB):
    def __init__(self, value=None):
        super().__init__()
        self._value = value

    async def execute(self, stmt):
        self.statements.append(stmt)
        return _Result(self._value)


def _compiled_params(stmt) -> dict:
    return stmt.compile(dialect=postgresql.dialect()).params


async def test_store_generates_its_own_id():
    db = _CaptureDB()

    await pr.store_yearly_result(
        db,
        kundli_id="k1",
        year=2026,
        inputs_hash="h",
        content={"a": 1},
        engine="free_lite",
        model="m",
    )

    params = _compiled_params(db.statements[0])
    assert isinstance(params["id"], str) and len(params["id"]) >= 32
    assert params["kundliId"] == "k1"
    assert params["kind"] == pr.KIND_YEARLY_REPORT
    assert params["variant"] == "2026"
    assert params["inputsHash"] == "h"


async def test_store_upsert_does_not_touch_id_on_conflict():
    db = _CaptureDB()

    await pr.store_yearly_result(
        db,
        kundli_id="k1",
        year=2026,
        inputs_hash="h",
        content={"a": 1},
        engine="free_lite",
        model="m",
    )

    sql = str(db.statements[0].compile(dialect=postgresql.dialect()))
    assert "ON CONFLICT" in sql
    assert '"id" = excluded."id"' not in sql


async def test_store_swallows_database_errors():
    class _BrokenDB:
        async def execute(self, stmt):
            raise RuntimeError("db down")

        async def commit(self):  # pragma: no cover
            pass

    # Must not raise — storing is an optimisation.
    await pr.store_yearly_result(
        _BrokenDB(),
        kundli_id="k1",
        year=2026,
        inputs_hash="h",
        content={"a": 1},
        engine="free_lite",
        model="m",
    )


async def test_get_yearly_result_filters_by_kind_and_variant():
    db = _ResultDB()

    await pr.get_yearly_result(db, "k1", 2026)

    params = _compiled_params(db.statements[0])
    assert params["kind_1"] == "yearly_report"
    assert params["variant_1"] == "2026"
    assert params["kundliId_1"] == "k1"


async def test_inputs_hash_varies_on_every_input():
    class Kundli:
        def __init__(self, updated_at):
            self.updated_at = updated_at

    async def rules_at(moment):
        async def _max(_db):
            return moment

        return _max

    kundli = Kundli(datetime(2026, 5, 1, tzinfo=timezone.utc))

    async def hashed(model, rule_moment, kundli_updated=None):
        with pytest.MonkeyPatch.context() as mp:
            mp.setattr(pr, "_max_rule_updated_at", await rules_at(rule_moment))
            return await pr.yearly_inputs_hash(
                _ResultDB(), Kundli(kundli_updated or kundli.updated_at), model
            )

    base = await hashed("m", datetime(2026, 1, 1, tzinfo=timezone.utc))
    different_birth = await hashed(
        "m", datetime(2026, 1, 1, tzinfo=timezone.utc),
        kundli_updated=datetime(2026, 6, 1, tzinfo=timezone.utc),
    )
    different_model = await hashed("other", datetime(2026, 1, 1, tzinfo=timezone.utc))
    different_rules = await hashed("m", datetime(2026, 2, 1, tzinfo=timezone.utc))
    same = await hashed("m", datetime(2026, 1, 1, tzinfo=timezone.utc))

    assert len({base, different_birth, different_model, different_rules}) == 4
    assert base == same
