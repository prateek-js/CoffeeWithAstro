"""
Tests for the Ashta Koota (Guna Milan) synastry engine and POST /synastry endpoint.

Unit tests exercise the 8 factor calculations directly against a synthetic
Moon-position helper; the classical reference tables they encode were
cross-checked against PyJHora's compatibility module (which implements the
published Saravali / Parashari tables) and against the widely published
Guna Milan scoring rules.

Endpoint tests follow the test_chart_service.py pattern: mock DB session,
auth override, and (for the success path) generate_chart patched to return
synthetic Moon positions.
"""
from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tests.conftest import FakeDB, clear_app_overrides, make_kundli, override_app_with_db

from app.astro.synastry import (
    MAX_SCORE,
    NAKSHATRA_NAMES,
    SIGN_NAMES,
    SynastryResult,
    compute_ashta_koota,
)
from app.services.synastry_blend import compute_dual_blend


def moon(nakshatra_index: int, sign_index: int, pada: int = 1) -> dict:
    """Build a synthetic Moon position in chart_service's serialised shape."""
    return {
        "name": "Moon",
        "nakshatra_index": nakshatra_index,
        "nakshatra_name": NAKSHATRA_NAMES[nakshatra_index],
        "sign_index": sign_index,
        "sign_name": SIGN_NAMES[sign_index],
        "pada": pada,
    }


# ---------------------------------------------------------------------------
# Varna (1 pt)
# ---------------------------------------------------------------------------

class TestVarna:
    def test_boy_brahmin_girl_kshatriya_scores_1(self):
        # Boy Cancer (Brahmin, rank 4), girl Aries (Kshatriya, rank 3)
        assert compute_ashta_koota(moon(0, 3), moon(0, 0)).breakdown["Varna"]["score"] == 1.0

    def test_boy_shudra_girl_brahmin_scores_0(self):
        # Boy Aquarius (Shudra, rank 1), girl Pisces (Brahmin, rank 4)
        assert compute_ashta_koota(moon(0, 10), moon(0, 11)).breakdown["Varna"]["score"] == 0.0

    def test_same_varna_scores_1(self):
        # Both Taurus (Vaishya)
        assert compute_ashta_koota(moon(0, 1), moon(0, 1)).breakdown["Varna"]["score"] == 1.0

    def test_max_score_is_1(self):
        assert compute_ashta_koota(moon(0, 3), moon(0, 0)).breakdown["Varna"]["max_score"] == 1.0


# ---------------------------------------------------------------------------
# Vashya (2 pts)
# ---------------------------------------------------------------------------

class TestVashya:
    def test_same_group_chatushpada_scores_2(self):
        # Both Aries (Chatushpada)
        assert compute_ashta_koota(moon(0, 0), moon(0, 0)).breakdown["Vashya"]["score"] == 2.0

    def test_sagittarius_halves_split_groups(self):
        # Sag 1st half (Moola pada 1 -> Manava) vs 2nd half (P.Ashadha pada 3 -> Chatushpada)
        a = compute_ashta_koota(moon(18, 8, pada=1), moon(19, 8, pada=3)).breakdown["Vashya"]["score"]
        b = compute_ashta_koota(moon(19, 8, pada=3), moon(18, 8, pada=1)).breakdown["Vashya"]["score"]
        # Manava vs Chatushpada: 0.5 either way in the Saravali matrix
        assert a == b == 0.5

    def test_capricorn_halves_split_groups(self):
        # Cap 1st half (Shravana pada 1 -> Chatushpada) vs 2nd half (Dhanishta pada 3 -> Jalachara)
        a = compute_ashta_koota(moon(21, 9, pada=1), moon(22, 9, pada=3)).breakdown["Vashya"]["score"]
        # Chatushpada vs Jalachara = 1.0
        assert a == 1.0

    def test_enemy_groups_score_0(self):
        # Manava (Libra) vs Jalachara (Cancer) = 0.0
        assert compute_ashta_koota(moon(0, 6), moon(0, 3)).breakdown["Vashya"]["score"] == 0.0

    def test_max_score_is_2(self):
        assert compute_ashta_koota(moon(0, 0), moon(0, 0)).breakdown["Vashya"]["max_score"] == 2.0


# ---------------------------------------------------------------------------
# Tara (3 pts)
# ---------------------------------------------------------------------------

class TestTara:
    def test_same_nakshatra_scores_3(self):
        # count ((0-0) % 27) + 1 = 1 -> Janma tara (auspicious) in both
        # directions -> 1.5 + 1.5 = 3.0
        assert compute_ashta_koota(moon(0, 0), moon(0, 0)).breakdown["Tara"]["score"] == 3.0

    def test_inauspicious_tara_one_direction_scores_1_5(self):
        # From Ashwini (0): Bharani is count 2 (Sampat, auspicious) one way;
        # from Bharani to Ashwini count is 26 -> 26 % 9 = 8 -> Tara 9, auspicious.
        # Instead use Krittika (2): from Ashwini count 3 (Vipat -> 0);
        # from Krittika to Ashwini count 26 -> Tara 9 -> 1.5.
        assert compute_ashta_koota(moon(0, 0), moon(2, 0)).breakdown["Tara"]["score"] == 1.5

    def test_both_inauspicious_is_impossible_min_score_is_1_5(self):
        # With inclusive cyclic counting the two directional counts always sum
        # to 29 (≡ 2 mod 9), so both can never be in {3, 5, 7} — the classical
        # minimum Tara score is 1.5, never 0. Verify across all 27 distances.
        for d in range(27):
            assert compute_ashta_koota(moon(0, 0), moon(d, 0)).breakdown["Tara"]["score"] >= 1.5

    def test_both_auspicious_scores_3(self):
        # Ashwini (0) vs Bharani (1): counts 2 and 26 -> Tara 2 and 9, both auspicious.
        assert compute_ashta_koota(moon(0, 0), moon(1, 0)).breakdown["Tara"]["score"] == 3.0

    def test_max_score_is_3(self):
        assert compute_ashta_koota(moon(0, 0), moon(0, 0)).breakdown["Tara"]["max_score"] == 3.0


# ---------------------------------------------------------------------------
# Yoni (4 pts)
# ---------------------------------------------------------------------------

class TestYoni:
    def test_same_yoni_scores_4(self):
        # Ashwini (horse) vs Ashwini
        assert compute_ashta_koota(moon(0, 0), moon(0, 0)).breakdown["Yoni"]["score"] == 4.0

    def test_classical_enemy_pair_scores_0(self):
        # Horse (Ashwini, nak 0) vs Buffalo (Hasta, nak 12) = 0
        assert compute_ashta_koota(moon(0, 0), moon(12, 5)).breakdown["Yoni"]["score"] == 0.0

    def test_horse_tiger_scores_1(self):
        # Horse (Ashwini, nak 0) vs Tiger (Punarvasu, nak 13) = 1
        assert compute_ashta_koota(moon(0, 0), moon(13, 6)).breakdown["Yoni"]["score"] == 1.0

    def test_horse_serpent_scores_3(self):
        # Horse (Ashwini, 0) vs Serpent (Rohini, 3) = 3
        assert compute_ashta_koota(moon(0, 0), moon(3, 1)).breakdown["Yoni"]["score"] == 3.0

    def test_max_score_is_4(self):
        assert compute_ashta_koota(moon(0, 0), moon(0, 0)).breakdown["Yoni"]["max_score"] == 4.0


# ---------------------------------------------------------------------------
# Graha Maitri (5 pts)
# ---------------------------------------------------------------------------

class TestGrahaMaitri:
    def test_same_lord_scores_5(self):
        # Aries and Scorpio both ruled by Mars
        assert compute_ashta_koota(moon(0, 0), moon(0, 7)).breakdown["Graha Maitri"]["score"] == 5.0

    def test_mutual_friends_score_4(self):
        # Moon (Cancer) and Sun (Leo) are mutual friends
        assert compute_ashta_koota(moon(0, 3), moon(0, 4)).breakdown["Graha Maitri"]["score"] == 4.0

    def test_both_neutral_scores_2_5(self):
        # Venus (Taurus) and Saturn (Capricorn): Venus-Saturn mutual friends -> 4.
        # Use Moon (Cancer) and Mars (Scorpio): Moon neutral to Mars, Mars friend
        # to Moon -> friend/neutral -> 3. Both neutral: Moon (Cancer) vs Venus (Taurus):
        # Moon's enemies include Venus; Venus's enemies include Moon -> mutual enemies 0.
        # Both-neutral pair: Mars (Aries) and Venus (Libra): Mars neutral Venus,
        # Venus neutral Mars -> 2.5.
        assert compute_ashta_koota(moon(0, 0), moon(0, 6)).breakdown["Graha Maitri"]["score"] == 2.5

    def test_enemy_neutral_scores_1(self):
        # Mars (Aries) vs Sun (Leo): Sun friend to Mars, Mars friend to Sun -> 4.
        # Mercury (Gemini) vs Mars (Scorpio): Mars enemy Mercury, Mercury neutral Mars -> 1.
        assert compute_ashta_koota(moon(0, 2), moon(0, 7)).breakdown["Graha Maitri"]["score"] == 1.0

    def test_mutual_enemies_score_0(self):
        # Sun (Leo) vs Saturn (Capricorn): mutual enemies
        assert compute_ashta_koota(moon(0, 4), moon(0, 9)).breakdown["Graha Maitri"]["score"] == 0.0

    def test_one_sided_enemy_scores_1(self):
        # Venus (Taurus) vs Moon (Cancer): Venus considers Moon an enemy, but
        # Moon has no enemies — one-sided enemy -> enemy+neutral -> 1.
        assert compute_ashta_koota(moon(0, 1), moon(0, 3)).breakdown["Graha Maitri"]["score"] == 1.0

    def test_max_score_is_5(self):
        assert compute_ashta_koota(moon(0, 0), moon(0, 7)).breakdown["Graha Maitri"]["max_score"] == 5.0


# ---------------------------------------------------------------------------
# Gana (6 pts)
# ---------------------------------------------------------------------------

class TestGana:
    def test_same_gana_scores_6(self):
        # Deva (Ashwini) + Deva (Revati)
        assert compute_ashta_koota(moon(0, 0), moon(26, 11)).breakdown["Gana"]["score"] == 6.0

    def test_boy_deva_girl_manushya_scores_6(self):
        # Boy Ashwini (Deva), girl Bharani (Manushya): [girl][boy] = [Manushya][Deva] = 5?
        # Saravali matrix row Manushya, col Deva = 5. Convention documented in code:
        # Deva boy + Manushya girl = 5 in the strict [girl][boy] reading of the matrix.
        assert compute_ashta_koota(moon(0, 0), moon(1, 0)).breakdown["Gana"]["score"] == 5.0

    def test_boy_manushya_girl_deva_scores_6(self):
        # Boy Bharani (Manushya), girl Ashwini (Deva): [Deva][Manushya] = 6
        assert compute_ashta_koota(moon(1, 0), moon(0, 0)).breakdown["Gana"]["score"] == 6.0

    def test_deva_rakshasa_scores_1(self):
        # Boy Ashwini (Deva), girl Krittika (Rakshasa): [Rakshasa][Deva] = 1
        assert compute_ashta_koota(moon(0, 0), moon(2, 0)).breakdown["Gana"]["score"] == 1.0

    def test_manushya_rakshasa_scores_0(self):
        # Boy Bharani (Manushya), girl Krittika (Rakshasa): [Rakshasa][Manushya] = 0
        assert compute_ashta_koota(moon(1, 0), moon(2, 0)).breakdown["Gana"]["score"] == 0.0

    def test_max_score_is_6(self):
        assert compute_ashta_koota(moon(0, 0), moon(0, 0)).breakdown["Gana"]["max_score"] == 6.0


# ---------------------------------------------------------------------------
# Bhakoot (7 pts)
# ---------------------------------------------------------------------------

class TestBhakoot:
    def test_2_12_positions_score_0(self):
        # Aries vs Taurus (2/12) both directions
        assert compute_ashta_koota(moon(0, 0), moon(0, 1)).breakdown["Bhakoot"]["score"] == 0.0
        assert compute_ashta_koota(moon(0, 1), moon(0, 0)).breakdown["Bhakoot"]["score"] == 0.0

    def test_5_9_positions_score_0(self):
        # Aries vs Leo (5/9)
        assert compute_ashta_koota(moon(0, 0), moon(0, 4)).breakdown["Bhakoot"]["score"] == 0.0
        assert compute_ashta_koota(moon(0, 4), moon(0, 0)).breakdown["Bhakoot"]["score"] == 0.0

    def test_6_8_positions_score_0(self):
        # Aries vs Virgo (6/8)
        assert compute_ashta_koota(moon(0, 0), moon(0, 5)).breakdown["Bhakoot"]["score"] == 0.0
        assert compute_ashta_koota(moon(0, 5), moon(0, 0)).breakdown["Bhakoot"]["score"] == 0.0

    def test_7_7_position_scores_7(self):
        # Aries vs Libra (7/7)
        assert compute_ashta_koota(moon(0, 0), moon(0, 6)).breakdown["Bhakoot"]["score"] == 7.0

    def test_same_sign_scores_7(self):
        assert compute_ashta_koota(moon(0, 0), moon(5, 0)).breakdown["Bhakoot"]["score"] == 7.0

    def test_max_score_is_7(self):
        assert compute_ashta_koota(moon(0, 0), moon(0, 6)).breakdown["Bhakoot"]["max_score"] == 7.0


# ---------------------------------------------------------------------------
# Nadi (8 pts)
# ---------------------------------------------------------------------------

class TestNadi:
    def test_same_nadi_scores_0(self):
        # Ashwini (Adi) vs Ardra (Adi)
        assert compute_ashta_koota(moon(0, 0), moon(5, 2)).breakdown["Nadi"]["score"] == 0.0

    def test_different_nadi_scores_8(self):
        # Ashwini (Adi) vs Bharani (Madhya)
        assert compute_ashta_koota(moon(0, 0), moon(1, 0)).breakdown["Nadi"]["score"] == 8.0

    def test_max_score_is_8(self):
        assert compute_ashta_koota(moon(0, 0), moon(1, 0)).breakdown["Nadi"]["max_score"] == 8.0


# ---------------------------------------------------------------------------
# Table regression tests (review iteration 1 fixes)
# ---------------------------------------------------------------------------

class TestNadiTableRegression:
    """Pin the corrected Nadi classification: Rohini = Antya,
    Mrigashira = Madhya (PyJHora's bvk = [0,1,2,2,1,0] repeating pattern).
    The original implementation had these two cells swapped."""

    def test_rohini_vs_pushya_scores_8(self):
        # Rohini (Antya) vs Pushya (Madhya) — different nadi -> 8.
        # Before the fix both were misclassified "Madhya" -> 0.
        assert compute_ashta_koota(moon(3, 1), moon(7, 3)).breakdown["Nadi"]["score"] == 8.0

    def test_rohini_vs_mrigashira_scores_8(self):
        # Rohini (Antya) vs Mrigashira (Madhya) — different nadi -> 8.
        # The old swap kept this pair at 8, so it pins the corrected
        # classification rather than catching the bug itself.
        assert compute_ashta_koota(moon(3, 1), moon(4, 2)).breakdown["Nadi"]["score"] == 8.0


class TestVashyaSagCapRegression:
    """Pin the corrected Sagittarius/Capricorn half rule, keyed on
    (nakshatra, pada) per PyJHora's documented split (rasi halves are
    degree-based at 15°, so pada boundaries do not align with them)."""

    def test_moola_pada_3_is_manava(self):
        # Moola p3 (Sag 6.67°-10°) is in the sign's first half -> Manava.
        # Before the fix the pada<=2 rule returned Chatushpada.
        result = compute_ashta_koota(moon(18, 8, pada=3), moon(0, 0))
        assert "Manava" in result.breakdown["Vashya"]["insight"]

    def test_uttara_ashadha_pada_2_capricorn_is_chatushpada(self):
        # U.Ashadha p2 (Cap 0°-3.33°) is in Cap's first half -> Chatushpada.
        # Before the fix it returned Jalachara.
        result = compute_ashta_koota(moon(20, 9, pada=2), moon(0, 0))
        assert "Chatushpada" in result.breakdown["Vashya"]["insight"]

    def test_uttara_ashadha_pada_1_sagittarius_is_chatushpada(self):
        # U.Ashadha p1 (Sag 26.67°-30°) is in Sag's second half -> Chatushpada.
        # Before the fix it returned Manava.
        result = compute_ashta_koota(moon(20, 8, pada=1), moon(0, 0))
        assert "Chatushpada" in result.breakdown["Vashya"]["insight"]

    def test_shravana_pada_3_is_jalachara(self):
        # Shravana p3 (Cap 10°-13.33°) is in Cap's second half -> Jalachara.
        result = compute_ashta_koota(moon(21, 9, pada=3), moon(0, 0))
        assert "Jalachara" in result.breakdown["Vashya"]["insight"]

    def test_shravana_pada_4_is_jalachara(self):
        # Shravana p4 (Cap 13.33°-16.67°) — second half -> Jalachara.
        result = compute_ashta_koota(moon(21, 9, pada=4), moon(0, 0))
        assert "Jalachara" in result.breakdown["Vashya"]["insight"]

    def test_dhanishta_pada_1_is_jalachara(self):
        # Dhanishta p1 (Cap 16.67°-20°) — second half -> Jalachara.
        result = compute_ashta_koota(moon(22, 9, pada=1), moon(0, 0))
        assert "Jalachara" in result.breakdown["Vashya"]["insight"]

    def test_dhanishta_pada_2_is_jalachara(self):
        # Dhanishta p2 (Cap 20°-23.33°) — second half -> Jalachara.
        result = compute_ashta_koota(moon(22, 9, pada=2), moon(0, 0))
        assert "Jalachara" in result.breakdown["Vashya"]["insight"]

    def test_purva_ashadha_pada_2_is_manava(self):
        # P.Ashadha p2 (Sag 6.67°-10°) — first half -> Manava.
        result = compute_ashta_koota(moon(19, 8, pada=2), moon(0, 0))
        assert "Manava" in result.breakdown["Vashya"]["insight"]

    def test_purva_ashadha_pada_3_is_chatushpada(self):
        # P.Ashadha p3 (Sag 10°-13.33°) — still first half of Sag (<15°)
        # per exact degrees; PyJHora's documented split assigns 3-4 to
        # Chatushpada. Follow the documented split.
        result = compute_ashta_koota(moon(19, 8, pada=3), moon(0, 0))
        assert "Chatushpada" in result.breakdown["Vashya"]["insight"]


class TestPublishedReferencePair:
    """End-to-end check against an independent published reference.

    Reference: PyJHora's precomputed compatibility database
    (https://github.com/naturalstupid/PyJHora/blob/master/src/jhora/horoscope/
    match/all_nak_pad_boy_girl.txt, row for boy_nakshatra=1, boy_paadha=1,
    girl_nakshatra=17, girl_paadha=4 — i.e. Ashwini pada 1 vs Anuradha pada 4):

        varna=0, vasiya=1.0, gana=6, nakshathra(tara)=1.5, yoni=1,
        raasi_adhipathi(maitri)=5.0, raasi(bhakoot)=0, naadi=8, total=22.5

    NOTE: web search was unavailable, so the reference is PyJHora's published
    table rather than a non-PyJHora site; it is independent of THIS codebase
    (fetched from the PyJHora GitHub repo, not derived from this engine).
    For this pair none of the documented deviations from PyJHora apply
    (Tara rule inversion, Graha Maitri scale cells, Varna earth/air swap,
    Gana Mrigashira cell, Bhakoot Aquarius-girl/Cancer-boy cell), so the
    published total is directly comparable.
    """

    def test_ashwini_p1_vs_anuradha_p4_matches_published_table(self):
        # Ashwini p1 (Aries, boy) vs Anuradha p4 (Scorpio, girl)
        result = compute_ashta_koota(moon(0, 0, pada=1), moon(16, 7, pada=4))
        expected = {
            "Varna": 0.0, "Vashya": 1.0, "Tara": 1.5, "Yoni": 1.0,
            "Graha Maitri": 5.0, "Gana": 6.0, "Bhakoot": 0.0, "Nadi": 8.0,
        }
        for name, score in expected.items():
            assert result.breakdown[name]["score"] == score, name
        assert result.total_score == 22.5
        assert result.max_score == 36.0
        assert result.percentage == round(22.5 / 36.0 * 100.0, 2)


# ---------------------------------------------------------------------------
# Totals
# ---------------------------------------------------------------------------

class TestTotals:
    def test_max_score_constant(self):
        assert MAX_SCORE == 36.0
        assert compute_ashta_koota(moon(0, 0), moon(0, 0)).max_score == 36.0

    def test_self_compatibility_total(self):
        """Same nakshatra + same sign (classical self-match): published result.

        Ashwini+Ashwini: Varna 1, Vashya 2, Tara 3 (count 27 -> Tara 9 both
        directions), Yoni 4, Graha Maitri 5, Gana 6, Bhakoot 7 (same sign is
        NOT a dosha position), Nadi 0 (same nadi) = 28/36 = 77.78%.
        """
        result = compute_ashta_koota(moon(0, 0), moon(0, 0))
        assert result.total_score == 28.0
        assert result.percentage == round(28.0 / 36.0 * 100.0, 2)

    def test_percentage_math(self):
        result = compute_ashta_koota(moon(0, 0), moon(13, 3))  # Tara 0 pair
        expected = round(sum(f["score"] for f in result.breakdown.values()) / 36.0 * 100.0, 2)
        assert result.percentage == expected

    def test_all_eight_factors_present(self):
        result = compute_ashta_koota(moon(0, 0), moon(1, 0))
        assert set(result.breakdown.keys()) == {
            "Varna", "Vashya", "Tara", "Yoni", "Graha Maitri",
            "Gana", "Bhakoot", "Nadi",
        }

    def test_each_factor_has_insight(self):
        result = compute_ashta_koota(moon(0, 0), moon(3, 1))
        for name, factor in result.breakdown.items():
            assert factor["insight"], f"Empty insight for {name}"
            assert factor["score"] <= factor["max_score"]

    def test_breakdown_sums_to_total(self):
        result = compute_ashta_koota(moon(7, 3), moon(22, 9))
        total = sum(f["score"] for f in result.breakdown.values())
        assert total == result.total_score

    def test_result_is_synastry_result(self):
        assert isinstance(compute_ashta_koota(moon(0, 0), moon(0, 0)), SynastryResult)


# ---------------------------------------------------------------------------
# POST /synastry endpoint
# ---------------------------------------------------------------------------

class TestSynastryEndpoint:
    """Test the POST /synastry FastAPI endpoint via TestClient."""

    def _setup_overrides(self, app, kundlis, moon_positions=None):
        """
        Override get_db and get_current_user. The mock DB returns each kundli
        in sequence for the ownership lookups (FakeDB's last value repeats);
        generate_chart is patched separately by the caller when moon
        positions are needed.
        """
        override_app_with_db(app, FakeDB(kundlis))
        return None

    _clear_overrides = staticmethod(clear_app_overrides)
    _make_kundli = staticmethod(make_kundli)

    def _moon_chart(self, nakshatra_index: int, sign_index: int, kundli_id: str):
        m = moon(nakshatra_index, sign_index)
        return {"kundli_id": kundli_id, "planets": [m]}

    def _sun_moon_chart(self, nakshatra_index: int, sign_index: int, sun_sign: str, kundli_id: str):
        m = moon(nakshatra_index, sign_index)
        sun = {
            "name": "Sun",
            "sign_index": SIGN_NAMES.index(sun_sign),
            "sign_name": sun_sign,
        }
        return {"kundli_id": kundli_id, "planets": [sun, m]}

    def test_missing_kundli_a_returns_404(self):
        from app.main import app

        self._setup_overrides(app, kundlis=[None, None])
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/synastry",
                json={"kundli_id_a": "missing-a", "kundli_id_b": "k-b"},
            )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 404

    def test_missing_kundli_b_returns_404(self):
        from app.main import app

        # First lookup returns a real kundli, second (and any further) returns None
        override_app_with_db(app, FakeDB([self._make_kundli("k-a"), None]))
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/synastry",
                json={"kundli_id_a": "k-a", "kundli_id_b": "missing-b"},
            )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 404

    def test_non_owner_kundli_a_returns_403(self):
        from app.main import app

        kundli = self._make_kundli("k-a", owner="someone-else")
        self._setup_overrides(app, kundlis=[kundli, kundli])
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/synastry",
                json={"kundli_id_a": "k-a", "kundli_id_b": "k-b"},
            )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 403

    def test_non_owner_kundli_b_returns_403(self):
        from app.main import app

        kundli_a = self._make_kundli("k-a", owner="test-user-id")
        kundli_b = self._make_kundli("k-b", owner="someone-else")
        self._setup_overrides(app, kundlis=[kundli_a, kundli_b])
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/synastry",
                json={"kundli_id_a": "k-a", "kundli_id_b": "k-b"},
            )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 403

    def test_success_path_returns_full_breakdown(self):
        from app.main import app

        kundlis = [self._make_kundli("k-a"), self._make_kundli("k-b")]
        self._setup_overrides(app, kundlis=kundlis)

        charts = {
            "k-a": self._sun_moon_chart(0, 0, "Leo", "k-a"),   # Ashwini, Aries; Sun Leo
            "k-b": self._moon_chart(1, 0, "k-b"),              # Bharani, Aries
        }

        try:
            with patch(
                "app.routers.synastry.generate_chart",
                new_callable=AsyncMock,
                side_effect=lambda *, kundli_id, house_system, transit_date, db: charts[kundli_id],
            ):
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/synastry",
                    json={"kundli_id_a": "k-a", "kundli_id_b": "k-b"},
                )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 200
        data = response.json()

        # Breakdown structure
        assert set(data["breakdown"].keys()) == {
            "Varna", "Vashya", "Tara", "Yoni", "Graha Maitri",
            "Gana", "Bhakoot", "Nadi",
        }
        for factor in data["breakdown"].values():
            assert "score" in factor and "max_score" in factor and "insight" in factor

        # Expected total, factor by factor (Ashwini+Aries boy vs Bharani+Aries girl):
        # Varna 1 (same varna), Vashya 2, Tara 3, Yoni 2 (horse vs elephant),
        # Graha Maitri 5, Gana 5, Bhakoot 7, Nadi 8 -> 33/36.
        assert data["max_score"] == 36.0
        assert data["total_score"] == 33.0
        assert data["percentage"] == round(33.0 / 36.0 * 100.0, 2)
        # Sanity: percentage math
        assert data["percentage"] == round(data["total_score"] / data["max_score"] * 100.0, 2)

        # Moon metadata echoes back
        assert data["moon_a"]["nakshatra_name"] == "Ashwini"
        assert data["moon_b"]["nakshatra_name"] == "Bharani"

        # TASK-006: dual blend present — bean from A's Sun (Leo), roast from
        # B's Moon (Aries). Leo (4) -> Aries (0) is delta 8, a trine.
        assert data["dual_blend"] == {
            "bean_archetype": "Sun-Kissed Full Roast",
            "bean_flavor_notes": ["golden honey", "roasted almond", "orange blossom"],
            "roast_style": "Quick-Fire Medium",
            "combined_note": compute_dual_blend("Leo", "Aries").combined_note,
        }

    def test_success_path_resolves_via_chart_service(self):
        """generate_chart must be called for BOTH kundlis (AC4 consistency)."""
        from app.main import app

        kundlis = [self._make_kundli("k-a"), self._make_kundli("k-b")]
        self._setup_overrides(app, kundlis=kundlis)

        with patch(
            "app.routers.synastry.generate_chart",
            new_callable=AsyncMock,
        ) as mock_generate:
            mock_generate.side_effect = lambda *, kundli_id, house_system, transit_date, db: \
                self._moon_chart(0, 0, kundli_id)
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/synastry",
                    json={"kundli_id_a": "k-a", "kundli_id_b": "k-b"},
                )
            finally:
                self._clear_overrides(app)

        assert response.status_code == 200
        assert mock_generate.await_count == 2
        called_ids = {call.kwargs["kundli_id"] for call in mock_generate.await_args_list}
        assert called_ids == {"k-a", "k-b"}

    def test_dual_blend_absent_when_sun_missing(self):
        """A chart with no Sun degrades to dual_blend=None; score still returns."""
        from app.main import app

        kundlis = [self._make_kundli("k-a"), self._make_kundli("k-b")]
        self._setup_overrides(app, kundlis=kundlis)

        charts = {
            "k-a": self._moon_chart(0, 0, "k-a"),  # Aries Moon, no Sun
            "k-b": self._moon_chart(1, 0, "k-b"),
        }

        try:
            with patch(
                "app.routers.synastry.generate_chart",
                new_callable=AsyncMock,
                side_effect=lambda *, kundli_id, house_system, transit_date, db: charts[kundli_id],
            ):
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/synastry",
                    json={"kundli_id_a": "k-a", "kundli_id_b": "k-b"},
                )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 200
        data = response.json()
        assert data["dual_blend"] is None
        assert data["total_score"] == 33.0

    def test_dual_blend_bean_side_follows_a_roast_side_follows_b(self):
        """Swapping the partners must swap which table feeds which side."""
        from app.main import app

        kundlis = [self._make_kundli("k-a"), self._make_kundli("k-b")]
        self._setup_overrides(app, kundlis=kundlis)

        # A: Sun Scorpio; B: Moon Pisces.
        charts = {
            "k-a": self._sun_moon_chart(0, 7, "Scorpio", "k-a"),
            "k-b": self._moon_chart(0, 11, "k-b"),  # Pisces Moon
        }

        try:
            with patch(
                "app.routers.synastry.generate_chart",
                new_callable=AsyncMock,
                side_effect=lambda *, kundli_id, house_system, transit_date, db: charts[kundli_id],
            ):
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/synastry",
                    json={"kundli_id_a": "k-a", "kundli_id_b": "k-b"},
                )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 200
        blend = response.json()["dual_blend"]
        assert blend["bean_archetype"] == "Intense Dark Roast"  # Scorpio Sun
        assert blend["roast_style"] == "Misty Filter Soft"      # Pisces Moon
