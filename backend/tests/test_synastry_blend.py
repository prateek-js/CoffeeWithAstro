"""
Tests for the Dual Blend synastry coffee synthesis (TASK-006).

The Moon-sign roast table and the aspect-keyed combined notes are unit-
tested for completeness (all 144 Sun-A × Moon-B pairs resolve), determinism,
and spot-checked against hand-read table entries. Endpoint coverage lives in
test_synastry.py's TestSynastryEndpoint.
"""
from __future__ import annotations

import pytest

from app.astro.synastry import SIGN_NAMES
from app.services.daily_brew_service import SUN_SIGN_ROAST_PROFILES
from app.services.synastry_blend import (
    MOON_SIGN_ROAST_PROFILES,
    DualBlend,
    compute_dual_blend,
)


class TestMoonRoastTable:
    def test_covers_all_twelve_signs(self):
        assert set(MOON_SIGN_ROAST_PROFILES.keys()) == set(SIGN_NAMES)

    def test_each_entry_has_roast_style_and_mouthfeel(self):
        for sign, profile in MOON_SIGN_ROAST_PROFILES.items():
            assert profile["roast_style"], sign
            assert profile["mouthfeel"], sign

    def test_roast_style_disjoint_from_sun_archetypes(self):
        # The Moon table names roast *styles*, the Sun table bean
        # *archetypes* — no value should appear in both vocabularies.
        sun_values = {p["roast_archetype"] for p in SUN_SIGN_ROAST_PROFILES.values()}
        moon_values = {p["roast_style"] for p in MOON_SIGN_ROAST_PROFILES.values()}
        assert sun_values.isdisjoint(moon_values)


class TestComputeDualBlend:
    def test_resolves_all_144_pairs(self):
        for sun in SIGN_NAMES:
            for moon in SIGN_NAMES:
                blend = compute_dual_blend(sun, moon)
                assert isinstance(blend, DualBlend)

    def test_bean_from_a_sun(self):
        # Aries Sun -> "Bold Espresso Roast" (Task 21's fixed table)
        blend = compute_dual_blend("Aries", "Libra")
        assert blend.bean_archetype == "Bold Espresso Roast"
        assert blend.bean_flavor_notes == [
            "dark chocolate", "smoked cedar", "bright citrus zest",
        ]

    def test_roast_from_b_moon(self):
        # Libra Moon -> "Even-Balanced Medium"
        blend = compute_dual_blend("Aries", "Libra")
        assert blend.roast_style == "Even-Balanced Medium"

    def test_same_sign_note_says_amplifies(self):
        blend = compute_dual_blend("Taurus", "Taurus")
        assert "amplifies" in blend.combined_note

    def test_trine_note_says_harmonious(self):
        # Aries (0) -> Leo (4) is a trine
        blend = compute_dual_blend("Aries", "Leo")
        assert "little bitterness" in blend.combined_note

    def test_shad_ashtaka_note_says_nuanced(self):
        # Aries (0) -> Virgo (5) / Scorpio (7) is the 6/8 axis
        assert "steep" in compute_dual_blend("Aries", "Virgo").combined_note
        assert "steep" in compute_dual_blend("Aries", "Scorpio").combined_note

    def test_opposition_note_says_complementary(self):
        # Aries (0) -> Libra (6) is the 7th axis
        blend = compute_dual_blend("Aries", "Libra")
        assert "supplies" in blend.combined_note

    def test_deterministic(self):
        a = compute_dual_blend("Scorpio", "Pisces")
        b = compute_dual_blend("Scorpio", "Pisces")
        assert a == b

    def test_bean_notes_are_copied_not_aliased(self):
        blend = compute_dual_blend("Cancer", "Pisces")
        blend.bean_flavor_notes.append("tampered")
        assert "tampered" not in SUN_SIGN_ROAST_PROFILES["Cancer"]["flavor_notes"]
        assert "tampered" not in SUN_SIGN_ROAST_PROFILES["Cancer"]["flavor_notes"]

    def test_unknown_sign_raises_keyerror(self):
        with pytest.raises(KeyError):
            compute_dual_blend("Ophiuchus", "Aries")
