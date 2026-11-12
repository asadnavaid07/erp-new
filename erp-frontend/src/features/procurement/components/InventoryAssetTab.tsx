import React, { useState, useEffect } from 'react';
import {
  Boxes,
  Layers,
  Wrench,
  Building2,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  Package,
  TrendingUp,
  Tag,
  ShieldCheck,
  Truck,
  HardDrive
} from 'lucide-react';
import {
  StockLedgerEntry,
  ProcurementAsset,
  AssetRegistrationPayload,
  StockPostingPayload,
  PurchaseOrder,
  GoodsReceipt,
  fetchStockLedgerEntries,
  postStockLedgerEntry,
  fetchProcurementAssets,
  registerProcurementAsset,
  fetchPurchaseOrders,
  fetchGoodsReceipts
} from '../procurementService';
import { ProcurementStatusBadge } from './ProcurementStatusBadge';

interface Props {
  company: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
}

export const InventoryAssetTab: React.FC<Props> = ({ company, onRefresh, notify }) => {
  const [subTab, setSubTab] = useState<'stock' | 'assets'>('stock');
  const [stockEntries, setStockEntries] = useState<StockLedgerEntry[]>([]);
  const [assets, setAssets] = useState<ProcurementAsset[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [grns, setGrns] = useState<GoodsReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Stock Posting Modal State
  const [showStockModal, setShowStockModal] = useState(false);
  const [selectedGrnNo, setSelectedGrnNo] = useState('');
  const [stockItemCode, setStockItemCode] = useState('RAW-COTTON-001');
  const [stockItemName, setStockItemName] = useState('Combed Cotton 30s');
  const [stockWarehouseId, setStockWarehouseId] = useState(1);
  const [stockWarehouseName, setStockWarehouseName] = useState('Stores - ARG-LHR');
  const [stockQty, setStockQty] = useState<number>(100);
  const [stockRate, setStockRate] = useState<number>(850);
  const [submittingStock, setSubmittingStock] = useState(false);

  // Asset Registration Modal State
  const [showAssetModal, setShowAssetModal] = useState(false);
  const [assetPoRef, setAssetPoRef] = useState('');
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState('Plant & Heavy Machinery');
  const [assetLocation, setAssetLocation] = useState('Lahore Mill - Loom Unit 1');
  const [assetCost, setAssetCost] = useState<number>(18500000);
  const [assetCustodian, setAssetCustodian] = useState('Tariq Mahmood (Plant Manager)');
  const [depreciationMethod, setDepreciationMethod] = useState('Straight Line');
  const [totalDepreciations, setTotalDepreciations] = useState(5);
  const [submittingAsset, setSubmittingAsset] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sData, aData, pData, gData] = await Promise.all([
        fetchStockLedgerEntries(),
        fetchProcurementAssets(),
        fetchPurchaseOrders(),
        fetchGoodsReceipts()
      ]);
      setStockEntries(sData);
      setAssets(aData);
      setPos(pData);
      setGrns(gData);
      if (gData.length > 0 && !selectedGrnNo) {
        if (gData && gData.length > 0 && gData[0]) setSelectedGrnNo(gData[0].grn_number);
      }
    } catch (err: any) {
      notify('Failed to load inventory/asset data: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateStockEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGrnNo.trim() || stockQty <= 0) {
      notify('Please provide a valid GRN voucher and quantity.');
      return;
    }

    setSubmittingStock(true);
    const payload: StockPostingPayload = {
      voucher_no: selectedGrnNo,
      voucher_type: 'Purchase Receipt',
      item_code: stockItemCode,
      item_name: stockItemName,
      warehouse_id: stockWarehouseId,
      warehouse_name: stockWarehouseName,
      qty: stockQty,
      rate: stockRate
    };

    const res = await postStockLedgerEntry(payload);
    setSubmittingStock(false);
    if (res.success && res.data) {
      notify(`Stock Ledger updated! ${res.data.actual_qty} units added to ${res.data.warehouse_name}.`);
      setShowStockModal(false);
      loadData();
      onRefresh();
    } else {
      notify('Stock Error: ' + (res.error || 'Failed to post stock ledger entry'));
    }
  };

  const handleRegisterAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetPoRef.trim() || !assetName.trim() || assetCost <= 0) {
      notify('Please fill all mandatory fields for Asset Registration.');
      return;
    }

    setSubmittingAsset(true);
    const payload: AssetRegistrationPayload = {
      po_reference: assetPoRef,
      asset_name: assetName,
      asset_category: assetCategory,
      location: assetLocation,
      gross_purchase_amount: assetCost,
      custodian: assetCustodian,
      depreciation_method: depreciationMethod,
      total_number_of_depreciations: totalDepreciations,
      status: 'Capitalized / In Use'
    };

    const res = await registerProcurementAsset(payload);
    setSubmittingAsset(false);
    if (res.success && res.data) {
      notify(`Asset ${res.data.asset_code} successfully registered in Fixed Assets Master!`);
      setShowAssetModal(false);
      loadData();
      onRefresh();
    } else {
      notify('Asset Error: ' + (res.error || 'Failed to register asset'));
    }
  };

  const filteredStock = stockEntries.filter(s =>
    (s?.voucher_no || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (s?.item_code || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (s?.warehouse_name || "").toLowerCase().includes((searchTerm || "").toLowerCase())
  );

  const filteredAssets = assets.filter(a =>
    (a?.asset_code || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (a?.asset_name || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (a?.asset_category || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
    (a?.location || "").toLowerCase().includes((searchTerm || "").toLowerCase())
  );

  const totalAssetValuation = assets.reduce((acc, a) => acc + (a.gross_purchase_amount || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Subtab Toggle & Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', gap: '8px', background: '#f1f5f9', padding: '4px', borderRadius: '8px' }}>
          <button
            type="button"
            onClick={() => setSubTab('stock')}
            style={{
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: subTab === 'stock' ? '#ffffff' : 'transparent',
              color: subTab === 'stock' ? '#123f91' : '#64748b',
              boxShadow: subTab === 'stock' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Boxes size={15} /> Warehouse Stock Ledger
          </button>
          <button
            type="button"
            onClick={() => setSubTab('assets')}
            style={{
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: subTab === 'assets' ? '#ffffff' : 'transparent',
              color: subTab === 'assets' ? '#123f91' : '#64748b',
              boxShadow: subTab === 'assets' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <HardDrive size={15} /> Fixed Assets Master Integration
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '10px', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search items, vouchers, assets..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              style={{
                padding: '8px 12px 8px 32px',
                fontSize: '13px',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                width: '240px'
              }}
            />
          </div>

          <button
            type="button"
            className="button secondary"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>

          {subTab === 'stock' ? (
            <button
              type="button"
              className="button primary"
              onClick={() => setShowStockModal(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={16} /> Post Stock Receipt
            </button>
          ) : (
            <button
              type="button"
              className="button primary"
              onClick={() => {
                if (pos.length > 0 && !assetPoRef) {
                  if (pos && pos.length > 0 && pos[0]) setAssetPoRef(pos[0].po_number);
                  setAssetName((pos[0].items && pos[0].items[0]?.description) || 'Capital Machinery');
                  setAssetCost(pos[0].grand_total || 500000);
                }
                setShowAssetModal(true);
              }}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={16} /> Register Capital Asset
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Stock Ledger Postings</span>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
            {stockEntries.length} Postings
          </div>
          <span style={{ fontSize: '12px', color: '#123f91', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Boxes size={14} /> Real-time warehouse updates
          </span>
        </div>

        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Capital Fixed Assets</span>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#059669', marginTop: '4px' }}>
            {assets.length} Assets
          </div>
          <span style={{ fontSize: '12px', color: '#059669', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <CheckCircle2 size={14} /> Registered in Asset Master
          </span>
        </div>

        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Asset Valuation</span>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#7c3aed', marginTop: '4px' }}>
            PKR {(totalAssetValuation / 1000000).toFixed(1)}M
          </div>
          <span style={{ fontSize: '12px', color: '#7c3aed', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <TrendingUp size={14} /> Capitalized book value
          </span>
        </div>

        <div style={{ background: '#ffffff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Central Warehouses</span>
          <div style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', marginTop: '6px' }}>
            3 Active Hubs
          </div>
          <span style={{ fontSize: '12px', color: '#64748b', marginTop: '4px', display: 'block' }}>
            Stores, WIP, Finished Goods
          </span>
        </div>
      </div>

      {/* Subtab 1: Stock Ledger Table */}
      {subTab === 'stock' && (
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#0f172a' }}>
                Stock Ledger Entries (Inventory Balance Updates)
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                Automated stock ledger postings linked to Goods Receipt Notes (GRN Form 8). Reuses standard public.stock_ledger_entries.
              </p>
            </div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#123f91', background: '#f0f9ff', padding: '4px 10px', borderRadius: '6px' }}>
              {filteredStock.length} Posting(s)
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '12px 16px' }}>Posting Date</th>
                  <th style={{ padding: '12px 16px' }}>Voucher #</th>
                  <th style={{ padding: '12px 16px' }}>Item Code & Name</th>
                  <th style={{ padding: '12px 16px' }}>Warehouse</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center' }}>Qty Added (+)</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center' }}>Rate (PKR)</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Stock Value Add</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center' }}>Balance After</th>
                </tr>
              </thead>
              <tbody>
                {filteredStock.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
                      <Boxes size={36} style={{ margin: '0 auto 10px auto', display: 'block', opacity: 0.5 }} />
                      No Stock Ledger entries posted yet. Click "Post Stock Receipt" to record received inventory.
                    </td>
                  </tr>
                ) : (
                  filteredStock.map(s => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 16px', color: '#64748b' }}>
                        {new Date(s.posting_date).toLocaleDateString()}
                      </td>
                      <td style={{ padding: '12px 16px', fontWeight: 700, color: '#123f91' }}>
                        {s.voucher_no}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{s.item_name}</div>
                        <small style={{ color: '#64748b' }}>{s.item_code}</small>
                      </td>
                      <td style={{ padding: '12px 16px', color: '#334155' }}>
                        {s.warehouse_name}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700, color: '#059669' }}>
                        +{s.actual_qty}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center', color: '#64748b' }}>
                        PKR {s.incoming_rate.toLocaleString()}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                        PKR {s.stock_value_difference.toLocaleString()}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700, color: '#123f91' }}>
                        {s.qty_after_transaction} units
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Subtab 2: Fixed Assets Master Table */}
      {subTab === 'assets' && (
        <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#0f172a' }}>
                Fixed Assets Master (Capital Expenditure)
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                Capital equipment and fixed assets registered from procurement purchase orders. Reuses standard public.assets table.
              </p>
            </div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#059669', background: '#f0fdf4', padding: '4px 10px', borderRadius: '6px' }}>
              {filteredAssets.length} Assets
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '12px 16px' }}>Asset Code</th>
                  <th style={{ padding: '12px 16px' }}>Asset Name</th>
                  <th style={{ padding: '12px 16px' }}>Category</th>
                  <th style={{ padding: '12px 16px' }}>Location</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Purchase Cost (PKR)</th>
                  <th style={{ padding: '12px 16px' }}>Custodian</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredAssets.map(a => (
                  <tr key={a.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#123f91' }}>
                      {a.asset_code}
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#0f172a' }}>
                      {a.asset_name}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#64748b' }}>
                      {a.asset_category}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#334155' }}>
                      {a.location}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                      PKR {a.gross_purchase_amount.toLocaleString()}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#64748b', fontSize: '12px' }}>
                      {a.custodian || 'Tariq Mahmood'}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <ProcurementStatusBadge status={a.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: Post Stock Receipt */}
      {showStockModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Boxes size={18} color="#123f91" /> Post Stock Ledger Entry
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                  Record inventory increase in warehouse on accepted Goods Receipt Note.
                </p>
              </div>
              <button type="button" onClick={() => setShowStockModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#94a3b8' }}>
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateStockEntry} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Select Goods Receipt Note (GRN) *
                </label>
                <select
                  value={selectedGrnNo}
                  onChange={e => setSelectedGrnNo(e.target.value)}
                  required
                  style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                >
                  <option value="">-- Select GRN --</option>
                  {grns.map(g => (
                    <option key={g.id} value={g.grn_number}>
                      {g.grn_number} | PO: {g.po_number} | {g.supplier_name}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Stock Item Code *
                  </label>
                  <select
                    value={stockItemCode}
                    onChange={e => {
                      setStockItemCode(e.target.value);
                      if (e.target.value === 'RAW-COTTON-001') setStockItemName('Combed Cotton 30s');
                      else if (e.target.value === 'FAB-POPLIN-001') setStockItemName('Dyed Poplin Fabric');
                      else setStockItemName('Cardboard Packaging Box');
                    }}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  >
                    <option value="RAW-COTTON-001">RAW-COTTON-001 (Combed Cotton)</option>
                    <option value="FAB-POPLIN-001">FAB-POPLIN-001 (Dyed Poplin Fabric)</option>
                    <option value="PKG-BOX-001">PKG-BOX-001 (Cardboard Packaging)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Destination Warehouse *
                  </label>
                  <select
                    value={stockWarehouseId}
                    onChange={e => {
                      const id = Number(e.target.value);
                      setStockWarehouseId(id);
                      if (id === 1) setStockWarehouseName('Stores - ARG-LHR');
                      else if (id === 2) setStockWarehouseName('Work In Progress - ARG-LHR');
                      else setStockWarehouseName('Finished Goods - ARG-LHR');
                    }}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  >
                    <option value={1}>Stores - ARG-LHR</option>
                    <option value={2}>Work In Progress - ARG-LHR</option>
                    <option value={3}>Finished Goods - ARG-LHR</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Received Quantity *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={stockQty}
                    onChange={e => setStockQty(parseFloat(e.target.value) || 0)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Unit Valuation Rate (PKR) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={stockRate}
                    onChange={e => setStockRate(parseFloat(e.target.value) || 0)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setShowStockModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={submittingStock}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Boxes size={16} />
                  {submittingStock ? 'Posting...' : 'Post to Stock Ledger'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Register Capital Asset */}
      {showAssetModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '650px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <HardDrive size={18} color="#059669" /> Register Capital Asset from Purchase Order
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                  Capitalize heavy machinery, power systems, or commercial vehicles in the Fixed Assets Master.
                </p>
              </div>
              <button type="button" onClick={() => setShowAssetModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#94a3b8' }}>
                ✕
              </button>
            </div>

            <form onSubmit={handleRegisterAsset} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Purchase Order Reference *
                  </label>
                  <input
                    type="text"
                    required
                    value={assetPoRef}
                    onChange={e => setAssetPoRef(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Asset Category *
                  </label>
                  <select
                    value={assetCategory}
                    onChange={e => setAssetCategory(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  >
                    <option value="Plant & Heavy Machinery">Plant & Heavy Machinery</option>
                    <option value="Utility & Power Systems">Utility & Power Systems</option>
                    <option value="Commercial Vehicles">Commercial Vehicles</option>
                    <option value="IT & Hardware Systems">IT & Hardware Systems</option>
                    <option value="Laboratory & QA Equipment">Laboratory & QA Equipment</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Asset Name & Model *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tsudakoma Air Jet Weaving Loom ZAX-9200"
                  value={assetName}
                  onChange={e => setAssetName(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Plant / Mill Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={assetLocation}
                    onChange={e => setAssetLocation(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Gross Purchase Amount (PKR) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={assetCost}
                    onChange={e => setAssetCost(parseFloat(e.target.value) || 0)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', fontWeight: 700, color: '#059669', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Custodian / Authorized Officer
                  </label>
                  <input
                    type="text"
                    value={assetCustodian}
                    onChange={e => setAssetCustodian(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Depreciation Useful Life (Years)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={totalDepreciations}
                    onChange={e => setTotalDepreciations(parseInt(e.target.value) || 5)}
                    style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setShowAssetModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={submittingAsset}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <HardDrive size={16} />
                  {submittingAsset ? 'Capitalizing...' : 'Capitalize & Register Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
