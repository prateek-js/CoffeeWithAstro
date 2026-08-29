"""
Ashta Koota (Guna Milan) Vedic synastry engine.

Computes the classical 8-factor marriage compatibility score between two
Moon positions, totalling 36 points:

  Varna (1) + Vashya (2) + Tara (3) + Yoni (4) + Graha Maitri (5)
  + Gana (6) + Bhakoot (7) + Nadi (8) = 36

Convention
----------
A is the "boy"/first partner, B is the "girl"/second partner. All classical
lookup matrices are indexed [girl][boy] i.e. [B][A], matching the widely
used northern-Indian convention. (The asymmetry matters for Gana and for one
cell of the Vashya matrix; the other factors are symmetric.)

Sources
-------
The lookup tables were audited against PyJHora
(https://github.com/naturalstupid/PyJHora, src/jhora/horoscope/match/
compatibility.py), which implements the standard published tables
(Saravali-derived Vashya and Gana matrices, the classical 14x14 Yoni matrix,
the Parashari natural-relationship matrix for Graha Maitri, and the standard
Nadi classification). Accuracy status per factor:

  Matches PyJHora exactly: Vashya score matrix, Yoni mapping + matrix,
  Nadi classification (repeating pattern
  [Adi, Madhya, Antya, Antya, Madhya, Adi]).

  Match PyJHora modulo two PyJHora-side inconsistencies with the published
  standard, where we follow the standard:
  (a) Gana: PyJHora's _find_gana classifies Mrigashira as Manushya; the
      standard classification is Deva (we use Deva).
  (b) Bhakoot: PyJHora's raasi_array scores girl-Aquarius/boy-Cancer as 7,
      although that is a 5/9 position; the standard 0/7 rule (which we
      apply unconditionally) scores it 0.

  Deliberate deviations from PyJHora, documented inline:
  (1) Varna: PyJHora's sign list swaps the Vaishya/Shudra assignments for
      Taurus/Gemini; we use the standard earth=Vaishya, air=Shudra assignment.
  (2) Graha Maitri: computed from the Parashari friendship table plus the
      standard point scale (5/4/3/2.5/1/0) rather than PyJHora's points
      matrix, which is inconsistent with the published scale in a few cells
      (worked examples inline at the scale definition).
  (3) Vashya Sag/Capricorn halves: keyed on (nakshatra, pada) following
      PyJHora's documented split, since the degree-based 15° rasi-half
      boundary does not align with pada boundaries (a pada is 3°20');
      the listed padas map unambiguously to one side of the boundary.
  (4) Tara: PyJHora's nakshathra_porutham awards 1.5 when count%9 is in
      {3, 5, 7} — the inverse of the classical rule; we encode the
      classical rule (auspicious taras 3/5/7 -> 0). Not "verified against
      PyJHora" in the byte-for-byte sense the other tables are.

Not implemented (deliberately, per plan scope): Bhakoot dosha-parihara
exceptions (e.g. same-sign or 7/7 with friendly sign lords cancelling the
dosha). The standard 0/7 rule is applied unconditionally.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Mapping

# ---------------------------------------------------------------------------
# Sign / nakshatra name tables (sidereal, 0-indexed)
# ---------------------------------------------------------------------------

SIGN_NAMES = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]

NAKSHATRA_NAMES = [
    "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
    "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni",
    "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha",
    "Jyeshtha", "Moola", "Purva Ashadha", "Uttara Ashadha", "Shravana",
    "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada",
    "Revati",
]

MAX_SCORE = 36.0

# ---------------------------------------------------------------------------
# Varna (1 pt)
# ---------------------------------------------------------------------------

VARNA_NAMES = ["Shudra", "Vaishya", "Kshatriya", "Brahmin"]  # rank 1..4

# sign_index (0-11) -> varna rank (Brahmin=4, Kshatriya=3, Vaishya=2, Shudra=1)
# water (Cancer, Scorpio, Pisces) = Brahmin; fire (Aries, Leo, Sag) = Kshatriya;
# earth (Taurus, Virgo, Cap) = Vaishya; air (Gemini, Libra, Aqua) = Shudra.
_VARNA_RANK_BY_SIGN = [3, 2, 1, 4, 3, 2, 1, 4, 3, 2, 1, 4]


def _varna(sign_index_a: int, sign_index_b: int) -> float:
    """Boy's varna rank >= girl's varna rank -> 1, else 0."""
    return 1.0 if _VARNA_RANK_BY_SIGN[sign_index_a] >= _VARNA_RANK_BY_SIGN[sign_index_b] else 0.0


# ---------------------------------------------------------------------------
# Vashya (2 pts)
# ---------------------------------------------------------------------------
#
# Vashya groups by sign; the halves of Sagittarius and Capricorn are resolved
# per (nakshatra, pada) below:
#   Chatushpada (quadruped): Aries, Taurus, Sag 2nd half, Cap 1st half
#   Manava (human):          Gemini, Virgo, Libra, Aquarius, Sag 1st half
#   Jalachara (water):       Cancer, Pisces, Cap 2nd half
#   Vanachara (wild):        Leo
#   Keeta (insect):          Scorpio
#
# Score matrix from Saravali (via PyJHora), indexed [girl][boy] — matching
# PyJHora's VasiyaArray[Gvk][Bvk] — categories ordered (Chatushpada, Manava,
# Jalachara, Vanachara, Keeta). Diagonal = 2 (same group), 0.5/1 = partial,
# 0 = enemy groups.

_VASHYA_GROUP_ORDER = ["Chatushpada", "Manava", "Jalachara", "Vanachara", "Keeta"]

_VASHYA_MATRIX = [
    [2.0, 0.5, 1.0, 0.0, 2.0],
    [0.5, 2.0, 0.0, 0.0, 0.0],
    [1.0, 0.0, 2.0, 2.0, 2.0],
    [0.0, 0.0, 2.0, 2.0, 0.0],
    [1.0, 0.0, 1.0, 0.0, 2.0],
]

# Sagittarius/Capricorn halves: rasi halves are defined by degree within the
# sign (boundary at 15°), while a nakshatra pada is 3°20' — the two do not
# align pada-for-pada. We therefore key on (nakshatra, pada), following
# PyJHora's documented split, which agrees with the exact degree ranges
# (the listed padas map unambiguously to one side of the 15° boundary):
#   Sagittarius — Manava:      Moola (any pada), P.Ashadha 1-2 (Sag 0°-10°)
#                Chatushpada:  P.Ashadha 3-4, U.Ashadha 1 (Sag 10°-30°)
#   Capricorn   — Chatushpada: U.Ashadha 2-4, Shravana 1-2 (Cap 0°-10°)
#                Jalachara:    Shravana 3-4, Dhanishta 1-2 (Cap 10°-20°)
_SAG_CAP_VASHYA_BY_NAKSHATRA_PADA = {
    (18, 1): "Manava", (18, 2): "Manava", (18, 3): "Manava", (18, 4): "Manava",
    (19, 1): "Manava", (19, 2): "Manava",
    (19, 3): "Chatushpada", (19, 4): "Chatushpada",
    (20, 1): "Chatushpada",
    (20, 2): "Chatushpada", (20, 3): "Chatushpada", (20, 4): "Chatushpada",
    (21, 1): "Chatushpada", (21, 2): "Chatushpada",
    (21, 3): "Jalachara", (21, 4): "Jalachara",
    (22, 1): "Jalachara", (22, 2): "Jalachara",
}


def _vashya_group(sign_index: int, pada: int, nakshatra_index: int | None = None) -> str:
    # pada is 1-4
    if sign_index in (0, 1):  # Aries, Taurus
        return "Chatushpada"
    if sign_index in (8, 9):  # Sagittarius, Capricorn — (nakshatra, pada)-keyed table below
        assert nakshatra_index is not None
        group = _SAG_CAP_VASHYA_BY_NAKSHATRA_PADA.get((nakshatra_index, pada))
        if group is not None:
            return group
    if sign_index in (2, 5, 6, 10):  # Gemini, Virgo, Libra, Aquarius
        return "Manava"
    if sign_index in (3, 11):  # Cancer, Pisces
        return "Jalachara"
    if sign_index == 4:  # Leo
        return "Vanachara"
    return "Keeta"  # Scorpio


def _vashya(sign_index_a: int, pada_a: int, sign_index_b: int, pada_b: int,
            nak_a: int, nak_b: int) -> float:
    gi = _VASHYA_GROUP_ORDER.index(_vashya_group(sign_index_a, pada_a, nak_a))
    gj = _VASHYA_GROUP_ORDER.index(_vashya_group(sign_index_b, pada_b, nak_b))
    # [girl][boy] convention; the matrix is symmetric except (Chatushpada,
    # Jalachara) which we index consistently.
    return _VASHYA_MATRIX[gj][gi]


# ---------------------------------------------------------------------------
# Tara (3 pts)
# ---------------------------------------------------------------------------
#
# Count inclusively (cyclic over 27) from one partner's nakshatra to the
# other's; reduce mod 9 (0 -> 9). Taras 3 (Vipat), 5 (Pratyari) and
# 7 (Naidhana) are inauspicious -> 0; all others -> 1.5. Both directions
# count, each worth 1.5. Note: same nakshatra gives count
# ((nak - nak) % 27) + 1 = 1 — Janma tara, auspicious -> 1.5 per direction,
# so 1.5 + 1.5 = 3.

_TARA_NAMES = [
    "Janma", "Sampat", "Vipat", "Kshema", "Pratyari",
    "Sadhaka", "Vadha", "Mitra", "Ati-Mitra",
]


def _tara_direction(nak_from: int, nak_to: int) -> float:
    count = ((nak_to - nak_from) % 27) + 1  # inclusive cyclic count, 1..27
    tara = count % 9 or 9  # 0 -> 9
    return 1.5 if tara not in (3, 5, 7) else 0.0


def _tara(nak_a: int, nak_b: int) -> float:
    return _tara_direction(nak_a, nak_b) + _tara_direction(nak_b, nak_a)


# ---------------------------------------------------------------------------
# Yoni (4 pts)
# ---------------------------------------------------------------------------
#
# 27 nakshatras -> 14 yoni animals (0-indexed):
#   0 Ashwa (horse), 1 Gaja (elephant), 2 Mesha (sheep/goat), 3 Sarpa (serpent),
#   4 Shwan (dog), 5 Marjara (cat), 6 Mushaka (rat), 7 Gau (cow),
#   8 Mahisha (buffalo), 9 Vyaghra (tiger), 10 Mriga (deer), 11 Vanara (monkey),
#   12 Nakula (mongoose), 13 Simha (lion)
# Mapping verified against PyJHora yoni_mappings.

_YONI_NAMES = [
    "Ashwa (Horse)", "Gaja (Elephant)", "Mesha (Sheep)", "Sarpa (Serpent)",
    "Shwan (Dog)", "Marjara (Cat)", "Mushaka (Rat)", "Gau (Cow)",
    "Mahisha (Buffalo)", "Vyaghra (Tiger)", "Mriga (Deer)", "Vanara (Monkey)",
    "Nakula (Mongoose)", "Simha (Lion)",
]

_YONI_BY_NAKSHATRA = [
    0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9,
    8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1,
]

# Classical 14x14 yoni compatibility matrix (Saravali via PyJHora), symmetric.
_YONI_MATRIX = [
    [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 1, 3, 2, 1],
    [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
    [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
    [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
    [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
    [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
    [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2],
    [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
    [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
    [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
    [1, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
    [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
    [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2],
    [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4],
]


def _yoni(nak_a: int, nak_b: int) -> float:
    return float(_YONI_MATRIX[_YONI_BY_NAKSHATRA[nak_b]][_YONI_BY_NAKSHATRA[nak_a]])


# ---------------------------------------------------------------------------
# Graha Maitri (5 pts)
# ---------------------------------------------------------------------------
#
# Moon-sign lords, 0-indexed by sign:
#   0 Sun, 1 Moon, 2 Mars, 3 Mercury, 4 Jupiter, 5 Venus, 6 Saturn
_LORD_BY_SIGN = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4]

# Parashari natural relationships (planetary friendship table):
#   Sun:     friends Moon, Mars, Jupiter; neutral Mercury; enemies Venus, Saturn
#   Moon:    friends Sun, Mercury; neutral Mars, Jupiter, Venus, Saturn
#   Mars:    friends Sun, Moon, Jupiter; neutral Venus, Saturn; enemy Mercury
#   Mercury: friends Sun, Venus; neutral Mars, Jupiter, Saturn; enemy Moon
#   Jupiter: friends Sun, Moon, Mars; neutral Saturn; enemies Mercury, Venus
#   Venus:   friends Mercury, Saturn; neutral Mars, Jupiter; enemies Sun, Moon
#   Saturn:  friends Mercury, Venus; neutral Jupiter; enemies Sun, Moon, Mars
_FRIENDS = {
    0: {1, 2, 4}, 1: {0, 3}, 2: {0, 1, 4}, 3: {0, 5},
    4: {0, 1, 2}, 5: {3, 6}, 6: {3, 5},
}
_ENEMIES = {
    0: {5, 6}, 1: set(), 2: {3}, 3: {1},
    4: {3, 5}, 5: {0, 1}, 6: {0, 1, 2},
}

# Standard published point scale for Graha Maitri:
#   same lord        5
#   mutual friends   4
#   friend+neutral   3
#   both neutral     2.5
#   enemy+neutral    1
#   mutual enemies   0
#
# Deviations from PyJHora's raasi_adhipathi_array (which is inconsistent with
# the published scale in a few cells): e.g. Sun-Mercury scores 3 here
# (friend+neutral) vs 4.0 in PyJHora; Mars-Venus scores 2.5 here
# (both neutral) vs 3.0 in PyJHora.


def _relationship(lord_a: int, lord_b: int) -> str:
    if lord_a == lord_b:
        return "same"
    a_to_b = "F" if lord_b in _FRIENDS[lord_a] else ("E" if lord_b in _ENEMIES[lord_a] else "N")
    b_to_a = "F" if lord_a in _FRIENDS[lord_b] else ("E" if lord_a in _ENEMIES[lord_b] else "N")
    if a_to_b == "F" and b_to_a == "F":
        return "friends"
    if {a_to_b, b_to_a} == {"F", "N"}:
        return "friend_neutral"
    if a_to_b == "N" and b_to_a == "N":
        return "neutral"
    if {a_to_b, b_to_a} == {"E", "N"}:
        return "enemy_neutral"
    return "enemies"


_GRAHA_MAITRI_POINTS = {
    "same": 5.0, "friends": 4.0, "friend_neutral": 3.0,
    "neutral": 2.5, "enemy_neutral": 1.0, "enemies": 0.0,
}


def _graha_maitri(sign_index_a: int, sign_index_b: int) -> float:
    rel = _relationship(_LORD_BY_SIGN[sign_index_a], _LORD_BY_SIGN[sign_index_b])
    return _GRAHA_MAITRI_POINTS[rel]


# ---------------------------------------------------------------------------
# Gana (6 pts)
# ---------------------------------------------------------------------------
#
# Gana of each nakshatra (0-indexed):
#   Deva:     Ashwini, Mrigashira, Punarvasu, Pushya, Hasta, Swati, Anuradha,
#             Shravana, Revati
#   Manushya: Bharani, Rohini, Ardra, P.Phalguni, U.Phalguni, P.Ashadha,
#             U.Ashadha, P.Bhadrapada, U.Bhadrapada
#   Rakshasa: Krittika, Ashlesha, Magha, Chitra, Vishakha, Jyeshtha, Moola,
#             Dhanishta, Shatabhisha

_GANA_BY_NAKSHATRA = [
    "Deva", "Manushya", "Rakshasa", "Manushya", "Deva", "Rakshasa",
    "Deva", "Deva", "Rakshasa", "Rakshasa", "Manushya", "Manushya",
    "Deva", "Rakshasa", "Deva", "Rakshasa", "Deva", "Rakshasa",
    "Rakshasa", "Manushya", "Manushya", "Deva", "Rakshasa", "Rakshasa",
    "Manushya", "Manushya", "Deva",
]

_GANA_ORDER = ["Deva", "Manushya", "Rakshasa"]

# Saravali gana score matrix (via PyJHora), indexed [girl][boy]:
#   Deva-Deva 6, Deva(g)-Manushya(b) 6, Manushya(g)-Deva(b) 5,
#   Manushya-Manushya 6, Manushya-Rakshasa 0, Deva-Rakshasa 0/1, same 6.
_GANA_MATRIX = [
    [6, 6, 0],
    [5, 6, 0],
    [1, 0, 6],
]


def _gana(nak_a: int, nak_b: int) -> float:
    return float(_GANA_MATRIX[_GANA_ORDER.index(_GANA_BY_NAKSHATRA[nak_b])][
        _GANA_ORDER.index(_GANA_BY_NAKSHATRA[nak_a])])


# ---------------------------------------------------------------------------
# Bhakoot (7 pts)
# ---------------------------------------------------------------------------
#
# Standard 0/7 rule: the 6/8, 5/9 and 2/12 relative sign positions (counted
# in both directions) score 0; all other positions (including same sign 1/1
# and 7/7) score 7. Classical dosha-parihara (cancellation) exceptions are
# deliberately not applied (see module docstring).


def _bhakoot(sign_index_a: int, sign_index_b: int) -> float:
    distance = (sign_index_b - sign_index_a) % 12
    if distance in (1, 4, 5, 7, 8, 11):  # 2/12, 5/9, 6/8 both directions
        return 0.0
    return 7.0


# ---------------------------------------------------------------------------
# Nadi (8 pts)
# ---------------------------------------------------------------------------
#
# Nadi of each nakshatra (0-indexed):
#   Adi:    Ashwini, Ardra, Punarvasu, U.Phalguni, Hasta, Jyeshtha, Moola,
#           Shatabhisha, P.Bhadrapada
#   Madhya: Bharani, Mrigashira, Pushya, P.Phalguni, Chitra, Anuradha,
#           P.Ashadha, Dhanishta, U.Bhadrapada
#   Antya:  Krittika, Rohini, Ashlesha, Magha, Swati, Vishakha, U.Ashadha,
#           Shravana, Revati

_NADI_BY_NAKSHATRA = [
    "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi",
    "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi",
    "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi",
    "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi",
    "Adi", "Madhya", "Antya",
]

_NADI_NAMES = ["Adi", "Madhya", "Antya"]


def _nadi(nak_a: int, nak_b: int) -> float:
    return 0.0 if _NADI_BY_NAKSHATRA[nak_a] == _NADI_BY_NAKSHATRA[nak_b] else 8.0


# ---------------------------------------------------------------------------
# Result structures
# ---------------------------------------------------------------------------

@dataclass
class FactorScore:
    """One of the 8 Ashta Koota factors."""
    name: str
    score: float
    max_score: float
    insight: str


@dataclass
class SynastryResult:
    """Full Ashta Koota synastry result for a pair of Moon positions."""
    factors: List[FactorScore] = field(default_factory=list)
    total_score: float = 0.0
    max_score: float = MAX_SCORE
    percentage: float = 0.0

    @property
    def breakdown(self) -> Dict[str, Dict[str, Any]]:
        """Factor name -> {score, max_score, insight} for easy serialisation."""
        return {
            f.name: {"score": f.score, "max_score": f.max_score, "insight": f.insight}
            for f in self.factors
        }


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def compute_ashta_koota(moon_a: Mapping[str, Any], moon_b: Mapping[str, Any]) -> SynastryResult:
    """
    Compute the 8-factor Ashta Koota (Guna Milan) score for a pair of Moons.

    Args:
        moon_a: boy/first partner's Moon position dict with keys
            ``nakshatra_index`` (0-26), ``sign_index`` (0-11) and ``pada`` (1-4)
            — the shape produced by chart_service's planet serialisation.
        moon_b: girl/second partner's Moon position dict, same shape.

    Convention: A is the boy / first partner, B is the girl / second partner.
    Returns a SynastryResult with all 8 factor scores, per-factor insights,
    and total/max (36) plus percentage.
    """
    nak_a = int(moon_a["nakshatra_index"])
    sign_a = int(moon_a["sign_index"])
    pada_a = int(moon_a.get("pada", 1) or 1)
    nak_b = int(moon_b["nakshatra_index"])
    sign_b = int(moon_b["sign_index"])
    pada_b = int(moon_b.get("pada", 1) or 1)

    factors: List[FactorScore] = []

    v = _varna(sign_a, sign_b)
    factors.append(FactorScore(
        "Varna", v, 1.0,
        f"Boy's Moon sign ({SIGN_NAMES[sign_a]}, {VARNA_NAMES[_VARNA_RANK_BY_SIGN[sign_a] - 1]}) "
        f"vs girl's ({SIGN_NAMES[sign_b]}, {VARNA_NAMES[_VARNA_RANK_BY_SIGN[sign_b] - 1]}): "
        + ("work/temperament hierarchy is compatible." if v else "girl's varna outranks the boy's.")))

    vs = _vashya(sign_a, pada_a, sign_b, pada_b, nak_a, nak_b)
    group_a = _vashya_group(sign_a, pada_a, nak_a)
    group_b = _vashya_group(sign_b, pada_b, nak_b)
    factors.append(FactorScore(
        "Vashya", vs, 2.0,
        f"Moon signs {SIGN_NAMES[sign_a]} ({group_a}) and {SIGN_NAMES[sign_b]} ({group_b}): "
        + ("mutually influential." if vs >= 2 else "partial influence." if vs > 0 else "mutually resistant.")))

    t = _tara(nak_a, nak_b)
    factors.append(FactorScore(
        "Tara", t, 3.0,
        f"Nakshatras {NAKSHATRA_NAMES[nak_a]} and {NAKSHATRA_NAMES[nak_b]}: "
        + ("both directional counts fall on auspicious taras." if t >= 3
           else "one directional count falls on an inauspicious tara." if t > 0
           else "both directional counts are inauspicious taras.")))

    y = _yoni(nak_a, nak_b)
    yoni_a = _YONI_BY_NAKSHATRA[nak_a]
    yoni_b = _YONI_BY_NAKSHATRA[nak_b]
    factors.append(FactorScore(
        "Yoni", y, 4.0,
        f"Yonis {_YONI_NAMES[yoni_a]} ({NAKSHATRA_NAMES[nak_a]}) and "
        f"{_YONI_NAMES[yoni_b]} ({NAKSHATRA_NAMES[nak_b]}): "
        + ("highly compatible." if y >= 3 else "neutral." if y == 2 else "strained.")))

    gm = _graha_maitri(sign_a, sign_b)
    rel = _relationship(_LORD_BY_SIGN[sign_a], _LORD_BY_SIGN[sign_b])
    factors.append(FactorScore(
        "Graha Maitri", gm, 5.0,
        f"Moon sign lords {SIGN_NAMES[sign_a]} and {SIGN_NAMES[sign_b]}: "
        + ("natural friendship." if rel in ("same", "friends")
           else "neutral." if rel == "neutral"
           else "tension between sign lords.")))

    g = _gana(nak_a, nak_b)
    factors.append(FactorScore(
        "Gana", g, 6.0,
        f"Temperaments {_GANA_BY_NAKSHATRA[nak_a]} ({NAKSHATRA_NAMES[nak_a]}) and "
        f"{_GANA_BY_NAKSHATRA[nak_b]} ({NAKSHATRA_NAMES[nak_b]}): "
        + ("harmonious." if g >= 5 else "some friction." if g > 0 else "clashing temperaments.")))

    b = _bhakoot(sign_a, sign_b)
    factors.append(FactorScore(
        "Bhakoot", b, 7.0,
        f"Moon signs {SIGN_NAMES[sign_a]} and {SIGN_NAMES[sign_b]} relative position: "
        + ("auspicious." if b > 0 else "inauspicious (2/12, 5/9 or 6/8 position).")))

    n = _nadi(nak_a, nak_b)
    factors.append(FactorScore(
        "Nadi", n, 8.0,
        f" Nadis {_NADI_BY_NAKSHATRA[nak_a]} ({NAKSHATRA_NAMES[nak_a]}) and "
        f"{_NADI_BY_NAKSHATRA[nak_b]} ({NAKSHATRA_NAMES[nak_b]}): "
        + ("complementary." if n > 0 else "same nadi (Nadi dosha).")))

    total = sum(f.score for f in factors)
    return SynastryResult(
        factors=factors,
        total_score=total,
        max_score=MAX_SCORE,
        percentage=round(total / MAX_SCORE * 100.0, 2),
    )
