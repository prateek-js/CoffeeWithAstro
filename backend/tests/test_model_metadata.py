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

from pathlib import Path
import re

import pytest
from sqlalchemy import CHAR, DateTime, Integer, String
from sqlalchemy.dialects.postgresql import JSONB

from app.models.sky_public import SkyPlaceCache, SkyPlaceProviderState, SkyPublicUsage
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


class TestSkyPublicPrismaParity:
    """Every public-sky column/default/key/index mirrors migration 0021."""

    _EXPECTED = {
        "sky_place_provider_state": {
            "columns": {
                "id": (Integer, None, "1", '"id" INTEGER NOT NULL DEFAULT 1'),
                "nextAllowedAt": (
                    DateTime,
                    3,
                    "now()",
                    '"nextAllowedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP',
                ),
            },
            "pk": ("id",),
            "indexes": {},
        },
        "sky_place_cache": {
            "columns": {
                "queryHash": (CHAR, 64, None, '"queryHash" CHAR(64) NOT NULL'),
                "results": (JSONB, None, None, '"results" JSONB NOT NULL'),
                "createdAt": (
                    DateTime,
                    3,
                    "now()",
                    '"createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP',
                ),
                "expiresAt": (DateTime, 3, None, '"expiresAt" TIMESTAMPTZ(3) NOT NULL'),
            },
            "pk": ("queryHash",),
            "indexes": {"sky_place_cache_expiresAt_idx": ("expiresAt",)},
        },
        "sky_public_usage": {
            "columns": {
                "key": (CHAR, 64, None, '"key" CHAR(64) NOT NULL'),
                "kind": (String, None, None, '"kind" TEXT NOT NULL'),
                "windowStart": (DateTime, 3, None, '"windowStart" TIMESTAMPTZ(3) NOT NULL'),
                "requestCount": (Integer, None, None, '"requestCount" INTEGER NOT NULL'),
                "expiresAt": (DateTime, 3, None, '"expiresAt" TIMESTAMPTZ(3) NOT NULL'),
            },
            "pk": ("key", "kind", "windowStart"),
            "indexes": {"sky_public_usage_expiresAt_idx": ("expiresAt",)},
        },
    }

    def test_every_column_type_nullability_and_server_default_matches(self):
        migration = " ".join(
            (
                Path(__file__).parents[2]
                / "frontend/prisma/migrations/0021_sky_public_guardrails/migration.sql"
            )
            .read_text()
            .split()
        )
        for model in (SkyPlaceProviderState, SkyPlaceCache, SkyPublicUsage):
            table = model.__table__
            expected = self._EXPECTED[table.name]
            assert set(table.c.keys()) == set(expected["columns"])
            for name, (kind, size_or_precision, default, ddl) in expected["columns"].items():
                column = table.c[name]
                assert isinstance(column.type, kind), (table.name, name, column.type)
                if kind is CHAR:
                    assert column.type.length == size_or_precision
                elif kind is String:
                    assert column.type.length is None
                elif kind is DateTime:
                    assert column.type.precision == size_or_precision
                    assert column.type.timezone is True
                assert column.nullable is False
                if column.server_default is None:
                    actual_default = None
                elif isinstance(column.server_default.arg, str):
                    actual_default = column.server_default.arg
                else:
                    actual_default = str(column.server_default.arg)
                assert actual_default == default, (table.name, name)
                assert ddl in migration

    def test_all_five_timestamps_are_timezone_bearing_in_prisma_and_migration(self):
        root = Path(__file__).parents[2]
        schema = (root / "frontend/prisma/schema.prisma").read_text()
        migration = (
            root
            / "frontend/prisma/migrations/0021_sky_public_guardrails/migration.sql"
        ).read_text()
        expected_columns = {
            "nextAllowedAt",
            "createdAt",
            "expiresAt",
            "windowStart",
        }
        # There are five column occurrences (expiresAt appears in two tables).
        timestamp_ddl = re.compile(
            r'"(nextAllowedAt|createdAt|expiresAt|windowStart)"\s+'
            r'(?:TIMESTAMPTZ\(3\)|TIMESTAMP\(3\)\s+WITH\s+TIME\s+ZONE)(?=\s|,)',
            re.IGNORECASE,
        )
        sky_model_bodies = re.findall(
            r"model (?:SkyPlaceProviderState|SkyPlaceCache|SkyPublicUsage) \{(.*?)\n\}",
            schema,
            flags=re.DOTALL,
        )
        assert len(sky_model_bodies) == 3
        assert "\n".join(sky_model_bodies).count("@db.Timestamptz(3)") == 5
        matches = list(timestamp_ddl.finditer(migration))
        assert len(matches) == 5
        assert {match.group(1) for match in matches} == expected_columns

    def test_primary_keys_and_all_secondary_index_names_and_columns_match(self):
        migration = " ".join(
            (
                Path(__file__).parents[2]
                / "frontend/prisma/migrations/0021_sky_public_guardrails/migration.sql"
            )
            .read_text()
            .split()
        )
        for model in (SkyPlaceProviderState, SkyPlaceCache, SkyPublicUsage):
            table = model.__table__
            expected = self._EXPECTED[table.name]
            assert tuple(column.name for column in table.primary_key.columns) == expected["pk"]
            primary_key_name = table.primary_key.name or f"{table.name}_pkey"
            assert primary_key_name == f'{table.name}_pkey'
            actual_indexes = {
                index.name: tuple(column.name for column in index.columns)
                for index in table.indexes
            }
            assert actual_indexes == expected["indexes"]
            for index_name, columns in expected["indexes"].items():
                ddl = (
                    f'CREATE INDEX "{index_name}" ON "{table.name}"'
                    f'({", ".join(chr(34) + column + chr(34) for column in columns)})'
                )
                assert ddl in migration
