
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.asset import Asset
from app.schemas.asset import AssetCreate, AssetResponse, AssetUpdate

router = APIRouter(
    prefix="/api/assets",
    tags=["Assets"]
)


@router.post(
    "/",
    response_model=AssetResponse,
    status_code=status.HTTP_201_CREATED
)
def create_asset(
    asset_data: AssetCreate,
    db: Session = Depends(get_db)
):
    asset = Asset(
        asset_code="PENDING",
        asset_name=asset_data.asset_name,
        asset_category=asset_data.asset_category,
        location=asset_data.location,
        available_for_use_date=asset_data.available_for_use_date,
        gross_purchase_amount=asset_data.gross_purchase_amount,
        status=asset_data.status
    )

    db.add(asset)
    db.flush()

    asset.asset_code = f"AST-{date.today().year}-{asset.id:04d}"

    db.commit()
    db.refresh(asset)

    return asset


@router.get("/", response_model=list[AssetResponse])
def get_assets(
    search: str | None = Query(default=None),
    asset_status: str | None = Query(default=None, alias="status"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db)
):
    query = db.query(Asset)

    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Asset.asset_code.ilike(term),
                Asset.asset_name.ilike(term),
                Asset.asset_category.ilike(term),
                Asset.location.ilike(term)
            )
        )

    if asset_status:
        query = query.filter(Asset.status == asset_status)

    return (
        query.order_by(Asset.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.get("/{asset_id}", response_model=AssetResponse)
def get_asset(
    asset_id: int,
    db: Session = Depends(get_db)
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()

    if not asset:
        raise HTTPException(
            status_code=404,
            detail="Asset not found"
        )

    return asset


@router.put("/{asset_id}", response_model=AssetResponse)
def update_asset(
    asset_id: int,
    asset_data: AssetUpdate,
    db: Session = Depends(get_db)
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()

    if not asset:
        raise HTTPException(
            status_code=404,
            detail="Asset not found"
        )

    updates = asset_data.model_dump(exclude_unset=True)

    for field, value in updates.items():
        if value is None and field != "available_for_use_date":
            raise HTTPException(
                status_code=422,
                detail=f"{field} cannot be empty"
            )

        setattr(asset, field, value)

    db.commit()
    db.refresh(asset)

    return asset


@router.delete("/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_asset(
    asset_id: int,
    db: Session = Depends(get_db)
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()

    if not asset:
        raise HTTPException(
            status_code=404,
            detail="Asset not found"
        )

    db.delete(asset)
    db.commit()

    return Response(status_code=status.HTTP_204_NO_CONTENT)
