"""
FastAPI route handlers for the admin-configurable consultation packages.

All routes are ADMIN only. Public pages read the table via Prisma in the
Next.js server components, so there is no public endpoint here.

  GET    /admin/consultation-packages
  POST   /admin/consultation-packages
  PUT    /admin/consultation-packages/order   (declared before /{id})
  PATCH  /admin/consultation-packages/{package_id}
  DELETE /admin/consultation-packages/{package_id}
"""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext
from app.database import get_db
from app.routers.credit_packs import require_admin
from app.schemas.consultation_package import (
    ConsultationPackageCreate,
    ConsultationPackageOrder,
    ConsultationPackageResponse,
    ConsultationPackageUpdate,
)
from app.services import consultation_package_service as service

router = APIRouter(
    prefix="/admin/consultation-packages", tags=["consultation-packages"]
)


def _not_found() -> HTTPException:
    return HTTPException(status_code=404, detail={"error": "package_not_found"})


@router.get("", response_model=List[ConsultationPackageResponse])
async def list_packages(
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    return await service.list_packages(db)


@router.post(
    "",
    response_model=ConsultationPackageResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_package(
    data: ConsultationPackageCreate,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    return await service.create_package(db, data)


@router.put("/order", response_model=List[ConsultationPackageResponse])
async def reorder_packages(
    data: ConsultationPackageOrder,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    ordered = await service.reorder_packages(db, data.ids)
    if ordered is None:
        raise HTTPException(status_code=400, detail={"error": "invalid_order"})
    return ordered


@router.patch("/{package_id}", response_model=ConsultationPackageResponse)
async def update_package(
    package_id: str,
    data: ConsultationPackageUpdate,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    package = await service.get_package(db, package_id)
    if package is None:
        raise _not_found()
    return await service.update_package(db, package, data)


@router.delete("/{package_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_package(
    package_id: str,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    package = await service.get_package(db, package_id)
    if package is None:
        raise _not_found()
    await service.delete_package(db, package)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
