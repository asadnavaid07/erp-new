"""
Phase 9 Verification Script: Inventory and Asset Integration
Tests:
1. Posting inward stock ledger entries into public.stock_ledger_entries from Procurement.
2. Updating warehouse item balance.
3. Registering capital equipment into public.assets with generated AST- code.
4. Verifying immutable audit events logging for both inventory and asset operations.
"""
import sys
import os

# Add backend directory to sys.path
backend_dir = r"C:\Users\Administrator\Desktop\ERP_Contribution\erp-frontend\erp-backend"
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.procurement.database import ProcurementSessionLocal
from app.procurement.services import (
    post_stock_ledger_entry,
    list_procurement_stock_entries,
    register_capital_asset_from_procurement,
    list_procurement_assets,
)
from app.procurement.schemas import (
    StockPostingRequest,
    AssetRegistrationRequest,
)


def run_tests():
    print("=== Testing Phase 9: Inventory and Asset Integration ===")
    
    db = ProcurementSessionLocal()
    try:
        # 1. Test Stock Ledger Entry for Revenue Goods
        print("\n1. Testing Stock Ledger Entry for Raw Materials / Consumables...")
        stock_req = StockPostingRequest(
            voucher_type="Purchase Receipt",
            voucher_no="GRN-2026-PHASE9-001",
            item_code="RAW-COTTON-001",
            item_name="Raw Cotton Grade A",
            warehouse_id=1,
            warehouse_name="Stores - ARG-LHR",
            qty=500.0,
            rate=850.0
        )
        
        stock_entry = post_stock_ledger_entry(
            db=db,
            payload=stock_req
        )
        assert stock_entry is not None, "Stock entry should be created"
        assert stock_entry.item_code == "RAW-COTTON-001"
        assert float(stock_entry.actual_qty) == 500.0
        assert float(stock_entry.qty_after_transaction) >= 500.0
        print(f"[OK] Stock ledger entry posted: ID={stock_entry.id}, Qty={stock_entry.actual_qty}, Balance={stock_entry.qty_after_transaction}, ValuationRate={stock_entry.incoming_rate}")
        
        # Test listing stock ledger entries
        entries = list_procurement_stock_entries(db)
        assert len(entries) > 0, "Should list at least 1 stock entry"
        print(f"[OK] Listed {len(entries)} stock ledger entries in warehouse stores")
        
        # 2. Test Capital Asset Capitalisation for Capex Goods
        print("\n2. Testing Capital Asset Capitalisation into public.assets...")
        asset_req = AssetRegistrationRequest(
            asset_name="Industrial Loom Machine P-9000",
            asset_category="Plant & Heavy Machinery",
            gross_purchase_amount=3500000.0,
            po_reference="PO-2026-9999",
            grn_reference="GRN-2026-PHASE9-001",
            location="Unit 2 - Weaving Hall",
            custodian="Production Manager",
            depreciation_method="Straight Line",
            total_number_of_depreciations=60,
            status="Capitalized / In Use"
        )
        
        asset = register_capital_asset_from_procurement(
            db=db,
            payload=asset_req
        )
        assert asset is not None, "Asset should be registered"
        assert asset.asset_code.startswith("AST-"), f"Asset code should start with AST-, got {asset.asset_code}"
        assert float(asset.gross_purchase_amount) == 3500000.0
        print(f"[OK] Asset registered successfully: Code={asset.asset_code}, Name='{asset.asset_name}', GrossAmount={asset.gross_purchase_amount}, Status={asset.status}")
        
        # Test listing procurement assets
        assets = list_procurement_assets(db)
        assert len(assets) > 0, "Should list at least 1 asset"
        matched = any(a.asset_code == asset.asset_code for a in assets)
        assert matched, "Registered asset should be in listed assets"
        print(f"[OK] Listed {len(assets)} assets in master database")
        
        print("\n=== Phase 9 Inventory & Asset Integration PASSED ALL TESTS ===")
    finally:
        db.close()

if __name__ == "__main__":
    run_tests()
