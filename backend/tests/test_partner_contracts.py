"""Strict external contracts and keyed canonical request fingerprints."""
from __future__ import annotations

from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
import hashlib
import hmac
import json
import re

import pytest
from pydantic import ValidationError

from app.config import _PLACEHOLDER_PARTNER_IDEMPOTENCY_SECRET, Settings, settings
from app.schemas.partner import (
    CONSENT_PURPOSES,
    PARTNER_CONSENT_POLICY_VERSION,
    PartnerBirthDetails,
    PartnerChartCreateRequest,
    PartnerChartResponse,
    PartnerConsent,
    PartnerQuestionCreateRequest,
    PartnerQuestionResponse,
)
from app.services.partner_canonical import canonical_request_fingerprint


def _birth_details() -> dict:
    return {
        "name": "  Example Subject  ",
        "date_of_birth": "1990-05-12",
        "time_of_birth": "14:35",
        "place_of_birth": "  Pune, Maharashtra, India  ",
        "latitude": 18.5204,
        "longitude": 73.8567,
    }


def _consent() -> dict:
    return {
        "subject_consent_attested": True,
        "purposes": list(CONSENT_PURPOSES),
        "policy_version": PARTNER_CONSENT_POLICY_VERSION,
    }


def _chart_payload() -> dict:
    return {
        "client_submission_key": "partner-submission-0001",
        "birth_details": _birth_details(),
        "questions": ["  What should I focus on this month?  "],
        "consent": _consent(),
    }


def _production_settings(**overrides) -> Settings:
    values = {
        "DATABASE_URL": "postgresql+asyncpg://u:p@localhost:5432/app",
        "SECRET_KEY": "web-secret-for-contract-tests",
        "AGENT_TOKEN_SECRET": "agent-secret-for-contract-tests",
        "CHART_PAYLOAD_KEY": "wZ4o1s0m0c2e8yqzr3n2j0mZs+6MTd6WQPfL8+4t0zY=",
        "PARTNER_IDEMPOTENCY_HMAC_SECRET": "partner-hmac-secret-for-contract-tests",
        "_env_file": None,
    }
    values.update(overrides)
    return Settings(**values)


class TestPartnerBirthDetails:
    def test_canonical_values_are_preserved_and_display_text_is_trimmed(self):
        details = PartnerBirthDetails.model_validate(_birth_details())

        assert details.name == "Example Subject"
        assert details.date_of_birth == date(1990, 5, 12)
        assert details.time_of_birth == "14:35"
        assert details.place_of_birth == "Pune, Maharashtra, India"
        assert details.latitude == 18.5204
        assert details.longitude == 73.8567

    def test_coordinates_are_optional_together(self):
        payload = _birth_details()
        del payload["latitude"]
        del payload["longitude"]

        details = PartnerBirthDetails.model_validate(payload)
        assert details.latitude is None
        assert details.longitude is None

    @pytest.mark.parametrize(
        "coordinates",
        [
            {"latitude": None, "longitude": None},
            {"latitude": None},
            {"longitude": None},
            {"latitude": None, "longitude": 73.8567},
            {"latitude": 18.5204, "longitude": None},
        ],
    )
    def test_explicit_null_coordinates_are_rejected(self, coordinates):
        payload = _birth_details()
        payload.pop("latitude")
        payload.pop("longitude")
        payload.update(coordinates)
        with pytest.raises(ValidationError):
            PartnerBirthDetails.model_validate(payload)

    @pytest.mark.parametrize("omitted", ["latitude", "longitude"])
    def test_a_single_coordinate_is_rejected(self, omitted):
        payload = _birth_details()
        del payload[omitted]
        with pytest.raises(ValidationError):
            PartnerBirthDetails.model_validate(payload)

    @pytest.mark.parametrize(
        ("field", "value"),
        [
            ("name", 123),
            ("name", True),
            ("date_of_birth", date(1990, 5, 12)),
            ("date_of_birth", "1990-5-2"),
            ("time_of_birth", 930),
            ("time_of_birth", "2:35"),
            ("time_of_birth", "09:3०"),
            ("time_of_birth", "14:35:00"),
            ("time_of_birth", "24:00"),
            ("time_of_birth", "23:60"),
            ("place_of_birth", ["Pune"]),
            ("latitude", "18.5204"),
            ("latitude", True),
            ("longitude", "73.8567"),
        ],
    )
    def test_wrong_types_and_unsafe_coercions_are_rejected(self, field, value):
        payload = _birth_details()
        payload[field] = value
        with pytest.raises(ValidationError):
            PartnerBirthDetails.model_validate(payload)

    @pytest.mark.parametrize(
        ("field", "value"),
        [
            ("latitude", float("nan")),
            ("latitude", float("inf")),
            ("latitude", -float("inf")),
            ("latitude", -90.0001),
            ("latitude", 90.0001),
            ("longitude", float("nan")),
            ("longitude", float("inf")),
            ("longitude", -float("inf")),
            ("longitude", -180.0001),
            ("longitude", 180.0001),
        ],
    )
    def test_coordinates_must_be_finite_and_in_range(self, field, value):
        payload = _birth_details()
        payload[field] = value
        with pytest.raises(ValidationError):
            PartnerBirthDetails.model_validate(payload)

    @pytest.mark.parametrize(
        ("latitude", "longitude"),
        [(-90, -180), (90, 180), (0, 0)],
    )
    def test_coordinate_boundaries_are_accepted(self, latitude, longitude):
        payload = _birth_details()
        payload["latitude"] = latitude
        payload["longitude"] = longitude
        assert PartnerBirthDetails.model_validate(payload)

    @pytest.mark.parametrize(
        ("field", "value"),
        [
            ("name", ""),
            ("name", "   \t\n"),
            ("name", "x" * 121),
            ("place_of_birth", "x"),
            ("place_of_birth", "   "),
            ("place_of_birth", "x" * 301),
        ],
    )
    def test_trimmed_name_and_place_bounds_are_enforced(self, field, value):
        payload = _birth_details()
        payload[field] = value
        with pytest.raises(ValidationError):
            PartnerBirthDetails.model_validate(payload)

    def test_name_and_place_boundaries_are_accepted_after_trimming(self):
        payload = _birth_details()
        payload["name"] = " x "
        payload["place_of_birth"] = " " + ("p" * 300) + " "
        details = PartnerBirthDetails.model_validate(payload)
        assert details.name == "x"
        assert len(details.place_of_birth) == 300

    @pytest.mark.parametrize(
        "value",
        ["1799-12-31", "1900-02-29", "2023-02-29", "2023-13-01", "not-a-date"],
    )
    def test_impossible_or_pre_1800_dates_are_rejected(self, value):
        payload = _birth_details()
        payload["date_of_birth"] = value
        with pytest.raises(ValidationError):
            PartnerBirthDetails.model_validate(payload)

    def test_lower_date_bound_is_accepted(self):
        payload = _birth_details()
        payload["date_of_birth"] = "1800-01-01"
        assert PartnerBirthDetails.model_validate(payload).date_of_birth == date(1800, 1, 1)

    def test_current_utc_date_is_the_inclusive_upper_bound(self):
        today = datetime.now(timezone.utc).date()
        payload = _birth_details()
        payload["date_of_birth"] = today.isoformat()
        assert PartnerBirthDetails.model_validate(payload).date_of_birth == today
        payload["date_of_birth"] = (today + timedelta(days=1)).isoformat()
        with pytest.raises(ValidationError):
            PartnerBirthDetails.model_validate(payload)

    def test_unknown_birth_fields_are_rejected(self):
        payload = _birth_details()
        payload["timezone"] = "Asia/Kolkata"
        with pytest.raises(ValidationError):
            PartnerBirthDetails.model_validate(payload)


class TestPartnerRequests:
    def test_chart_request_trims_questions_and_allows_omission(self):
        request = PartnerChartCreateRequest.model_validate(_chart_payload())
        assert request.questions == ["What should I focus on this month?"]

        payload = _chart_payload()
        del payload["questions"]
        assert PartnerChartCreateRequest.model_validate(payload).questions == []

    @pytest.mark.parametrize(
        "key",
        [
            "short",
            "x" * 15,
            "x" * 129,
            "has space-00000001",
            "unicode-key-é-0001",
            "line\nbreak-000001",
            "slash/key-0000001",
            "",
        ],
    )
    def test_client_submission_key_syntax_and_length(self, key):
        payload = _chart_payload()
        payload["client_submission_key"] = key
        with pytest.raises(ValidationError):
            PartnerChartCreateRequest.model_validate(payload)

    @pytest.mark.parametrize(
        "key",
        ["a" * 16, "Z" * 128, "partner_Key:001.abc-def", "123e4567-e89b-42d3-a456-426614174000"],
    )
    def test_allow_listed_client_submission_keys_are_accepted(self, key):
        payload = _chart_payload()
        payload["client_submission_key"] = key
        assert PartnerChartCreateRequest.model_validate(payload).client_submission_key == key

    @pytest.mark.parametrize("field", ["client_submission_key", "birth_details", "consent"])
    def test_required_chart_fields_cannot_be_omitted(self, field):
        payload = _chart_payload()
        del payload[field]
        with pytest.raises(ValidationError):
            PartnerChartCreateRequest.model_validate(payload)

    @pytest.mark.parametrize(
        "questions",
        [
            "not-a-list",
            [""],
            [" \t\n"],
            ["x" * 4001],
            ["valid"] * 21,
            [123],
            [True],
            None,
        ],
    )
    def test_question_list_count_types_and_trimmed_bounds(self, questions):
        payload = _chart_payload()
        payload["questions"] = questions
        with pytest.raises(ValidationError):
            PartnerChartCreateRequest.model_validate(payload)

    def test_twenty_maximum_length_questions_are_accepted(self):
        payload = _chart_payload()
        payload["questions"] = [" " + ("q" * 4000) + " "] * 20
        request = PartnerChartCreateRequest.model_validate(payload)
        assert len(request.questions) == 20
        assert all(len(question) == 4000 for question in request.questions)

    @pytest.mark.parametrize("extra", [{"provider": "x"}, {"unexpected": True}])
    def test_unknown_top_level_fields_are_rejected(self, extra):
        payload = _chart_payload()
        payload.update(extra)
        with pytest.raises(ValidationError):
            PartnerChartCreateRequest.model_validate(payload)

    def test_question_request_is_strict_and_trimmed(self):
        request = PartnerQuestionCreateRequest.model_validate(
            {
                "client_submission_key": "question-submission-01",
                "question": "  What comes next?  ",
            }
        )
        assert request.question == "What comes next?"

        with pytest.raises(ValidationError):
            PartnerQuestionCreateRequest.model_validate(
                {
                    "client_submission_key": "question-submission-01",
                    "question": "What comes next?",
                    "chart_ref": "cwr_client-controlled",
                }
            )


class TestPartnerConsent:
    def test_purposes_are_normalized_to_the_required_order(self):
        payload = _consent()
        payload["purposes"] = list(reversed(CONSENT_PURPOSES))
        consent = PartnerConsent.model_validate(payload)
        assert consent.purposes == list(CONSENT_PURPOSES)

    @pytest.mark.parametrize(
        ("field", "value"),
        [
            ("subject_consent_attested", False),
            ("subject_consent_attested", 1),
            ("subject_consent_attested", "true"),
            ("policy_version", "2026-12-28"),
            ("policy_version", 20261229),
            ("purposes", CONSENT_PURPOSES[:2]),
            ("purposes", [*CONSENT_PURPOSES, "marketing"]),
            ("purposes", [CONSENT_PURPOSES[0]] * 3),
            ("purposes", []),
            ("purposes", None),
        ],
    )
    def test_consent_requires_exact_attestation_policy_and_purposes(self, field, value):
        payload = _consent()
        payload[field] = value
        with pytest.raises(ValidationError):
            PartnerConsent.model_validate(payload)

    @pytest.mark.parametrize("field", ["subject_consent_attested", "purposes", "policy_version"])
    def test_consent_fields_are_required(self, field):
        payload = _consent()
        del payload[field]
        with pytest.raises(ValidationError):
            PartnerConsent.model_validate(payload)

    def test_unknown_consent_fields_are_rejected(self):
        payload = _consent()
        payload["metadata"] = {"verified": True}
        with pytest.raises(ValidationError):
            PartnerConsent.model_validate(payload)


class TestPartnerResponses:
    def test_chart_response_shape_is_minimal_and_strict(self):
        values = {
            "chart_ref": "cwr_0123456789abcdefghijkl",
            "status": "READY",
            "created_at": datetime(2026, 12, 29, tzinfo=timezone.utc),
            "question_refs": ["qwr_0123456789abcdefghijkl"],
            "idempotent_replay": False,
        }
        response = PartnerChartResponse.model_validate(values)
        assert set(response.model_dump()) == set(values)
        with pytest.raises(ValidationError):
            PartnerChartResponse.model_validate({**values, "birth_details": _birth_details()})

    def test_question_response_shape_is_minimal_and_strict(self):
        values = {
            "chart_ref": "cwr_0123456789abcdefghijkl",
            "question_ref": "qwr_0123456789abcdefghijkl",
            "status": "RECEIVED",
            "created_at": datetime(2026, 12, 29, tzinfo=timezone.utc),
            "idempotent_replay": False,
        }
        response = PartnerQuestionResponse.model_validate(values)
        assert set(response.model_dump()) == set(values)
        with pytest.raises(ValidationError):
            PartnerQuestionResponse.model_validate({**values, "question": "sensitive"})


class TestCanonicalRequestFingerprint:
    def test_semantically_equal_payloads_have_the_same_keyed_fingerprint(self, monkeypatch):
        monkeypatch.setattr(settings, "PARTNER_IDEMPOTENCY_HMAC_SECRET", "fingerprint-test-secret")
        first_payload = _chart_payload()
        second_payload = deepcopy(first_payload)
        second_payload["birth_details"] = dict(reversed(list(second_payload["birth_details"].items())))
        second_payload["birth_details"]["name"] = "Example Subject"
        second_payload["birth_details"]["place_of_birth"] = "Pune, Maharashtra, India"
        second_payload["questions"] = ["What should I focus on this month?"]
        second_payload["consent"]["purposes"] = list(reversed(CONSENT_PURPOSES))
        first = PartnerChartCreateRequest.model_validate(first_payload)
        second = PartnerChartCreateRequest.model_validate(second_payload)

        fingerprint = canonical_request_fingerprint("create_chart", first)
        assert fingerprint == canonical_request_fingerprint("create_chart", second)
        assert re.fullmatch(r"[0-9a-f]{64}", fingerprint)

        canonical = json.dumps(
            {"operation": "create_chart", "payload": first.model_dump(mode="json")},
            ensure_ascii=False,
            separators=(",", ":"),
            sort_keys=True,
        ).encode("utf-8")
        expected = hmac.new(b"fingerprint-test-secret", canonical, hashlib.sha256).hexdigest()
        assert fingerprint == expected
        assert fingerprint != hashlib.sha256(canonical).hexdigest()

    def test_operation_is_part_of_the_fingerprint(self, monkeypatch):
        monkeypatch.setattr(settings, "PARTNER_IDEMPOTENCY_HMAC_SECRET", "fingerprint-test-secret")
        request = PartnerChartCreateRequest.model_validate(_chart_payload())
        assert canonical_request_fingerprint("create_chart", request) != canonical_request_fingerprint(
            "create_chart_v2", request
        )

    def test_fingerprint_contains_no_submitted_raw_value(self, monkeypatch):
        monkeypatch.setattr(settings, "PARTNER_IDEMPOTENCY_HMAC_SECRET", "fingerprint-test-secret")
        payload = _chart_payload()
        markers = ["UNIQUE-SUBJECT-MARKER", "UNIQUE-PLACE-MARKER", "UNIQUE-QUESTION-MARKER"]
        payload["birth_details"]["name"] = markers[0]
        payload["birth_details"]["place_of_birth"] = markers[1]
        payload["questions"] = [markers[2]]
        fingerprint = canonical_request_fingerprint(
            "create_chart", PartnerChartCreateRequest.model_validate(payload)
        )
        assert len(fingerprint) == 64
        assert all(marker not in fingerprint for marker in markers)


class TestPartnerIdempotencySecret:
    def test_local_development_has_an_explicit_placeholder(self):
        configured = _production_settings(
            DATABASE_URL="", PARTNER_IDEMPOTENCY_HMAC_SECRET=_PLACEHOLDER_PARTNER_IDEMPOTENCY_SECRET
        )
        assert configured.PARTNER_IDEMPOTENCY_HMAC_SECRET == _PLACEHOLDER_PARTNER_IDEMPOTENCY_SECRET

    @pytest.mark.parametrize("secret", ["", _PLACEHOLDER_PARTNER_IDEMPOTENCY_SECRET])
    def test_production_rejects_missing_or_placeholder_secret_without_echoing_it(self, secret):
        with pytest.raises(ValidationError) as caught:
            _production_settings(PARTNER_IDEMPOTENCY_HMAC_SECRET=secret)
        errors = caught.value.errors(include_url=False, include_input=False)
        assert any("PARTNER_IDEMPOTENCY_HMAC_SECRET" in error["msg"] for error in errors)

    @pytest.mark.parametrize(
        ("field", "reused_value"),
        [
            ("SECRET_KEY", "web-secret-for-contract-tests"),
            ("AGENT_TOKEN_SECRET", "agent-secret-for-contract-tests"),
            ("CHART_PAYLOAD_KEY", "wZ4o1s0m0c2e8yqzr3n2j0mZs+6MTd6WQPfL8+4t0zY="),
        ],
    )
    def test_production_rejects_reuse_of_each_existing_secret_class(
        self, field, reused_value
    ):
        with pytest.raises(ValidationError) as caught:
            _production_settings(
                **{
                    field: reused_value,
                    "PARTNER_IDEMPOTENCY_HMAC_SECRET": reused_value,
                }
            )
        errors = caught.value.errors(include_url=False, include_input=False)
        assert any("must differ" in error["msg"] for error in errors)
        assert all(reused_value not in error["msg"] for error in errors)

    def test_configured_production_secret_is_accepted(self):
        configured = _production_settings()
        assert configured.PARTNER_IDEMPOTENCY_HMAC_SECRET == "partner-hmac-secret-for-contract-tests"
