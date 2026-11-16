"""Business logic for the admin-configurable consultation packages."""
from __future__ import annotations

import uuid
from typing import List, Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.consultation_package import ConsultationPackage
from app.schemas.consultation_package import (
    ConsultationPackageCreate,
    ConsultationPackageUpdate,
)


async def list_packages(db: AsyncSession) -> List[ConsultationPackage]:
    result = await db.execute(
        select(ConsultationPackage).order_by(ConsultationPackage.sort_order.asc())
    )
    return list(result.scalars().all())


async def get_package(
    db: AsyncSession, package_id: str
) -> Optional[ConsultationPackage]:
    result = await db.execute(
        select(ConsultationPackage).where(ConsultationPackage.id == package_id)
    )
    return result.scalar_one_or_none()


async def create_package(
    db: AsyncSession, data: ConsultationPackageCreate
) -> ConsultationPackage:
    result = await db.execute(select(func.max(ConsultationPackage.sort_order)))
    current_max = result.scalar_one_or_none()
    package = ConsultationPackage(
        id=f"pkg-{uuid.uuid4().hex[:8]}",
        title=data.title,
        price_inr=data.price_inr,
        sort_order=0 if current_max is None else current_max + 1,
        duration=data.duration,
        scope=data.scope,
        summary=data.summary,
        includes=data.includes,
    )
    db.add(package)
    await db.commit()
    await db.refresh(package)
    return package


async def update_package(
    db: AsyncSession, package: ConsultationPackage, data: ConsultationPackageUpdate
) -> ConsultationPackage:
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(package, field, value)
    await db.commit()
    await db.refresh(package)
    return package


async def delete_package(db: AsyncSession, package: ConsultationPackage) -> None:
    await db.delete(package)
    await db.commit()


async def reorder_packages(
    db: AsyncSession, ids: List[str]
) -> Optional[List[ConsultationPackage]]:
    """Reassign sort_order to match `ids`. None (and no write) unless `ids`
    is exactly the set of existing ids, each once."""
    packages = await list_packages(db)
    by_id = {package.id: package for package in packages}
    if len(ids) != len(packages) or set(ids) != set(by_id):
        return None
    for position, package_id in enumerate(ids):
        by_id[package_id].sort_order = position
    await db.commit()
    # updated_at has a SQL-side onupdate, so commit leaves it expired; load it
    # now rather than lazily during response serialization (MissingGreenlet).
    for package in packages:
        await db.refresh(package)
    return [by_id[package_id] for package_id in ids]
