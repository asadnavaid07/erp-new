from datetime import date
from decimal import Decimal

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
    accum = asset_data.accumulated_depreciation or Decimal("0.00")
    salvage = asset_data.salvage_value or Decimal("0.00")
    nbv = asset_data.net_book_value
    if nbv is None:
        nbv = max(Decimal("0.00"), asset_data.gross_purchase_amount - accum)

    asset = Asset(
        asset_code="PENDING",
        asset_name=asset_data.asset_name,
        asset_category=asset_data.asset_category,
        location=asset_data.location,
        available_for_use_date=asset_data.available_for_use_date,
        gross_purchase_amount=asset_data.gross_purchase_amount,
        salvage_value=salvage,
        depreciation_method=asset_data.depreciation_method or "Straight Line",
        total_number_of_depreciations=asset_data.total_number_of_depreciations or 5,
        accumulated_depreciation=accum,
        net_book_value=nbv,
        custodian=asset_data.custodian or "Tariq Mahmood",
        status=asset_data.status or "Draft"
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
                Asset.location.ilike(term),
                Asset.custodian.ilike(term)
            )
        )

    if asset_status and asset_status != "All statuses":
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
        if value is None and field not in ("available_for_use_date", "custodian", "net_book_value"):
            raise HTTPException(
                status_code=422,
                detail=f"{field} cannot be empty"
            )
        setattr(asset, field, value)

    # Recalculate Net Book Value if gross amount or depreciation changed
    if "gross_purchase_amount" in updates or "accumulated_depreciation" in updates:
        asset.net_book_value = max(Decimal("0.00"), asset.gross_purchase_amount - asset.accumulated_depreciation)

    db.commit()
    db.refresh(asset)

    return asset


@router.post("/{asset_id}/capitalize", response_model=AssetResponse)
def capitalize_asset(asset_id: int, db: Session = Depends(get_db)):
    """Standard ERP Rule: Capitalize an asset from Draft into active service."""
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    asset.status = "Capitalized / In Use"
    if not asset.available_for_use_date:
        asset.available_for_use_date = date.today()
    if asset.net_book_value == Decimal("0.00") and asset.gross_purchase_amount > Decimal("0.00"):
        asset.net_book_value = asset.gross_purchase_amount - asset.accumulated_depreciation

    db.commit()
    db.refresh(asset)
    return asset


@router.post("/{asset_id}/depreciate", response_model=AssetResponse)
def run_asset_depreciation(asset_id: int, db: Session = Depends(get_db)):
    """Standard ERP Rule: Post period depreciation schedule entry and update NBV."""
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    if asset.status in ("Draft", "Disposed / Scrapped"):
        raise HTTPException(status_code=400, detail=f"Cannot post depreciation on asset in status '{asset.status}'")

    useful_life = max(1, asset.total_number_of_depreciations or 5)
    depreciable_base = max(Decimal("0.00"), asset.gross_purchase_amount - (asset.salvage_value or Decimal("0.00")))
    annual_dep = round(depreciable_base / useful_life, 2)

    new_accum = min(depreciable_base, asset.accumulated_depreciation + annual_dep)
    asset.accumulated_depreciation = new_accum
    asset.net_book_value = max(asset.salvage_value, asset.gross_purchase_amount - new_accum)

    if asset.net_book_value <= asset.salvage_value:
        asset.status = "Fully Depreciated"

    db.commit()
    db.refresh(asset)
    return asset


@router.post("/{asset_id}/scrap", response_model=AssetResponse)
def scrap_asset(asset_id: int, db: Session = Depends(get_db)):
    """Standard ERP Rule: Scrap or write-off an asset."""
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    asset.status = "Disposed / Scrapped"
    asset.accumulated_depreciation = asset.gross_purchase_amount
    asset.net_book_value = Decimal("0.00")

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
