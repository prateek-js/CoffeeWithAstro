"""
SQLAlchemy ORM models mirroring the Prisma schema.

Import all models here so that `Base.metadata` has them registered when
creating tables or running Alembic migrations.
"""

from app.models.agent_daily_usage import AgentDailyUsage  # noqa: F401
from app.models.agent_grant import AgentGrant  # noqa: F401
from app.models.ai_precomputed_result import AiPrecomputedResult  # noqa: F401
from app.models.ai_response_cache import AiResponseCache  # noqa: F401
from app.models.category import Category  # noqa: F401
from app.models.chart_cache import ChartCache  # noqa: F401
from app.models.condition_type import ConditionType  # noqa: F401
from app.models.consultation_package import ConsultationPackage  # noqa: F401
from app.models.credit_pack import CreditPack  # noqa: F401
from app.models.discount_code import DiscountCode  # noqa: F401
from app.models.kundli import Kundli  # noqa: F401
from app.models.operator_audit import OperatorAuditEvent  # noqa: F401
from app.models.payment import Payment  # noqa: F401
from app.models.partner import (  # noqa: F401
    PartnerChart,
    PartnerQuestion,
    PartnerSubmission,
    PartnerUsage,
)
from app.models.rule import Rule  # noqa: F401
from app.models.sky_public import (  # noqa: F401
    SkyPlaceCache,
    SkyPlaceProviderState,
    SkyPublicUsage,
)
from app.models.subscription import Subscription  # noqa: F401
from app.models.subscription_plan import SubscriptionPlan  # noqa: F401
from app.models.three_d_chart_access import ThreeDChartAccess  # noqa: F401
from app.models.three_d_chart_config import ThreeDChartConfig  # noqa: F401
from app.models.transit_timeline_access import TransitTimelineAccess  # noqa: F401
from app.models.transit_timeline_config import TransitTimelineConfig  # noqa: F401

__all__ = [
    "AgentDailyUsage",
    "AgentGrant",
    "AiPrecomputedResult",
    "AiResponseCache",
    "Category",
    "ChartCache",
    "ConditionType",
    "CreditPack",
    "DiscountCode",
    "Kundli",
    "OperatorAuditEvent",
    "PartnerChart",
    "PartnerQuestion",
    "PartnerSubmission",
    "PartnerUsage",
    "Payment",
    "Rule",
    "SkyPlaceCache",
    "SkyPlaceProviderState",
    "SkyPublicUsage",
    "Subscription",
    "SubscriptionPlan",
    "ThreeDChartAccess",
    "ThreeDChartConfig",
    "TransitTimelineAccess",
    "TransitTimelineConfig",
]
