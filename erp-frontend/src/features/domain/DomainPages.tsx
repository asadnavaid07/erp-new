import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../services/AuthContext';
import { API_BASE } from '../../services/api';
import { canPerformAction } from '../../services/rbac';
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Mic, Check, ChevronDown, ClipboardCheck, Clock3, Download, Factory, FilePlus2, Filter, MoreHorizontal, Package, Plus, Search, SlidersHorizontal, Target, Trash2, TrendingUp, Truck, Users, Wallet, X } from 'lucide-react';
import argMark from '../../assets/arg-mark-light.png';

const ASSETS_API = `${API_BASE}/api/assets`;
const INVOICES_API = `${API_BASE}/api/invoices`;

type ApiInvoice = {
  id: number;
  invoice_number: string;
  invoice_type: string;
  party_name: string;
  party_type: string;
  posting_date: string;
  due_date: string | null;
  company: string;
  currency: string;
  net_total: string | number;
  tax_rate: string | number;
  tax_amount: string | number;
  grand_total: string | number;
  paid_amount: string | number;
  outstanding_amount: string | number;
  status: string;
  payment_terms: string;
  remarks: string | null;
  created_at: string;
  updated_at: string;
};

function mapApiInvoice(inv: ApiInvoice): Record<string, unknown> {
  const grand = Number(inv.grand_total || 0);
  const out = Number(inv.outstanding_amount || 0);
  const paid = Number(inv.paid_amount || 0);
  return {
    ...inv,
    id: String(inv.id),
    name: inv.invoice_number,
    party_name: inv.party_name,
    customer: inv.party_name,
    supplier: inv.party_name,
    party: inv.party_name,
    grand_total: grand,
    outstanding_amount: out,
    paid_amount: paid,
    amount: grand,
    posting_date: inv.posting_date,
    due_date: inv.due_date || '—',
    type: inv.invoice_type,
  };
}

type ApiAsset = {
  id: number;
  asset_code: string;
  asset_name: string;
  asset_category: string;
  location: string;
  available_for_use_date: string | null;
  gross_purchase_amount: string | number;
  salvage_value?: string | number;
  depreciation_method?: string;
  total_number_of_depreciations?: number;
  accumulated_depreciation?: string | number;
  net_book_value?: string | number;
  custodian?: string | null;
  status: string;
  created_at: string;
  updated_at: string;
};

function mapApiAsset(asset: ApiAsset): Record<string, unknown> {
  const gross = Number(asset.gross_purchase_amount || 0);
  const accum = Number(asset.accumulated_depreciation || 0);
  const nbv = asset.net_book_value !== undefined ? Number(asset.net_book_value) : Math.max(0, gross - accum);
  return {
    ...asset,
    id: String(asset.id),
    name: asset.asset_code,
    gross_purchase_amount: gross,
    salvage_value: Number(asset.salvage_value || 0),
    accumulated_depreciation: accum,
    net_book_value: nbv,
    amount: nbv || gross,
    party: asset.location || 'Al-Rahim Group of Companies',
    posting_date: asset.available_for_use_date || (asset.created_at ? asset.created_at.slice(0, 10) : ''),
  };
}

const ASSET_CATEGORIES_DATA = [
  { name: 'CAT-01', category_name: 'Plant & Heavy Machinery', depreciation_method: 'Straight Line', total_number_of_depreciations: 10, depreciation_rate: '10.0%', fixed_asset_account: '1200 - Plant & Machinery', status: 'Active' },
  { name: 'CAT-02', category_name: 'Commercial Vehicles', depreciation_method: 'Straight Line', total_number_of_depreciations: 5, depreciation_rate: '20.0%', fixed_asset_account: '1210 - Commercial Vehicles', status: 'Active' },
  { name: 'CAT-03', category_name: 'IT & Data Infrastructure', depreciation_method: 'Straight Line', total_number_of_depreciations: 3, depreciation_rate: '33.3%', fixed_asset_account: '1220 - IT Infrastructure', status: 'Active' },
  { name: 'CAT-04', category_name: 'Utility & Power Systems', depreciation_method: 'Straight Line', total_number_of_depreciations: 10, depreciation_rate: '10.0%', fixed_asset_account: '1240 - Power Equipment', status: 'Active' },
  { name: 'CAT-05', category_name: 'Office Furniture & Fixtures', depreciation_method: 'Straight Line', total_number_of_depreciations: 10, depreciation_rate: '10.0%', fixed_asset_account: '1230 - Furniture & Fixtures', status: 'Active' },
  { name: 'CAT-06', category_name: 'Material Handling Equipment', depreciation_method: 'Straight Line', total_number_of_depreciations: 8, depreciation_rate: '12.5%', fixed_asset_account: '1250 - Material Handling', status: 'Active' },
];

const ASSET_LOCATIONS_DATA = [
  { name: 'LOC-01', location_name: 'Lahore Mill - Loom Unit 1', parent_location: 'Al-Rahim Group of Companies', city: 'Lahore', address: 'Plot 42, Weaving Sector, Manga Mandi', custodian: 'Tariq Mahmood', status: 'Active' },
  { name: 'LOC-02', location_name: 'Lahore Mill - Finishing Section', parent_location: 'Al-Rahim Group of Companies', city: 'Lahore', address: 'Dyeing & Bleaching Wing', custodian: 'Farhan Saeed', status: 'Active' },
  { name: 'LOC-03', location_name: 'Lahore Mill - Power House', parent_location: 'Al-Rahim Group of Companies', city: 'Lahore', address: 'Generator Complex Bay 2', custodian: 'Zubair Ahmed', status: 'Active' },
  { name: 'LOC-04', location_name: 'Karachi Regional Depot', parent_location: 'Al-Rahim Group of Companies', city: 'Karachi', address: 'Port Qasim Logistics Park, Shed 4', custodian: 'Rashid Minhas', status: 'Active' },
  { name: 'LOC-05', location_name: 'Head Office - Tech Wing', parent_location: 'Al-Rahim Group of Companies', city: 'Lahore', address: 'Gulberg III Main Boulevard', custodian: 'Kashif Ali', status: 'Active' },
  { name: 'LOC-06', location_name: 'Faisalabad Facility', parent_location: 'Al-Rahim Group of Companies', city: 'Faisalabad', address: 'Small Industrial Estate Unit 2', custodian: 'Irfan Ullah', status: 'Active' },
];

const ASSET_DEPRECIATIONS_DATA = [
  { name: 'DEP-2026-001', asset: 'AST-2026-0001 · Toyota Air Jet Loom JAT-910', schedule_date: '2026-06-30', fiscal_year: 'FY 2026-27', depreciation_amount: 1850000, accumulated_depreciation: 3700000, net_book_value: 14800000, status: 'Scheduled' },
  { name: 'DEP-2026-002', asset: 'AST-2026-0002 · Thies Fabric Dyeing Machine', schedule_date: '2026-06-30', fiscal_year: 'FY 2026-27', depreciation_amount: 2400000, accumulated_depreciation: 4800000, net_book_value: 19200000, status: 'Scheduled' },
  { name: 'DEP-2026-003', asset: 'AST-2026-0003 · Caterpillar Industrial Generator', schedule_date: '2026-06-30', fiscal_year: 'FY 2026-27', depreciation_amount: 1280000, accumulated_depreciation: 2560000, net_book_value: 10240000, status: 'Scheduled' },
  { name: 'DEP-2026-004', asset: 'AST-2026-0004 · Isuzu 10-Ton Logistics Truck', schedule_date: '2026-06-30', fiscal_year: 'FY 2026-27', depreciation_amount: 1700000, accumulated_depreciation: 3400000, net_book_value: 5100000, status: 'Scheduled' },
  { name: 'DEP-2026-005', asset: 'AST-2026-0006 · Dell PowerEdge Enterprise Cluster', schedule_date: '2026-06-30', fiscal_year: 'FY 2026-27', depreciation_amount: 1583333, accumulated_depreciation: 1583333, net_book_value: 3166667, status: 'Booked' },
  { name: 'DEP-2026-006', asset: 'AST-2026-0008 · Rieter High-Speed Draw Frame', schedule_date: '2026-06-30', fiscal_year: 'FY 2026-27', depreciation_amount: 1530000, accumulated_depreciation: 3060000, net_book_value: 12240000, status: 'Scheduled' },
];

const ASSET_MAINTENANCE_DATA = [
  { name: 'MNT-2026-001', asset_name: 'AST-2026-0001 · Toyota Air Jet Loom JAT-910', maintenance_type: 'Preventive Service', periodicity: 'Monthly', start_date: '2026-10-01', next_due_date: '2026-11-15', assigned_technician: 'Toyota Textile Technicians', cost_estimate: 120000, status: 'Scheduled' },
  { name: 'MNT-2026-002', asset_name: 'AST-2026-0002 · Thies Fabric Dyeing Machine', maintenance_type: 'Calibration & Tuning', periodicity: 'Quarterly', start_date: '2026-09-10', next_due_date: '2026-12-10', assigned_technician: 'In-house Maintenance Team', cost_estimate: 85000, status: 'Scheduled' },
  { name: 'MNT-2026-003', asset_name: 'AST-2026-0003 · Caterpillar Generator', maintenance_type: 'Safety & Electrical Audit', periodicity: 'Bi-Annual', start_date: '2026-08-01', next_due_date: '2026-11-20', assigned_technician: 'Pak Heavy Electricals', cost_estimate: 150000, status: 'Scheduled' },
  { name: 'MNT-2026-004', asset_name: 'AST-2026-0005 · Toyota Hilux 4x4', maintenance_type: 'Breakdown Repair', periodicity: 'Monthly', start_date: '2026-10-25', next_due_date: '2026-11-08', assigned_technician: 'Toyota Indus Motors Authorized', cost_estimate: 95000, status: 'In Progress' },
  { name: 'MNT-2026-005', asset_name: 'AST-2026-0007 · Atlas Copco Rotary Compressor', maintenance_type: 'Preventive Service', periodicity: 'Annual', start_date: '2026-05-15', next_due_date: '2026-11-01', assigned_technician: 'Atlas Copco Certified Pakistan', cost_estimate: 220000, status: 'Overdue' },
];


export type FieldSchema = { fieldname:string; label?:string; fieldtype:string; options?:string|null; reqd?:number|null; read_only?:number|null; in_list_view?:number|null; in_standard_filter?:number|null; depends_on?:string|null; default?:string|null; description?:string|null; hidden?:number|null };
export type ScreenSchema = { kind:'DocType'|'Report'; name:string; module?:string; fields?:FieldSchema[]; tabs?:string[]; ref_doctype?:string; roles?:string[]; report_type?:string; filters?:unknown[]; columns?:unknown[]; source?:string };
type BoardRow={id:string;name:string;meta:string;status:string;value:string};
type BoardConfig={eyebrow:string;description:string;kpis:[string,string,string,string];values:[string,string,string,string];deltas:[string,string,string,string];chartTitle:string;chartSubtitle:string;chartData:number[];chartLabel:string;queueTitle:string;queue:BoardRow[];processTitle:string;process:[string,string][];color:string};

const PEOPLE=['Nexa Retail Group','Crescent Industries','Meridian Trading Co.','Atlas Wholesale','Orchid Textiles','Northstar Packaging','Bluewater Supply','Harbor Logistics','Summit Foods','Vertex Manufacturing'];
const AMOUNTS=[1284500,682300,945000,2175600,156700,792400,532000,384900,1180000,267500];
const STATES=['Unpaid','Overdue','Paid','Draft','Submitted','Paid','Unpaid','Submitted','Paid','Overdue'];
const ISO_DATES=['2026-10-28','2026-10-27','2026-10-26','2026-10-25','2026-10-24','2026-10-23','2026-10-22','2026-10-21','2026-10-20','2026-10-19'];
const formatAmount=(v:number)=>new Intl.NumberFormat('en-PK',{style:'currency',currency:'PKR',maximumFractionDigits:0}).format(v);
const slug=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
const prefixFor=(target:string)=>({'Sales Invoice':'SINV','Purchase Invoice':'PINV','Sales Order':'SO','Purchase Order':'PO','Payment Entry':'PAY','Journal Entry':'JV','Customer':'CUST','Supplier':'SUP','Item':'ITEM','Project':'PROJ','Task':'TASK','Work Order':'WO','Quality Inspection':'QI','Issue':'ISS','Asset':'AST','Bank Transaction':'BT','Bank Account':'BANK','Lead':'LEAD','Opportunity':'OPP'}[target]||target.split(/\s+/).map(x=>x[0]).join('').toUpperCase().slice(0,5));

function valuesForField(field:FieldSchema,index:number,target:string){const key=field.fieldname.toLowerCase();const label=(field.label||'').toLowerCase();const token=key+' '+label;const name=PEOPLE[index%PEOPLE.length];const amount=AMOUNTS[index%AMOUNTS.length];const status=STATES[index%STATES.length];
  if(key==='name'||key==='naming_series')return `${prefixFor(target)}-2026-${String(418-index).padStart(4,'0')}`;
  if(/customer_name|supplier_name|lead_name|party_name|contact_name|account_name/.test(key))return name;
  if(/customer|supplier|party|contact|lead|prospect/.test(key)&&field.fieldtype==='Link')return name;
  if(/item_name|item_code|production_item/.test(key))return ['Combed Cotton 30s','Dyed Poplin Fabric','Polyester Yarn 40D','Finished Shirt · Navy','Recycled Cardboard Box'][index%5];
  if(/project_name|subject|title|description|remarks|user_remark|workstation/.test(key))return ['Q4 Retail Rollout','Export Order · Batch 09','Lahore Plant Maintenance','Seasonal Stock Count','Supplier Quality Review'][index%5];
  if(/status/.test(key))return status;
  if(/priority/.test(key))return ['High','Medium','Low'][index%3];
  if(/currency|uom|unit_of_measure/.test(key))return /currency/.test(key)?'PKR':'Nos';
  if(/date|_on$|_at$/.test(key)||field.fieldtype==='Date')return ISO_DATES[index%ISO_DATES.length];
  if(/amount|total|rate|value|cost|paid|debit|credit|withdrawal|deposit|balance|grand_total|price/.test(token))return amount;
  if(/qty|quantity|stock|count|percent|complete|probability/.test(token))return Math.max(2,Math.round(amount/100000));
  if(field.fieldtype==='Check')return index%4===0?1:0;
  if(field.fieldtype==='Select'&&field.options){const opts=field.options.split('\n').filter(Boolean);return opts[index%opts.length]||opts[0]||''}
  if(field.fieldtype==='Link'||field.fieldtype==='Dynamic Link')return field.options||'General';
  if(field.fieldtype==='Email')return `ops${index+1}@argtextiles.example`;
  if(field.fieldtype==='Int')return 8+index*3;
  return ['Al-Rahim Group of Companies','Export Division','Production Unit A'][index%4];
}
export function seedRecords(target:string,schema?:ScreenSchema,count=10){const fields=schema?.fields||[];return Array.from({length:count},(_,i)=>{const id=`${prefixFor(target)}-2026-${String(418-i).padStart(4,'0')}`;const record:Record<string,unknown>={name:id,status:STATES[i%STATES.length],party:PEOPLE[i%PEOPLE.length],amount:AMOUNTS[i%AMOUNTS.length],posting_date:ISO_DATES[i%ISO_DATES.length],due_date:ISO_DATES[(i+7)%ISO_DATES.length]};for(const field of fields){if(field.fieldname&&!Object.prototype.hasOwnProperty.call(record,field.fieldname))record[field.fieldname]=valuesForField(field,i,target)}return record})}
const ARG_PROJECT_NAMES=['Ai Tutor','ERP','Voicescribe','FrietCore','Axiom','External LLM','Project Management'];
function seedArgProjects(schema?:ScreenSchema){return ARG_PROJECT_NAMES.map((projectName,i)=>{const id=`QARC-PROJ-${String(i+1).padStart(3,'0')}`;const row:Record<string,unknown>={};for(const field of schema?.fields||[])if(field.fieldname)row[field.fieldname]='';Object.assign(row,{name:id,project_name:projectName,customer:'QARC',status:'Open',percent_complete:0,expected_start_date:'',expected_end_date:''});return row})}
const storageKey=(target:string,scope?:string)=>scope==='arg_projects'&&target==='Project'?`arg-erp-mock:arg-projects:${target}`:`arg-erp-mock:${target}`;
function readRecords(target:string,schema?:ScreenSchema,scope?:string){
  try{
    const saved=localStorage.getItem(storageKey(target,scope));
    if(saved) return JSON.parse(saved) as Record<string,unknown>[];
  }catch{}
  if(scope==='arg_projects'&&target==='Project') return seedArgProjects(schema);
  if(target==='Asset Category') return ASSET_CATEGORIES_DATA;
  if(target==='Location') return ASSET_LOCATIONS_DATA;
  if(target==='Asset Depreciation Schedule') return ASSET_DEPRECIATIONS_DATA;
  if(target==='Asset Maintenance') return ASSET_MAINTENANCE_DATA;
  return seedRecords(target,schema);
}
function writeRecords(target:string,rows:Record<string,unknown>[],scope?:string){localStorage.setItem(storageKey(target,scope),JSON.stringify(rows))}
function fallbackFields(target:string):FieldSchema[]{const per:Record<string,string[]>={'Sales Invoice':['party_name','posting_date','due_date','net_total','tax_rate','grand_total','payment_terms','remarks','status'],'Purchase Invoice':['party_name','posting_date','due_date','net_total','tax_rate','grand_total','payment_terms','remarks','status'],'Sales Order':['customer','transaction_date','delivery_date','grand_total','status'],'Purchase Order':['supplier','transaction_date','schedule_date','grand_total','status'],Customer:['customer_name','customer_group','territory','default_currency','disabled'],Supplier:['supplier_name','supplier_group','supplier_type','country','disabled'],Item:['item_code','item_name','item_group','stock_uom','standard_rate','disabled'],Project:['project_name','status','expected_start_date','expected_end_date','percent_complete'],Task:['subject','status','priority','exp_start_date','exp_end_date'], 'Work Order':['production_item','qty','planned_start_date','status','produced_qty'],'Quality Inspection':['item_code','inspection_type','inspection_date','inspected_by','status'],Issue:['subject','customer','status','priority','raised_by'],Asset:['asset_name','asset_category','location','available_for_use_date','gross_purchase_amount','salvage_value','depreciation_method','total_number_of_depreciations','accumulated_depreciation','net_book_value','custodian','status'],'Asset Category':['category_name','depreciation_method','total_number_of_depreciations','depreciation_rate','fixed_asset_account','status'],'Location':['location_name','parent_location','city','address','custodian','status'],'Asset Depreciation Schedule':['asset','schedule_date','fiscal_year','depreciation_amount','accumulated_depreciation','net_book_value','status'],'Asset Maintenance':['asset_name','maintenance_type','periodicity','start_date','next_due_date','assigned_technician','cost_estimate','status'],'Bank Transaction':['date','description','withdrawal','deposit','status'],'Bank Account':['account_name','bank','account_type','company','is_default'],'Payment Entry':['payment_type','posting_date','party','paid_amount','status'],'Journal Entry':['voucher_type','posting_date','user_remark','total_debit','total_credit','status'],Lead:['lead_name','company_name','status','lead_owner','email_id'],Opportunity:['title','party_name','sales_stage','expected_closing','opportunity_amount','status']};return (per[target]||['name','status','company','posting_date','amount']).map((x)=>({fieldname:x,label:x.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),fieldtype:/date/.test(x)?'Date':/amount|total|rate|value|debit|credit|qty/.test(x)?'Currency':x==='disabled'||x==='is_default'?'Check':x==='status'?'Select':'Data',in_list_view:1,in_standard_filter:1,reqd:0}))}
function viewFields(target:string,schema?:ScreenSchema){const fields=schema?.fields?.filter(x=>!x.hidden&&x.label);const preferred=['name',...(target==='Sales Invoice'?['customer','posting_date','due_date','grand_total','status']:target==='Purchase Invoice'?['supplier','posting_date','due_date','grand_total','status']:target==='Customer'?['customer_name','customer_group','territory','default_currency','disabled']:target==='Supplier'?['supplier_name','supplier_group','country','disabled']:target==='Item'?['item_code','item_name','item_group','stock_uom','standard_rate','disabled']:target==='Project'?['project_name','status','expected_start_date','expected_end_date','percent_complete']:target==='Task'?['subject','status','priority','exp_start_date','exp_end_date']:target==='Work Order'?['production_item','qty','planned_start_date','status','produced_qty']:target==='Issue'?['subject','customer','status','priority','raised_by']:target==='Lead'?['lead_name','company_name','status','lead_owner','email_id']:target==='Opportunity'?['title','party_name','sales_stage','expected_closing','opportunity_amount','status']:target==='Sales Invoice'?['name','party_name','posting_date','due_date','grand_total','outstanding_amount','status']:target==='Purchase Invoice'?['name','party_name','posting_date','due_date','grand_total','outstanding_amount','status']:target==='Asset'?['name','asset_name','asset_category','location','gross_purchase_amount','net_book_value','status']:target==='Asset Category'?['name','category_name','depreciation_method','total_number_of_depreciations','depreciation_rate','status']:target==='Location'?['name','location_name','parent_location','city','custodian','status']:target==='Asset Depreciation Schedule'?['name','asset','schedule_date','fiscal_year','depreciation_amount','net_book_value','status']:target==='Asset Maintenance'?['name','asset_name','maintenance_type','periodicity','next_due_date','assigned_technician','status']:[])];if(fields?.length){const map=new Map(fields.map(x=>[x.fieldname,x]));const selected=preferred.map(k=>map.get(k)).filter(Boolean) as FieldSchema[];for(const f of fields.filter(x=>x.in_list_view)){if(selected.length>=7)break;if(!selected.some(y=>y.fieldname===f.fieldname))selected.push(f)}for(const f of fields){if(selected.length>=6)break;if(!selected.some(y=>y.fieldname===f.fieldname)&&!['Check','HTML','Table','Read Only','Text Editor','Code'].includes(f.fieldtype))selected.push(f)}return selected.slice(0,7)}return fallbackFields(target)}
function displayValue(record:Record<string,unknown>,field:FieldSchema){let value=record[field.fieldname]??'—';if(field.fieldtype==='Check')value=value?'Yes':'No';if(typeof value==='number'&&/currency|amount|total|rate|value|cost|debit|credit|paid|balance/.test((field.fieldname+' '+field.label).toLowerCase()))return formatAmount(value);if(field.fieldtype==='Date'&&typeof value==='string'){const d=new Date(value+'T00:00:00');if(!Number.isNaN(d.valueOf()))return d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}return String(value)}
function saveCsv(target:string,rows:Record<string,unknown>[],columns:FieldSchema[],notify:(m:string)=>void){const csv=[columns.map(f=>f.label||f.fieldname).join(','),...rows.map(r=>columns.map(f=>`"${String(r[f.fieldname]??'').replace(/"/g,'""')}"`).join(','))].join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`${slug(target)}-mock-report.csv`;a.click();URL.revokeObjectURL(a.href);notify(`${rows.length} ${target} rows exported`)}

const boards:Record<string,BoardConfig>={
 financial_reports:{eyebrow:'Finance at a glance',description:'Track incoming cash, supplier liabilities and profitability in one view.',kpis:['Outgoing bills','Incoming bills','Incoming payments','Outgoing payments'],values:['Rs 51.68M','Rs 33.21M','Rs 44.56M','Rs 29.22M'],deltas:['+8.5%','−3.2%','+12.1%','+4.6%'],chartTitle:'Profit and loss',chartSubtitle:'Income, expense and net profit · FY 2026–27',chartData:[42,47,43,51,49,62,57,68,55,63,60,72],chartLabel:'Monthly income',queueTitle:'Invoices needing attention',queue:[{id:'SINV-0418',name:'Nexa Retail Group',meta:'Due 27 Nov · 14 days remaining',status:'Unpaid',value:'Rs 1.28M'},{id:'PINV-0286',name:'Alpine Components',meta:'Due 26 Nov · 13 days remaining',status:'Overdue',value:'Rs 682K'},{id:'SINV-0415',name:'Atlas Wholesale',meta:'Due 20 Nov · 7 days remaining',status:'Overdue',value:'Rs 792K'}],processTitle:'Receivables ageing',process:[['0–30 days','7.28M'],['31–60 days','3.42M'],['61–90 days','1.58M'],['90+ days','985K']],color:'#2860ee'},
 buying:{eyebrow:'Procurement control tower',description:'Follow requests from supplier quote through receipt and invoice.',kpis:['Open requests','Orders to receive','Awaiting quotation','Spend this month'],values:['18','12','07','Rs 8.42M'],deltas:['4 new','3 due today','2 late','+6.2%'],chartTitle:'Purchase spend by month',chartSubtitle:'Confirmed orders and posted supplier invoices',chartData:[38,43,34,51,47,57,45,66,52,60,68,62],chartLabel:'Purchase spend',queueTitle:'Orders to receive',queue:[{id:'PO-2026-183',name:'Alpine Components Ltd.',meta:'12 line items · Required 30 Oct',status:'Awaiting receipt',value:'Rs 2.14M'},{id:'PO-2026-179',name:'Northstar Packaging',meta:'5 line items · Required 29 Oct',status:'Part received',value:'Rs 684K'},{id:'RFQ-2026-094',name:'Crescent Industrial Supply',meta:'3 supplier responses · Closes today',status:'Review quotes',value:'Rs 918K'}],processTitle:'Procurement pipeline',process:[['Material requests','18'],['RFQs open','7'],['Orders placed','12'],['Receipts pending','5']],color:'#3975e8'},
 crm:{eyebrow:'Customer pipeline',description:'Move prospects from first contact toward qualified revenue.',kpis:['Active leads','Open opportunities','Pipeline value','Follow-ups due'],values:['248','62','Rs 28.4M','14'],deltas:['+18 this week','9 qualified','+11.8%','5 overdue'],chartTitle:'Opportunity pipeline',chartSubtitle:'Potential revenue by expected close month',chartData:[22,38,30,54,41,66,58,72,51,64,79,70],chartLabel:'Weighted pipeline',queueTitle:'Follow-ups due today',queue:[{id:'LEAD-0084',name:'Summit Foods · Ayesha Khan',meta:'Requested export fabric samples · 2h ago',status:'Hot lead',value:'Rs 1.8M'},{id:'OPP-0142',name:'Vertex Manufacturing',meta:'Quote review · Expected close 06 Nov',status:'Proposal',value:'Rs 4.2M'},{id:'LEAD-0071',name:'Harbor Logistics',meta:'First response SLA at 82%',status:'Respond today',value:'—'}],processTitle:'Sales funnel',process:[['New leads','248'],['Qualified','96'],['Proposal','62'],['Won this quarter','21']],color:'#7466e8'},
 erpnext_settings:{eyebrow:'System configuration',description:'Review company-wide defaults and module preferences for this mock workspace.',kpis:['Companies','Active fiscal year','Currencies','Enabled modules'],values:['3','2026–27','PKR · USD · AED','14'],deltas:['Al-Rahim Group of Companies','Jul–Jun','3 enabled','Preview mode'],chartTitle:'Configuration health',chartSubtitle:'Workspace setup items completed',chartData:[44,55,48,62,60,68,63,76,72,78,83,88],chartLabel:'Setup readiness',queueTitle:'Settings to review',queue:[{id:'SET-01',name:'Accounts Settings',meta:'Payment terms and tax defaults',status:'Configured',value:'Review'},{id:'SET-02',name:'Stock Settings',meta:'Default warehouse and valuation',status:'Configured',value:'Review'},{id:'SET-03',name:'User Permissions',meta:'Role access for 8 sample users',status:'Preview',value:'Manage'}],processTitle:'Enabled modules',process:[['Accounts','Ready'],['Inventory','Ready'],['Production','Ready'],['CRM','Ready']],color:'#637491'},
 home:{eyebrow:'Your workbench',description:'Pick up where you left off across the ARG ERP workspace.',kpis:['Pinned workspaces','Recent documents','Items assigned to me','Tasks due today'],values:['8','12','6','4'],deltas:['Personal','Last 7 days','2 need review','2 overdue'],chartTitle:'Recent activity',chartSubtitle:'Documents changed across your workspaces',chartData:[28,45,38,57,44,63,52,74,61,68,82,70],chartLabel:'Daily updates',queueTitle:'Continue working',queue:[{id:'SINV-0418',name:'Nexa Retail Group invoice',meta:'Accounts · Edited 12 minutes ago',status:'Unpaid',value:'Open'},{id:'WO-2026-056',name:'Navy poplin production run',meta:'Manufacturing · Due tomorrow',status:'In progress',value:'Open'},{id:'ISS-2026-123',name:'Shipment label printer issue',meta:'Support · Assigned to you',status:'Open',value:'Open'}],processTitle:'Pinned modules',process:[['Accounts','Open'],['Selling','Open'],['Stock','Open'],['Projects','Open']],color:'#2860ee'},
 invoicing:{eyebrow:'Invoice operations',description:'Keep billing, collections and payment matching moving.',kpis:['Receivables','Payables','Unmatched payments','Invoices overdue'],values:['Rs 13.26M','Rs 9.06M','23','11'],deltas:['−4.8%','+2.1%','8 bank lines','Rs 2.1M at risk'],chartTitle:'Collections and payouts',chartSubtitle:'Invoices issued vs payments received',chartData:[33,38,31,49,45,54,48,62,55,69,63,74],chartLabel:'Collections',queueTitle:'Reconciliation queue',queue:[{id:'BANK-TRX-447',name:'Bank transfer · Crescent Industries',meta:'PKR 945,000 · 26 Oct',status:'Needs match',value:'Match'},{id:'PAY-2026-0904',name:'Harbor Logistics payout',meta:'Reference not linked to invoice',status:'Review',value:'Open'},{id:'SINV-2026-0418',name:'Nexa Retail Group',meta:'Due in 30 days · Credit terms 30d',status:'Unpaid',value:'Open'}],processTitle:'Payment matching',process:[['Bank transactions','186'],['Automatically matched','142'],['Needs review','23'],['Unallocated','21']],color:'#2860ee'},
 manufacturing:{eyebrow:'Production control',description:'Monitor work orders, materials, machine capacity and quality gates.',kpis:['Open work orders','Units in production','Material shortages','Capacity used'],values:['16','4,820','5 items','78%'],deltas:['4 due this week','Across 3 lines','2 critical','+6% vs plan'],chartTitle:'Planned vs produced units',chartSubtitle:'Production orders scheduled across this quarter',chartData:[45,52,49,61,57,69,65,75,68,83,78,90],chartLabel:'Units produced',queueTitle:'Shop floor work orders',queue:[{id:'WO-2026-056',name:'Navy poplin · Batch 09',meta:'Loom line 2 · 1,200 metres',status:'In progress',value:'68%'},{id:'WO-2026-059',name:'Cotton jersey · Batch 12',meta:'Knitting line 1 · Start today',status:'Ready',value:'Start'},{id:'WO-2026-061',name:'Export shirts · Order SO-184',meta:'Finishing line · Materials short',status:'Blocked',value:'Review'}],processTitle:'Production stages',process:[['Planned','16'],['Materials issued','13'],['In production','9'],['Quality inspection','4']],color:'#d18131'},
 payments:{eyebrow:'Cash movement workspace',description:'Review outgoing and incoming payments and reconcile bank entries.',kpis:['Incoming today','Outgoing today','Pending approval','Unreconciled lines'],values:['Rs 3.84M','Rs 2.16M','8','23'],deltas:['32 receipts','18 payouts','Rs 1.2M','8 need review'],chartTitle:'Cash movement',chartSubtitle:'Daily receipts and payouts this month',chartData:[41,34,57,46,64,51,68,59,77,62,83,72],chartLabel:'Net movement',queueTitle:'Payments to process',queue:[{id:'PAY-2026-0908',name:'Crescent Industries receipt',meta:'Sales invoice SINV-0417 · PKR',status:'Draft',value:'Rs 945K'},{id:'PAY-2026-0907',name:'Alpine Components payout',meta:'Purchase invoice PINV-0286',status:'For approval',value:'Rs 682K'},{id:'PAY-2026-0904',name:'Harbor Logistics',meta:'Bank transfer · Reference pending',status:'Submitted',value:'Rs 325K'}],processTitle:'Payment methods',process:[['Bank transfer','74%'],['Cash','12%'],['Cheque','9%'],['Other','5%']],color:'#28a37b'},
 arg_projects:{eyebrow:'ARG project portfolio',description:'The ARG project register for QARC. Project details can be added as they are confirmed.',kpis:['Projects in register','Customer','Project details','Project updates'],values:['7','QARC','To be added','0'],deltas:['Current project list','All seven projects','Dates and milestones pending','No updates recorded'],chartTitle:'ARG project portfolio',chartSubtitle:'Projects registered for QARC',chartData:[20,20,20,20,20,20,20],chartLabel:'Project list',queueTitle:'ARG projects',queue:ARG_PROJECT_NAMES.map((name,i)=>({id:`QARC-PROJ-${String(i+1).padStart(3,'0')}`,name,meta:'Customer · QARC',status:'Open',value:'Details pending'})),processTitle:'Portfolio details',process:[['Projects','7'],['Customer','QARC'],['Dates','Pending'],['Milestones','Pending']],color:'#b28a2d'},
 projects:{eyebrow:'Project delivery',description:'Track project health, due dates, team utilization and billable time.',kpis:['Active projects','Tasks in progress','Hours this month','Projects at risk'],values:['12','47','1,284h','3'],deltas:['3 closing soon','8 overdue','82% billable','Needs attention'],chartTitle:'Team utilization',chartSubtitle:'Billable hours vs available capacity by week',chartData:[54,63,58,66,71,64,78,73,81,75,88,82],chartLabel:'Billable utilization',queueTitle:'Project tasks needing attention',queue:[{id:'TASK-2026-184',name:'Finalize export sample approval',meta:'Q4 Retail Rollout · Ayesha K.',status:'Overdue',value:'6h'},{id:'TASK-2026-201',name:'Confirm print proof with customer',meta:'Seasonal Stock Count · Due today',status:'Due today',value:'3h'},{id:'PROJ-2026-012',name:'Lahore Plant Maintenance',meta:'Milestone 4 · 82% complete',status:'At risk',value:'Open'}],processTitle:'Delivery health',process:[['On track','9'],['At risk','3'],['Delayed tasks','8'],['Awaiting update','4']],color:'#2860ee'},
 quality:{eyebrow:'Quality assurance',description:'See inspection queues, non-conformances and corrective actions.',kpis:['Inspections today','Pass rate','Open non-conformance','Actions overdue'],values:['32','96.4%','7','2'],deltas:['12 awaiting review','+1.2 pts','3 critical','Assigned to QA'],chartTitle:'Inspection results',chartSubtitle:'Pass, rework and reject trend over the past 12 weeks',chartData:[76,81,78,85,83,88,80,92,89,94,91,96],chartLabel:'Pass rate',queueTitle:'Inspection queue',queue:[{id:'QI-2026-213',name:'Dyed poplin · Batch DY-902',meta:'Shade variation · QC bench 2',status:'Awaiting review',value:'Open'},{id:'NCR-2026-018',name:'Uneven selvage · Weaving line 3',meta:'Corrective action due 30 Oct',status:'Open action',value:'Assign'},{id:'QI-2026-209',name:'Export shirts · Shipment SO-184',meta:'Final inspection · 5 cartons',status:'Passed',value:'View'}],processTitle:'Corrective action',process:[['Raised','7'],['Under investigation','3'],['Action in progress','2'],['Closed this month','12']],color:'#1a9a85'},
 selling:{eyebrow:'Sales performance',description:'Review quotes, orders and customer demand across the business.',kpis:['Sales this month','Open quotations','Orders to fulfill','New customers'],values:['Rs 61.97M','28','19','14'],deltas:['+12.4% vs plan','6 expiring soon','5 due today','+4 vs last month'],chartTitle:'Sales booked vs target',chartSubtitle:'Monthly revenue by order and invoice date',chartData:[42,47,44,54,59,56,68,63,75,70,84,91],chartLabel:'Sales booked',queueTitle:'Sales orders to fulfill',queue:[{id:'SO-2026-184',name:'Vertex Manufacturing',meta:'Export shirts · 2,400 units · Due 31 Oct',status:'In production',value:'Rs 4.2M'},{id:'SO-2026-179',name:'Summit Foods',meta:'Packaging rolls · Ready to deliver',status:'Ready',value:'Rs 1.1M'},{id:'QT-2026-248',name:'Harbor Logistics',meta:'Quotation expires today · 4 items',status:'Awaiting reply',value:'Rs 918K'}],processTitle:'Order conversion',process:[['Quotes sent','28'],['Sales orders','19'],['Fulfilled','14'],['Invoiced','11']],color:'#2860ee'},
 stock:{eyebrow:'Inventory health',description:'Keep warehouse balances accurate and prevent material shortages.',kpis:['Stock value','Items below reorder','Incoming receipts','Warehouse utilization'],values:['Rs 84.6M','18','12 orders','76%'],deltas:['+3.8% this month','5 critical','Rs 12.4M expected','Across 4 sites'],chartTitle:'Stock value by month',chartSubtitle:'Closing stock valuation for the current fiscal year',chartData:[67,70,68,72,76,73,79,81,78,84,87,92],chartLabel:'Stock value',queueTitle:'Reorder and transfer queue',queue:[{id:'ITEM-1042',name:'Combed Cotton 30s',meta:'Available 84 kg · Reorder at 250 kg',status:'Below minimum',value:'Reorder'},{id:'ITEM-0861',name:'Polyester Yarn 40D',meta:'Warehouse Lahore · 3 pending picks',status:'Shortage risk',value:'Transfer'},{id:'ITEM-0318',name:'Dyed Poplin Fabric · Navy',meta:'Receipt expected 30 Oct · 1,200 m',status:'Incoming',value:'Track'}],processTitle:'Warehouse distribution',process:[['Lahore Main','42%'],['Karachi Depot','28%'],['Export Store','18%'],['Production Floor','12%']],color:'#3271d7'},
 assets:{eyebrow:'Asset lifecycle',description:'Follow asset value, utilization, maintenance and upcoming depreciation.',kpis:['Active assets','Net book value','Due for maintenance','Depreciation this month'],values:['1,248','Rs 126.8M','14','Rs 1.84M'],deltas:['+18 this quarter','Across 6 locations','3 overdue','Posted 28 Oct'],chartTitle:'Asset value and depreciation',chartSubtitle:'Opening value, additions and accumulated depreciation',chartData:[88,86,83,82,78,76,72,69,66,63,60,57],chartLabel:'Net book value',queueTitle:'Maintenance and asset actions',queue:[{id:'AST-2026-114',name:'Loom · Toyota JAT-910',meta:'Preventive service due 02 Nov · Unit 3',status:'Scheduled',value:'Open'},{id:'AST-2026-082',name:'Forklift · Heli 3T',meta:'Inspection overdue by 4 days',status:'Overdue',value:'Assign'},{id:'AST-2026-236',name:'Finishing machine · Stenter',meta:'Depreciation posting due today',status:'To post',value:'Review'}],processTitle:'Asset condition',process:[['In service','1,202'],['Under maintenance','14'],['Idle','22'],['Disposed this year','10']],color:'#5e78cc'},
 support:{eyebrow:'Customer support desk',description:'Triage active issues by urgency, response SLA and ownership.',kpis:['Open issues','SLA at risk','Waiting on customer','Resolved this week'],values:['38','6','12','24'],deltas:['−5 vs last week','2 due in 1h','8 pending reply','+18% resolved'],chartTitle:'Issue resolution time',chartSubtitle:'Average first response and resolution time by week',chartData:[74,69,72,64,62,58,61,52,49,45,42,39],chartLabel:'Resolution time',queueTitle:'Priority support queue',queue:[{id:'ISS-2026-123',name:'Shipment label printer offline',meta:'Nexa Retail Group · SLA due in 22m',status:'Urgent',value:'Assign'},{id:'ISS-2026-118',name:'Invoice tax mismatch on return',meta:'Crescent Industries · Open 1d 4h',status:'High',value:'Review'},{id:'ISS-2026-115',name:'Portal access for purchasing team',meta:'Meridian Trading · Waiting on customer',status:'Pending',value:'Follow up'}],processTitle:'Issue status',process:[['Open','38'],['In progress','14'],['Waiting for customer','12'],['Resolved this week','24']],color:'#d56564'}
};

function MiniChart({data,color,labels,showAverage}:{data:number[];color:string;labels:string[];showAverage:boolean}){const average=data.reduce((sum,n)=>sum+n,0)/Math.max(1,data.length);return <div className="dpChart"><div className="dpGrid"><i/><i/><i/><i/></div>{showAverage&&<div className="dpAverageLine" style={{bottom:`${Math.max(7,Math.min(92,average))}%`}}><span>Average</span></div>}<div className="dpBars">{data.map((n,i)=><i key={i} style={{height:`${n}%`,background:i===data.length-1?color:`${color}88`}}/>)}</div><div className="dpXAxis" style={{gridTemplateColumns:`repeat(${labels.length},minmax(0,1fr))`}}>{labels.map((x,i)=><span key={i}>{x}</span>)}</div></div>}
function MiniDonut({parts,color}:{parts:[string,string][];color:string}){return <div className="dpDonutRow"><div className="dpDonut" style={{background:`conic-gradient(${color} 0 42%,#73aaf5 42% 68%,#efad39 68% 84%,#eb6a78 84% 100%)`}}><span>Mix</span></div><div className="dpLegend">{parts.map(([a,b],i)=><div key={a}><i style={{background:[color,'#73aaf5','#efad39','#eb6a78'][i%4]}}/><span>{a}</span><b>{b}</b></div>)}</div></div>}
function StatusBadge({value}:{value:string}){return <span className={'status '+slug(value)}><i/>{value}</span>}
function ARGProjectPortfolio({onNavigate}:{onNavigate:(path:string)=>void}){return <section className="card argProjectPortfolio"><div className="cardHead"><div><h2>ARG project register</h2><p>Projects provided by ARG · Customer: QARC</p></div><button className="button primary" onClick={()=>onNavigate('/arg_projects/project')}><Plus size={15}/> Add project</button></div><div className="argProjectList">{ARG_PROJECT_NAMES.map((name,i)=><button key={name} onClick={()=>onNavigate(`/arg_projects/project/QARC-PROJ-${String(i+1).padStart(3,'0')}`)}><span className="argProjectIndex">{String(i+1).padStart(2,'0')}</span><span className="argProjectName"><b>{name}</b><small>Customer · QARC</small></span><span className="argProjectDetail">Project details to be added</span><ArrowRight size={16}/></button>)}</div></section>}

export function ARGERPOverviewDashboard({onNavigate, crmCard}:{onNavigate:(path:string)=>void; crmCard?: React.ReactNode}){
  const sections = [
    {key:'assets',title:'Assets',path:'/assets/dashboard',icon:Package},
    {key:'buying',title:'Buying',path:'/buying/dashboard',icon:Truck},
    {key:'crm',title:'CRM',path:'/crm/dashboard',icon:Users},
    {key:'accounts',title:'Accounts',path:'/accounts/dashboard',icon:Wallet},
    {key:'invoicing',title:'Invoicing',path:'/invoicing/dashboard',icon:FilePlus2},
    {key:'manufacturing',title:'Manufacturing',path:'/manufacturing/dashboard',icon:Factory},
    {key:'payments',title:'Payments',path:'/payments/dashboard',icon:ArrowUpRight},
    {key:'quality',title:'Quality',path:'/quality/dashboard',icon:ClipboardCheck},
    {key:'selling',title:'Selling',path:'/selling/dashboard',icon:TrendingUp},
    {key:'stock',title:'Stock',path:'/stock/dashboard',icon:Package},
    {key:'banking',title:'Banking',path:'/banking/dashboard',icon:Activity},
    {key:'cash-management',title:'Cash Management',path:'/cash-management/dashboard',icon:Wallet},
    {key:'arg_projects',title:'ARG Projects',path:'/arg_projects/dashboard',icon:Target}
  ];

  const trend = [34,48,42,58,51,67,57,73,63,82,70,91];

  return (
    <div className="moduleBoard overviewBoard">
      <header className="overviewHeader">
        <div>
          <span className="overviewEyebrow"><Activity size={14}/> ARG GROUP · EXECUTIVE OVERVIEW</span>
          <h1>One business. <em>One view.</em></h1>
          <p>Your connected view of ARG operations, departments and business workspaces.</p>
        </div>
        <div className="overviewHeaderMeta">
          <span>FINANCIAL YEAR</span>
          <strong>2026 – 27</strong>
          <small>13 connected workspaces</small>
        </div>
      </header>

      <section className="overviewMainPanel">
        <div className="overviewPanelHeading">
          <div>
            <span className="overviewSectionLabel">THE ARG ECOSYSTEM</span>
            <h2>Explore your business</h2>
            <p>Choose a department to open its workspace.</p>
          </div>
          <span className="overviewLiveLabel"><i/> WORKSPACE DIRECTORY</span>
        </div>

        <div className="overviewOrbitStage">
          <div className="overviewOrbitOuter"/>
          <div className="overviewOrbitInner"/>
          <div className="overviewOrbitLines" aria-hidden="true">
            <svg viewBox="0 0 600 480" preserveAspectRatio="none">
              {sections.map((section,index)=>{
                const angle=(-90+index*(360/sections.length))*Math.PI/180;
                const x=300+218*Math.cos(angle);
                const y=240+184*Math.sin(angle);
                return <line key={section.key} x1="300" y1="240" x2={x} y2={y}/>;
              })}
            </svg>
          </div>

          <div className="overviewHubCore">
            <div className="overviewHubLogo"><img src={argMark} alt="ARG"/></div>
            <span>ARG GROUP</span>
            <strong>Connected<br/>Operations</strong>
            <small>ONE BUSINESS ECOSYSTEM</small>
          </div>

          {sections.map((section,index)=>{
            const angle=(-90+index*(360/sections.length))*Math.PI/180;
            const style:React.CSSProperties={
              left:`${50+39*Math.cos(angle)}%`,
              top:`${50+39*Math.sin(angle)}%`
            };
            const Icon=section.icon;
            return (
              <button
                type="button"
                key={section.key}
                className="overviewOrbitLink"
                style={style}
                onClick={()=>onNavigate(section.path)}
                aria-label={`Open ${section.title} workspace`}
              >
                <span className="overviewOrbitIcon"><Icon size={18}/></span>
                <span className="overviewOrbitName">{section.title}</span>
                <ArrowUpRight className="overviewOrbitArrow" size={13}/>
              </button>
            );
          })}
        </div>

        <div className="overviewPanelFooter">
          <span><i/> Select any workspace to continue</span>
          <span>ARG ERP · UNIFIED WORKSPACE</span>
        </div>
      </section>

      <section className="overviewInsights">
        <div className="overviewTrendPanel">
          <div className="overviewInsightHeading">
            <div>
              <span className="overviewSectionLabel">BUSINESS INTELLIGENCE</span>
              <h2>Performance overview</h2>
              <p>A visual preview of the consolidated reporting area.</p>
            </div>
            <span className="overviewPreviewTag">VISUAL PREVIEW</span>
          </div>

          <div className="overviewTrendSummary">
            <div>
              <span>Reporting workspace</span>
              <strong>Accounts & Finance</strong>
            </div>
            <div className="overviewTrendLegend"><i/> Trend visual</div>
          </div>

          <div className="overviewTrendChart">
            <div className="overviewTrendGrid">
              <i/><i/><i/><i/>
            </div>
            <div className="overviewTrendBars">
              {trend.map((height,index)=>(
                <span key={index} style={{height:`${height}%`}}>
                  <i/>
                </span>
              ))}
            </div>
          </div>
          <div className="overviewTrendMonths">
            {['Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun'].map(month=><span key={month}>{month}</span>)}
          </div>
          <p className="overviewChartNote">Illustrative chart only · Live reporting data is not connected to this overview yet.</p>
        </div>

        <div className="overviewFlowPanel">
          <span className="overviewSectionLabel">CONNECTED WORKFLOW</span>
          <h2>From supply to delivery</h2>
          <p>Follow the core business journey across ARG departments.</p>

          <div className="overviewFlow">
            <button onClick={()=>onNavigate('/buying/dashboard')}>
              <span className="overviewFlowIcon"><Truck size={19}/></span>
              <span><small>01 · SOURCE</small><strong>Procurement</strong><em>Buying</em></span>
              <ArrowUpRight size={15}/>
            </button>
            <div className="overviewFlowConnector"><i/></div>
            <button onClick={()=>onNavigate('/manufacturing/dashboard')}>
              <span className="overviewFlowIcon"><Factory size={19}/></span>
              <span><small>02 · CREATE</small><strong>Production</strong><em>Manufacturing</em></span>
              <ArrowUpRight size={15}/>
            </button>
            <div className="overviewFlowConnector"><i/></div>
            <button onClick={()=>onNavigate('/selling/dashboard')}>
              <span className="overviewFlowIcon"><TrendingUp size={19}/></span>
              <span><small>03 · DELIVER</small><strong>Sales & Delivery</strong><em>Selling</em></span>
              <ArrowUpRight size={15}/>
            </button>
          </div>
          <div className="overviewFlowFooter">
            <Activity size={15}/>
            <span>Connected through the ARG ERP workspace</span>
          </div>
        </div>
      </section>
    </div>
  );
}export function ARGERPIntroDashboard({onNavigate}:{onNavigate:(path:string)=>void}){return <section className="erpIntroDashboard"><div className="erpIntroHero"><div className="erpIntroCopy"><span className="erpIntroEyebrow"><Activity size={14}/> ARG · VISION BEYOND HORIZON</span><h1>One connected workspace.<br/><em>Built for what’s next.</em></h1><p>Welcome to ARG ERP — a shared space for the people, processes, and progress that move ARG forward.</p><button className="erpIntroCta" onClick={()=>onNavigate('/accounts/dashboard')}>Explore your workspace <ArrowRight size={16}/></button></div><div className="erpIntroVisual" aria-hidden="true"><div className="erpIntroRing erpIntroRingOne"/><div className="erpIntroRing erpIntroRingTwo"/><div className="erpIntroCore"><img src={argMark} alt=""/></div><span className="erpIntroDot erpIntroDotOne"/><span className="erpIntroDot erpIntroDotTwo"/></div><div className="erpIntroRibbon"><span>CONNECTED OPERATIONS</span><i/><span>CLARITY AT EVERY STEP</span><i/><span>READY FOR WHAT’S NEXT</span></div></div><div className="erpIntroFooter"><span>One place to begin.</span><span>Choose a workspace from the sections to get started.</span></div></section>}

function OtherToolsDashboard({theme}:{theme:'light'|'dark'}){const tools=[{name:'VoiceScribe',category:'VOICE · AI',description:'Turn conversations into clear, searchable notes.',href:`https://voice-scribe-frontend-vercel.vercel.app/?theme=${theme}&colorScheme=${theme}`,icon:Mic},{name:'Project Management Tool',category:'PROJECT MANAGEMENT',description:'Plan and manage ARG projects in one workspace.',href:'https://project-management-tool-lt42.vercel.app/',icon:Package},{name:'FreightCore Shipping Platform',category:'SHIPPING · LOGISTICS',description:'Coordinate freight, shipments, and delivery operations.',href:'https://freightcore-shipping-platform-backu.vercel.app/',icon:Truck}];return <section className="otherToolsDashboard"><div className="otherToolsWelcome"><div><span className="otherToolsEyebrow"><Activity size={14}/> ARG DIGITAL WORKSPACE</span><h2>Tools for what’s next.</h2><p>A focused home for the apps that help ARG teams work smarter.</p></div><span className="otherToolsAccent"><Activity size={25}/></span></div><div className="otherToolsGrid">{tools.map(tool=>{const Icon=tool.icon;return <a className="otherToolCard" href={tool.href} target="_blank" rel="noopener noreferrer" key={tool.name} aria-label={`Open ${tool.name} in a new tab`}><span className="otherToolIcon"><Icon size={21}/></span><span className="otherToolCopy"><small>{tool.category}</small><b>{tool.name}</b><em>{tool.description}</em></span><span className="otherToolLaunch"><ArrowUpRight size={17}/></span></a>})}</div><p className="otherToolsFootnote">More tools will appear here as they join the ARG workspace.</p></section>}
export function ModuleDashboard({moduleKey,title,onNavigate,notify,theme}:{moduleKey:string;title:string;onNavigate:(path:string)=>void;notify:(message:string)=>void;theme:'light'|'dark'}){if(moduleKey==='other_tools')return <OtherToolsDashboard theme={theme}/>;const config=boards[moduleKey]||boards.home;const [range,setRange]=useState('This fiscal year');const [done,setDone]=useState<string[]>([]);const [chartFilterOpen,setChartFilterOpen]=useState(false);const [showAverage,setShowAverage]=useState(false);const monthNames=['Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun'];const rangeConfig=range==='This quarter'?{data:config.chartData.slice(3,6),labels:monthNames.slice(3,6)}:range==='This month'?{data:config.chartData.slice(3,4),labels:monthNames.slice(3,4)}:range==='Last 12 months'?{data:[...config.chartData.slice(4),...config.chartData.slice(0,4)],labels:['Nov','Dec','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct']}: {data:config.chartData,labels:monthNames};return <div className="moduleBoard"><div className="boardIntro"><div><span className="boardEyebrow"><Activity size={13}/>{config.eyebrow}</span><h2>{title} workspace</h2><p>{config.description}</p></div>{moduleKey!=='arg_projects'&&<select className="selectControl rangeSelect" aria-label="Dashboard date range" value={range} onChange={event=>setRange(event.target.value)}><option>This fiscal year</option><option>Last 12 months</option><option>This quarter</option><option>This month</option></select>}</div><div className="moduleKpis">{config.kpis.map((label,i)=><div className="card moduleKpi" key={label}><span>{label}</span><strong>{config.values[i]}</strong><small className={i===1?'kpiNeutral':'kpiPositive'}>{config.deltas[i]}</small></div>)}</div>{moduleKey==='arg_projects'?<ARGProjectPortfolio onNavigate={onNavigate}/>:<div className="moduleBoardGrid"><section className="card moduleChartCard"><div className="cardHead"><div><h2>{config.chartTitle}</h2><p>{config.chartSubtitle}</p></div><div className="chartFilterWrap"><button className="iconButton" title="Chart options" aria-label="Chart options" aria-expanded={chartFilterOpen} onClick={()=>setChartFilterOpen(open=>!open)}><SlidersHorizontal size={17}/></button>{chartFilterOpen&&<div className="chartFilterPopover"><b>Chart options</b><label><input type="checkbox" checked={showAverage} onChange={event=>setShowAverage(event.target.checked)}/> Show average line</label><small>Applies to the selected date range.</small><button onClick={()=>{setShowAverage(false);setRange('This fiscal year')}}>Reset chart filters</button></div>}</div></div><MiniChart data={rangeConfig.data} color={config.color} labels={rangeConfig.labels} showAverage={showAverage}/><div className="chartFoot"><span><i style={{background:config.color}}/>{config.chartLabel}</span><b>{range}</b></div></section><section className="card processCard"><div className="cardHead"><div><h2>{config.processTitle}</h2><p>Current distribution</p></div><button className="iconButton" onClick={()=>notify('Process breakdown refreshed')}><MoreHorizontal size={18}/></button></div><MiniDonut parts={config.process} color={config.color}/></section></div>}{moduleKey!=='arg_projects'&&<section className="card workQueue"><div className="cardHead"><div><h2>{config.queueTitle}</h2><p>Prioritized work from the {title.toLowerCase()} workspace</p></div><button className="textButton" onClick={()=>onNavigate('/'+(moduleKey==='financial_reports'?'accounts':moduleKey)+'/all-workspace-links')}>Open workspace links <ArrowRight size={15}/></button></div><div className="queueRows">{config.queue.map(row=><div className="queueRow" key={row.id}><span className="queueId">{row.id}</span><div className="queueName"><b>{row.name}</b><small>{row.meta}</small></div><StatusBadge value={done.includes(row.id)?'Completed':row.status}/><strong className="queueValue">{row.value}</strong><button className="iconButton" onClick={()=>{setDone([...done,row.id]);notify(`${row.id} marked complete`)}} title="Complete item"><Check size={16}/></button></div>)}</div></section>}<div className="boardQuickActions">{(moduleKey==='arg_projects'?[[Plus,'Add a project']]:[[FilePlus2,'Create a record'],[BarChart3,'Open reports'],[Users,'View contacts']]).map(([I,label],i)=>{const Icon=I as typeof Activity;return <button className="card quickAction" key={String(label)} onClick={()=>moduleKey==='arg_projects'?onNavigate('/arg_projects/project'):i===1?onNavigate('/accounts/all-workspace-links'):notify(`${label} opened`)}><Icon size={17}/><span>{String(label)}</span><ArrowRight size={14}/></button>})}</div></div>}

function FieldControl({field,value,onChange}:{field:FieldSchema;value:unknown;onChange:(v:unknown)=>void}){const type=field.fieldtype;const common={value:String(value??''),onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>)=>onChange(type==='Currency'||type==='Float'||type==='Int'||type==='Percent'?Number(e.target.value):e.target.value)};if(type==='Check')return <input type="checkbox" checked={Boolean(value)} onChange={e=>onChange(e.target.checked)} />;if(type==='Select'||type==='Link'||type==='Dynamic Link'){const options=type==='Select'?(field.options||'').split('\n').filter(Boolean):[];return <><input list={type==='Link'?'link-'+field.fieldname:undefined} {...common} placeholder={type==='Select'?'Choose…':`Select ${field.options||field.label}`} />{type==='Select'&&<datalist id={'link-'+field.fieldname}>{options.map(x=><option key={x} value={x}/>)}</datalist>}</>}if(['Text','Small Text','Text Editor','Code'].includes(type))return <textarea {...common} rows={type==='Text'?3:2}/>;if(type==='Date')return <input type="date" {...common}/>;if(type==='Time')return <input type="time" {...common}/>;if(['Currency','Float','Int','Percent'].includes(type))return <input type="number" step={type==='Int'?'1':'0.01'} {...common}/>;if(type==='Email')return <input type="email" {...common}/>;return <input type="text" {...common}/>}


export function DomainWorkspace({
  moduleKey,
  moduleTitle,
  title,
  target,
  kind,
  schema,
  globalQuery,
  onNavigate,
  notify
}: {
  moduleKey: string;
  moduleTitle: string;
  title: string;
  target: string;
  kind: string;
  schema?: ScreenSchema;
  globalQuery: string;
  onNavigate: (path: string) => void;
  notify: (message: string) => void;
}) {
  const formFields = useMemo(() => {
    if (target === 'Sales Invoice' || target === 'Purchase Invoice' || title === 'Credit Note' || title === 'Debit Note') {
      return [
        { fieldname: 'party_name', label: (target === 'Purchase Invoice' || title === 'Debit Note') ? 'Supplier / Vendor Name' : 'Customer / Client Name', fieldtype: 'Data', reqd: 1 },
        { fieldname: 'net_total', label: 'Net Amount (PKR)', fieldtype: 'Currency', reqd: 1, default: '100000' },
        { fieldname: 'posting_date', label: 'Posting Date', fieldtype: 'Date', default: 'Today' },
        { fieldname: 'due_date', label: 'Due Date', fieldtype: 'Date' },
        { fieldname: 'payment_terms', label: 'Payment Terms', fieldtype: 'Select', options: 'Net 30 Days\nNet 15 Days\nImmediate / Cash\nDue on Receipt', default: 'Net 30 Days' },
        { fieldname: 'remarks', label: 'Remarks / Notes', fieldtype: 'Small Text' }
      ];
    }

    const all = schema?.fields?.filter(
      f =>
        f.label &&
        !f.read_only &&
        !['Read Only', 'HTML', 'Table', 'Button', 'Attach Image', 'Attach'].includes(f.fieldtype)
    ) || fallbackFields(target);

    const required = all.filter(f => f.reqd);

    return [...required, ...all.filter(f => !required.includes(f))].slice(0, 12);
  }, [schema, target, title]);

  const columns = useMemo(() => viewFields(target, schema), [target, schema]);

  const [rows, setRows] = useState<Record<string, unknown>[]>(
    () => readRecords(target, schema, moduleKey)
  );

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All statuses');
  const [sort, setSort] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { user } = useAuth();
  const canApprove = canPerformAction(user?.roles, 'APPROVE', moduleKey);
  const canDelete = canPerformAction(user?.roles, 'DELETE', moduleKey);

  const isAssets = target === 'Asset';
  const isInvoices = target === 'Sales Invoice' || target === 'Purchase Invoice' || title === 'Credit Note' || title === 'Debit Note';

  // Load real Assets from the Python backend.
  useEffect(() => {
    if (!isAssets) return;

    let cancelled = false;

    async function loadAssets() {
      try {
        const response = await fetch(ASSETS_API);

        if (!response.ok) {
          throw new Error('Unable to load assets');
        }

        const assets: ApiAsset[] = await response.json();

        if (!cancelled) {
          setRows(assets.map(mapApiAsset));
        }
      } catch {
        if (!cancelled) {
          notify('Unable to load assets. Check that the backend is running.');
        }
      }
    }

    void loadAssets();

    return () => {
      cancelled = true;
    };
  }, [isAssets]);

  // Load real Invoices from the Python backend.
  useEffect(() => {
    if (!isInvoices) return;

    let cancelled = false;

    async function loadInvoices() {
      try {
        let typeParam = 'Sales Invoice';
        if (title === 'Credit Note') typeParam = 'Credit Note';
        else if (title === 'Debit Note') typeParam = 'Debit Note';
        else if (target === 'Purchase Invoice') typeParam = 'Purchase Invoice';

        const response = await fetch(`${INVOICES_API}/?invoice_type=${encodeURIComponent(typeParam)}`);

        if (!response.ok) {
          throw new Error('Unable to load invoices');
        }

        const invs: ApiInvoice[] = await response.json();

        if (!cancelled) {
          setRows(invs.map(mapApiInvoice));
        }
      } catch {
        if (!cancelled) {
          notify('Unable to load invoices. Check that the backend is running.');
        }
      }
    }

    void loadInvoices();

    function handleExternalUpdate() {
      void loadInvoices();
    }
    window.addEventListener('arg-erp-invoices-updated', handleExternalUpdate);

    return () => {
      cancelled = true;
      window.removeEventListener('arg-erp-invoices-updated', handleExternalUpdate);
    };
  }, [isInvoices, target, title]);

  const statuses = [
    'All statuses',
    ...Array.from(new Set(rows.map(r => String(r.status || 'Active'))))
  ];

  const filtered = useMemo(
    () =>
      rows
        .filter(r => {
          const q = (search + ' ' + globalQuery).toLowerCase();

          const hay = columns
            .map(c => String(r[c.fieldname] ?? ''))
            .join(' ')
            .toLowerCase();

          return (
            (!q.trim() || hay.includes(q.trim())) &&
            (status === 'All statuses' || String(r.status || 'Active') === status)
          );
        })
        .sort((a, b) =>
          sort
            ? String(b[columns[0]?.fieldname] || '').localeCompare(
                String(a[columns[0]?.fieldname] || '')
              )
            : 0
        ),
    [rows, search, globalQuery, status, sort, columns]
  );

  const pages = Math.max(1, Math.ceil(filtered.length / 7));
  const visible = filtered.slice((page - 1) * 7, page * 7);

  const pageBase =
    '/' +
    (moduleKey === 'financial_reports' ? 'accounts' : moduleKey) +
    '/' +
    slug(title);

  function persist(next: Record<string, unknown>[]) {
    setRows(next);

    if (!isAssets) {
      writeRecords(target, next, moduleKey);
    }
  }

  async function refreshList() {
    if (isAssets) {
      try {
        const response = await fetch(ASSETS_API);

        if (!response.ok) {
          throw new Error('Unable to refresh assets');
        }

        const assets: ApiAsset[] = await response.json();

        setRows(assets.map(mapApiAsset));
        notify('Assets refreshed from the backend');
      } catch {
        notify('Could not refresh assets. Check the backend connection.');
      }

      return;
    }

    if (isInvoices) {
      try {
        let typeParam = 'Sales Invoice';
        if (title === 'Credit Note') typeParam = 'Credit Note';
        else if (title === 'Debit Note') typeParam = 'Debit Note';
        else if (target === 'Purchase Invoice') typeParam = 'Purchase Invoice';

        const response = await fetch(`${INVOICES_API}/?invoice_type=${encodeURIComponent(typeParam)}`);
        if (response.ok) {
          const invs: ApiInvoice[] = await response.json();
          setRows(invs.map(mapApiInvoice));
          notify('Invoices refreshed from the backend');
        }
      } catch {
        notify('Could not refresh invoices');
      }
      return;
    }

    const next = readRecords(target, schema, moduleKey);
    setRows(next);
    notify(`${target} list refreshed`);
  }

  function openCreate() {
    setForm({
      ...Object.fromEntries(
        formFields.map(f => [
          f.fieldname,
          f.default === 'Today'
            ? '2026-10-28'
            : f.default === 'Now'
              ? '10:00'
              : f.fieldtype === 'Check'
                ? false
                : ''
        ])
      ),
      ...(moduleKey === 'arg_projects' ? { customer: 'QARC' } : {})
    });

    setErrors({});
    setShowForm(true);
  }

  async function createRow() {
    const next: Record<string, string> = {};
    const validation: Record<string, string> = {};

    for (const f of formFields) {
      const val = form[f.fieldname];

      if (f.reqd && !String(val ?? '').trim()) {
        validation[f.fieldname] = `${f.label || f.fieldname} is required`;
      } else if (
        f.fieldtype === 'Email' &&
        val &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val))
      ) {
        validation[f.fieldname] = 'Enter a valid email address';
      }

      next[f.fieldname] = String(val ?? '');
    }

    if (Object.keys(validation).length) {
      setErrors(validation);
      notify('Check the highlighted required fields');
      return;
    }

    // Create Invoices through FastAPI.
    if (isInvoices) {
      try {
        let typeVal = 'Sales Invoice';
        if (title === 'Credit Note') typeVal = 'Credit Note';
        else if (title === 'Debit Note') typeVal = 'Debit Note';
        else if (target === 'Purchase Invoice') typeVal = 'Purchase Invoice';

        const partyVal = String(form.party_name || form.customer || form.supplier || form.party || '').trim();
        if (!partyVal) {
          notify('Please enter a Customer or Supplier party name');
          return;
        }

        const response = await fetch(INVOICES_API + '/', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            invoice_type: typeVal,
            party_name: partyVal,
            posting_date: form.posting_date || null,
            due_date: form.due_date || null,
            net_total: Number(form.net_total || form.grand_total || form.amount || 0),
            status: String(form.status || 'Draft'),
            payment_terms: String(form.payment_terms || 'Net 30 Days'),
            remarks: String(form.remarks || '')
          })
        });

        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          throw new Error(error.detail || 'Could not create invoice');
        }

        const created: ApiInvoice = await response.json();
        setRows(current => [mapApiInvoice(created), ...current]);
        setShowForm(false);
        setPage(1);
        setForm({});
        notify(`Invoice ${created.invoice_number} created successfully`);
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Could not create invoice');
      }
      return;
    }

    // Create Assets through FastAPI.
    if (isAssets) {
      try {
        const response = await fetch(ASSETS_API + '/', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            asset_name: String(form.asset_name ?? '').trim(),
            asset_category: String(form.asset_category ?? '').trim(),
            location: String(form.location ?? '').trim(),
            available_for_use_date: form.available_for_use_date || null,
            gross_purchase_amount: Number(form.gross_purchase_amount ?? 0),
            salvage_value: Number(form.salvage_value ?? 0),
            depreciation_method: String(form.depreciation_method || 'Straight Line'),
            total_number_of_depreciations: Number(form.total_number_of_depreciations || 5),
            custodian: String(form.custodian || 'Tariq Mahmood'),
            status: String(form.status || 'Draft')
          })
        });

        if (!response.ok) {
          const error = await response.json().catch(() => ({}));

          const detail = Array.isArray(error.detail)
            ? error.detail.map((item: { msg?: string }) => item.msg).join(', ')
            : error.detail;

          throw new Error(detail || 'Could not create asset');
        }

        const created: ApiAsset = await response.json();

        setRows(current => [mapApiAsset(created), ...current]);
        setShowForm(false);
        setPage(1);
        setForm({});
        notify(`Asset ${created.asset_code} created successfully`);
      } catch (error) {
        notify(
          error instanceof Error
            ? error.message
            : 'Could not create asset'
        );
      }

      return;
    }

    // Existing local creation for all other modules.
    const code = `${prefixFor(target)}-2026-${String(419 + rows.length).padStart(4, '0')}`;

    const created = {
      ...seedRecords(target, schema, 1)[0],
      ...form,
      ...next,
      name: code,
      status: 'Draft',
      ...(moduleKey === 'arg_projects' ? { customer: 'QARC' } : {})
    };

    persist([created, ...rows]);
    setShowForm(false);
    setPage(1);
    notify(`${target} draft saved locally`);
  }

  async function bulk(action: string) {
    if (!selected.length) return;

    if (isAssets) {
      try {
        const selectedRecords = rows.filter(r =>
          selected.includes(String(r.name))
        );

        await Promise.all(
          selectedRecords.map(async record => {
            const response = await fetch(
              `${ASSETS_API}/${Number(record.id)}`,
              {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({ status: action })
              }
            );

            if (!response.ok) {
              throw new Error('Could not update selected assets');
            }

            return response.json();
          })
        );

        await refreshList();
        setSelected([]);
        notify(`${selected.length} assets marked ${action.toLowerCase()}`);
      } catch {
        notify('Some assets could not be updated');
      }

      return;
    }

    const next = rows.map(r =>
      selected.includes(String(r.name))
        ? { ...r, status: action }
        : r
    );

    persist(next);
    setSelected([]);
    notify(`${selected.length} ${target} records marked ${action.toLowerCase()}`);
  }

  function toggle(name: string) {
    setSelected(s =>
      s.includes(name)
        ? s.filter(x => x !== name)
        : [...s, name]
    );
  }

  async function deleteSelected() {
    if (isInvoices) {
      try {
        const selectedRecords = rows.filter(r => selected.includes(String(r.name)));
        await Promise.all(
          selectedRecords.map(async record => {
            const response = await fetch(`${INVOICES_API}/${Number(record.id)}`, { method: 'DELETE' });
            if (!response.ok) throw new Error('Could not delete invoice');
          })
        );
        setRows(current => current.filter(r => !selected.includes(String(r.name))));
        setSelected([]);
        setConfirmDelete(false);
        notify('Selected invoices deleted successfully');
      } catch {
        notify('Could not delete all selected invoices');
      }
      return;
    }

    if (isAssets) {
      try {
        const selectedRecords = rows.filter(r =>
          selected.includes(String(r.name))
        );

        await Promise.all(
          selectedRecords.map(async record => {
            const response = await fetch(
              `${ASSETS_API}/${Number(record.id)}`,
              { method: 'DELETE' }
            );

            if (!response.ok) {
              throw new Error('Could not delete selected assets');
            }
          })
        );

        setRows(current =>
          current.filter(r => !selected.includes(String(r.name)))
        );

        setSelected([]);
        setConfirmDelete(false);
        notify('Selected assets deleted successfully');
      } catch {
        notify('Could not delete all selected assets');
      }

      return;
    }

    persist(
      rows.filter(r => !selected.includes(String(r.name)))
    );

    setSelected([]);
    setConfirmDelete(false);
    notify('Selected mock records deleted');
  }

  const badge = target === 'Report'
    ? 'Report'
    : kind === 'Page'
      ? 'Workflow'
      : 'DocType';

  return (
    <div className="domainWorkspace">
      <div className="domainSummary card">
        <div className="domainGlyph">
          {kind === 'Report' ? (
            <BarChart3 size={19} />
          ) : kind === 'Page' ? (
            <Activity size={19} />
          ) : (
            <Package size={19} />
          )}
        </div>

        <div className="domainSummaryText">
          <span>
            {moduleTitle} <i>·</i> {badge} {schema?.module ? `· ${schema.module}` : ''}
          </span>

          <h2>{title}</h2>

          <p>
            {kind === 'Report'
              ? `${schema?.report_type || 'Report'}${schema?.ref_doctype ? ` based on ${schema.ref_doctype}` : ''} · mock data only`
              : kind === 'Page'
                ? `Interactive ${title.toLowerCase()} workflow · local preview`
                : isAssets
                  ? 'Live asset records connected to the ARG ERP backend'
                  : schema
                    ? `${schema.name} · ${schema.fields?.length || 0} fields from ERPNext schema`
                    : `${title} records in the ${moduleTitle} workspace`}
          </p>
        </div>

        {kind !== 'Page' && (
          <div className="domainActions">
            <button
              className="button secondary"
              onClick={() => saveCsv(target, filtered, columns, notify)}
            >
              <Download size={15} /> Export
            </button>

            <button className="button primary" onClick={openCreate}>
              <Plus size={16} /> New {title}
            </button>
          </div>
        )}
      </div>

      {kind === 'Report' ? (
        <ReportControls
          target={target}
          scope={moduleKey}
          schema={schema}
          rows={filtered}
          columns={columns}
          notify={notify}
        />
      ) : kind === 'Page' ? (
        <WorkflowWorkspace
          title={title}
          target={target}
          moduleKey={moduleKey}
          notify={notify}
        />
      ) : null}

      <div className="domainMetrics">
        <div className="card">
          <small>{kind === 'Report' ? 'Rows in report' : 'Records in view'}</small>
          <b>{filtered.length}</b>
          <span>{isAssets ? 'Live records from database' : 'From local sample set'}</span>
        </div>

        <div className="card">
          <small>{status === 'All statuses' ? 'Open / active' : status}</small>
          <b>
            {rows.filter(
              r =>
                String(r.status || 'Active') !== 'Paid' &&
                String(r.status || 'Active') !== 'Closed'
            ).length}
          </b>
          <span>Current {moduleTitle.toLowerCase()} items</span>
        </div>

        <div className="card">
          <small>Value in view</small>
          <b>
            {formatAmount(
              filtered.reduce(
                (a, r) =>
                  a +
                  Number(
                    r.amount ||
                    r.grand_total ||
                    r.opportunity_amount ||
                    r.paid_amount ||
                    r.standard_rate ||
                    r.gross_purchase_amount ||
                    0
                  ),
                0
              )
            )}
          </b>
          <span>{isAssets ? 'Gross purchase value' : `${target} sample values`}</span>
        </div>

        <div className="card">
          <small>Source definition</small>
          <b>
            {schema?.kind === 'Report'
              ? schema.ref_doctype || 'Report filters'
              : `${schema?.fields?.length || 0} fields`}
          </b>
          <span>{isAssets ? 'Python FastAPI database' : 'Read from ERPNext metadata'}</span>
        </div>
      </div>

      {kind !== 'Page' && (
        <section className="card domainList">
          <div className="domainListHead">
            <div>
              <h3>{kind === 'Report' ? `${title} results` : `${title} list`}</h3>
              <p>
                {schema?.kind === 'Report'
                  ? `Filters and columns follow the ${schema.ref_doctype || 'report'} definition.`
                  : isAssets
                    ? 'Search and manage assets stored in the ARG ERP database.'
                    : 'Search and manage mock records; changes stay in this browser.'}
              </p>
            </div>

            <button
              className="iconButton"
              title={isAssets ? 'Refresh assets from backend' : 'Refresh mock data'}
              onClick={refreshList}
            >
              <Activity size={16} />
            </button>
          </div>

          <div className="domainTools">
            <label className="tableSearch">
              <Search size={16} />
              <input
                placeholder={`Search ${title.toLowerCase()}…`}
                value={search}
                onChange={e => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </label>

            <select
              value={status}
              onChange={e => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              {statuses.map(s => (
                <option key={s}>{s}</option>
              ))}
            </select>

            <button className="button secondary" onClick={() => setSort(!sort)}>
              <Filter size={15} />
              {sort ? 'Name A–Z' : 'Sort records'}
            </button>

            {selected.length > 0 && (
              <>
                {canApprove && (
                  <button
                    className="button secondary"
                    onClick={() => bulk('Reviewed')}
                  >
                    <Check size={15} /> Mark reviewed ({selected.length})
                  </button>
                )}

                {canDelete && (
                  <button
                    className="iconButton"
                    onClick={() => setConfirmDelete(true)}
                    title="Delete selected"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </>
            )}
          </div>

          <div className="tableScroll">
            <table className="domainTable">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select page"
                      checked={
                        visible.length > 0 &&
                        visible.every(r => selected.includes(String(r.name)))
                      }
                      onChange={e =>
                        setSelected(
                          e.target.checked
                            ? Array.from(
                                new Set([
                                  ...selected,
                                  ...visible.map(r => String(r.name))
                                ])
                              )
                            : selected.filter(
                                x => !visible.some(r => String(r.name) === x)
                              )
                        )
                      }
                    />
                  </th>

                  {columns.map(f => (
                    <th key={f.fieldname}>{f.label || f.fieldname}</th>
                  ))}

                  <th>STATUS</th>
                  <th />
                </tr>
              </thead>

              <tbody>
                {visible.map((r, i) => (
                  <tr
                    key={String(r.name || i)}
                    onClick={() =>
                      onNavigate(
                        `${pageBase}/${encodeURIComponent(String(r.name))}`
                      )
                    }
                  >
                    <td onClick={e => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${r.name}`}
                        checked={selected.includes(String(r.name))}
                        onChange={() => toggle(String(r.name))}
                      />
                    </td>

                    {columns.map((f, j) => (
                      <td key={f.fieldname}>
                        {j === 0 ? (
                          <button
                            className="recordId"
                            onClick={e => {
                              e.stopPropagation();
                              onNavigate(
                                `${pageBase}/${encodeURIComponent(String(r.name))}`
                              );
                            }}
                          >
                            {displayValue(r, f)}
                          </button>
                        ) : (
                          displayValue(r, f)
                        )}
                      </td>
                    ))}

                    <td>
                      <StatusBadge value={String(r.status || 'Active')} />
                    </td>

                    <td>
                      <button
                        className="iconButton"
                        onClick={e => {
                          e.stopPropagation();
                          onNavigate(
                            `${pageBase}/${encodeURIComponent(String(r.name))}`
                          );
                        }}
                      >
                        <MoreHorizontal size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {visible.length === 0 && (
              <div className="noRows">
                <Search size={20} />
                <b>No {title.toLowerCase()} match your filters</b>
                <span>Change the search or status filter to see more rows.</span>
              </div>
            )}
          </div>

          <div className="domainPagination">
            <span>
              Showing {filtered.length ? (page - 1) * 7 + 1 : 0}–
              {Math.min(page * 7, filtered.length)} of {filtered.length}
            </span>

            <div>
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                &lt;
              </button>
              <b>{page}</b>
              <span>of {pages}</span>
              <button disabled={page === pages} onClick={() => setPage(page + 1)}>
                &gt;
              </button>
            </div>

            <button
              className="textButton"
              onClick={() => notify('Showing 7 rows per page')}
            >
              7 / page <ChevronDown size={13} />
            </button>
          </div>
        </section>
      )}

      {showForm && (
        <div className="modalShade" onClick={() => setShowForm(false)}>
          <section
            className="modal domainForm"
            onClick={e => e.stopPropagation()}
          >
            <header>
              <div>
                <span className="modalIcon">
                  <FilePlus2 size={19} />
                </span>

                <div>
                  <h2>New {title}</h2>
                  <p>
                    {isAssets
                      ? 'Enter asset details. The record will be saved to the ARG ERP database.'
                      : isInvoices ? 'Enter invoice details. The record will be saved to the ARG ERP database.' : 'Fields follow the current ERPNext DocType schema. Saved to local mock data.'}
                  </p>
                </div>
              </div>

              <button
                className="iconButton"
                onClick={() => setShowForm(false)}
              >
                <X size={18} />
              </button>
            </header>

            <div className="schemaFields">
              {formFields.map((f, i) => (
                <label
                  className={
                    'fieldLabel ' + (f.fieldtype === 'Check' ? 'checkField' : '')
                  }
                  key={f.fieldname}
                >
                  {f.label || f.fieldname}
                  {f.reqd ? <span> *</span> : null}

                  <FieldControl
                    field={f}
                    value={form[f.fieldname]}
                    onChange={v => setForm({ ...form, [f.fieldname]: v })}
                  />

                  {errors[f.fieldname] && (
                    <small className="fieldError">{errors[f.fieldname]}</small>
                  )}

                  {f.description && i < 2 && (
                    <small className="fieldHint">{f.description}</small>
                  )}
                </label>
              ))}
            </div>

            <div className="modalActions">
              <button
                className="button secondary"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>

              <button className="button primary" onClick={createRow}>
                <Check size={15} /> Save as draft
              </button>
            </div>
          </section>
        </div>
      )}

      {confirmDelete && (
        <div className="modalShade" onClick={() => setConfirmDelete(false)}>
          <section
            className="modal confirmModal"
            onClick={e => e.stopPropagation()}
          >
            <h2>Delete {selected.length} {isAssets ? 'assets' : 'mock records'}?</h2>

            <p>
              {isAssets
                ? 'This permanently deletes the selected assets from the ARG ERP database.'
                : "This removes the selected rows from this browser's local preview data."}
            </p>

            <div className="modalActions">
              <button
                className="button secondary"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>

              <button className="button danger" onClick={deleteSelected}>
                <Trash2 size={15} /> Delete records
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}


function ReportControls({target,scope,schema,rows,columns,notify}:{target:string;scope:string;schema?:ScreenSchema;rows:Record<string,unknown>[];columns:FieldSchema[];notify:(message:string)=>void}){const [from,setFrom]=useState('2026-07-01');const [to,setTo]=useState('2027-06-30');const [group,setGroup]=useState('Monthly');const [company,setCompany]=useState('Al-Rahim Group of Companies');const source=readRecords(schema?.ref_doctype||target,schema,scope);const data=source.length?source:rows;return <section className="card reportFilterPanel"><div className="reportFilterHeading"><div><span className="filterTag"><BarChart3 size={13}/>{schema?.report_type||'ERPNext report'}{schema?.roles?.length?` · ${schema.roles.length} source roles`:''}</span><h3>Report filters</h3><p>Set a period and grouping. Results and chart update locally from the mock records.</p></div><button className="button secondary" onClick={()=>{setFrom('2026-07-01');setTo('2027-06-30');setGroup('Monthly');setCompany('Al-Rahim Group of Companies');notify('Report filters reset')}}>Reset filters</button></div><div className="reportControls"><label>Company<select value={company} onChange={e=>setCompany(e.target.value)}><option>Al-Rahim Group of Companies</option><option>Export Division</option></select></label><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><label>Periodicity<select value={group} onChange={e=>setGroup(e.target.value)}><option>Monthly</option><option>Quarterly</option><option>Weekly</option></select></label><button className="button primary" onClick={()=>notify(`${target} regenerated for ${company}`)}><Activity size={15}/> Run report</button></div><div className="reportResults"><div><h3>{target}</h3><p>{schema?.ref_doctype?`Reference: ${schema.ref_doctype} · `:''}{from} through {to} · {group.toLowerCase()}</p></div><div className="reportTotals"><span>{data.length} rows</span><b>{target==='Project Summary'?'Not provided':formatAmount(data.reduce((sum,r:any)=>sum+Number(r.amount||r.grand_total||r.opportunity_amount||r.paid_amount||r.standard_rate||0),0))}</b><small>{target==='Project Summary'?'No project values entered':'Mock total'}</small></div></div>{target==='Project Summary'?<div className="projectReportEmpty">Project dates, budgets, and progress will appear here after those details are added to the register.</div>:<div className="reportMiniChart">{data.slice(0,12).map((r:any,i)=>{const n=Number(r.amount||r.grand_total||r.opportunity_amount||r.paid_amount||r.standard_rate||AMOUNTS[i%10]);return <div key={String(r.name||i)} title={`${r.name}: ${formatAmount(n)}`}><i style={{height:`${Math.min(95,22+n/30000)}%`}}/><small>{['Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun'][i%12]}</small></div>})}</div>}</section>}

function WorkflowWorkspace({title,target,moduleKey,notify}:{title:string;target:string;moduleKey:string;notify:(message:string)=>void}){const [step,setStep]=useState(0);const [units,setUnits]=useState(3);const [cart,setCart]=useState<string[]>([]);if(moduleKey==='banking')return <BankingWorkflow title={title} target={target} notify={notify}/>;const isPos=title==='POS';const isShop=title==='Shop Floor';const isFunnel=title==='Sales Funnel';const cards=isFunnel?[['New',28],['Qualified',16],['Proposal',9],['Won',5]]:isShop?[['Ready',4],['In progress',7],['Blocked',2],['Quality check',3]]:[['Draft',12],['Awaiting action',8],['Completed today',19],['Needs review',3]];const items=['Combed Cotton 30s','Dyed Poplin Fabric','Finished Shirt · Navy','Packaging carton'];return <section className="card workflowPanel"><div className="workflowHead"><span className="filterTag"><Activity size={14}/>{moduleKey==='manufacturing'?'Production workflow':moduleKey==='crm'?'Pipeline workflow':moduleKey==='selling'?'Point of sale':'ERPNext page workflow'}</span><h3>{title}</h3><p>{isPos?'Build a local sales cart and simulate a mock checkout.':isShop?'Start, pause, and complete the sample shop-floor jobs.':isFunnel?'Move sample prospects through actual sales stages.':`A task workspace for ${title} with local preview state.`}</p></div>{isPos?<div className="posWorkspace"><div className="posCatalog"><h4>Quick add items</h4>{items.map((x,i)=><button key={x} onClick={()=>setCart([...cart,x])}><Package size={17}/><span><b>{x}</b><small>{formatAmount(12500+i*6400)} · In stock</small></span><Plus size={15}/></button>)}</div><div className="posCart"><h4>Current cart <span>{cart.length} items</span></h4>{cart.map((x,i)=><div key={i}><span>{x}</span><b>{formatAmount(12500+i*6400)}</b><button onClick={()=>setCart(cart.filter((_,j)=>j!==i))}><X size={14}/></button></div>)}<footer><span>Total</span><b>{formatAmount(cart.reduce((a,_,i)=>a+12500+i*6400,0))}</b></footer><button className="button primary" disabled={!cart.length} onClick={()=>{setCart([]);notify('Mock POS invoice saved as a draft')}}>Complete mock checkout</button></div></div>:<><div className="workflowStats">{cards.map(([label,num])=><button className={'workflowStat '+(step===cards.findIndex(c=>c[0]===label)?'chosen':'')} key={String(label)} onClick={()=>setStep(cards.findIndex(c=>c[0]===label))}><small>{label}</small><b>{num}</b></button>)}</div><div className="workflowItems">{items.slice(0,3).map((name,i)=><article key={name}><span className="workflowItemIcon">{isShop?<Factory size={17}/>:isFunnel?<Target size={17}/>:<ClipboardCheck size={17}/>}</span><div><b>{isShop?`WO-2026-0${56+i} · ${name}`:isFunnel?`${name} · ${PEOPLE[i]}`:`${target}-${String(214-i).padStart(3,'0')} · ${name}`}</b><small>{isShop?`${[1200,860,2400][i]} units · ${['Loom line 2','Knitting line 1','Finishing line'][i]}`:isFunnel?`Expected value ${formatAmount(AMOUNTS[i])} · close ${['04 Nov','12 Nov','28 Nov'][i]}`:`Assigned to ${PEOPLE[i]} · updated ${i+1}h ago`}</small></div><button className="button secondary" onClick={()=>notify(isShop?`Work order ${['started','paused','completed'][step%3]}`:isFunnel?'Opportunity moved to '+cards[(step+1)%cards.length][0]:'Workflow step updated')}>{isShop?['Start','Pause','Complete'][step%3]:isFunnel?'Move stage':'Update'}</button></article>)}</div>{isFunnel&&<button className="textButton" onClick={()=>setStep((step+1)%cards.length)}>Advance pipeline stage <ArrowRight size={15}/></button>}</>}</section>}


export function DomainDetail({
  target,
  scope,
  title,
  recordId,
  schema,
  tab,
  setTab,
  notify,
  onBack
}: {
  target: string;
  scope?: string;
  title: string;
  recordId: string;
  schema?: ScreenSchema;
  tab: string;
  setTab: (tab: string) => void;
  notify: (message: string) => void;
  onBack: () => void;
}) {
  const fields =
    schema?.fields?.filter(
      f =>
        f.label &&
        !f.hidden &&
        !['HTML', 'Table', 'Button', 'Attach', 'Attach Image'].includes(f.fieldtype)
    ) || fallbackFields(target);

  const isAssets = target === 'Asset';
  const isInvoices = target === 'Sales Invoice' || target === 'Purchase Invoice' || title === 'Credit Note' || title === 'Debit Note';

  const [data, setData] = useState(() =>
    readRecords(target, schema, scope)
  );

  const [editing, setEditing] = useState(false);

  const [form, setForm] = useState<Record<string, unknown>>(
    () =>
      data.find(r => String(r.name) === recordId) ||
      { ...seedRecords(target, schema, 1)[0], name: recordId }
  );

  const [confirmDelete, setConfirmDelete] = useState(false);
  const { user } = useAuth();
  const canApprove = canPerformAction(user?.roles, 'APPROVE', scope);
  const canDelete = canPerformAction(user?.roles, 'DELETE', scope);

  // Load the selected Asset from the Python backend.
  useEffect(() => {
    if (!isAssets) return;

    let cancelled = false;

    async function loadAsset() {
      try {
        const response = await fetch(ASSETS_API);

        if (!response.ok) {
          throw new Error('Could not load assets');
        }

        const assets: ApiAsset[] = await response.json();

        const mappedAssets = assets.map(mapApiAsset);

        const selectedAsset = mappedAssets.find(
          asset => String(asset.name) === recordId
        );

        if (!selectedAsset) {
          throw new Error(`Asset ${recordId} was not found`);
        }

        if (!cancelled) {
          setData(mappedAssets);
          setForm(selectedAsset);
        }
      } catch (error) {
        if (!cancelled) {
          notify(
            error instanceof Error
              ? error.message
              : 'Unable to load asset details'
          );
        }
      }
    }

    void loadAsset();

    return () => {
      cancelled = true;
    };
  }, [isAssets, recordId]);

  // Load the selected Invoice from the Python backend.
  useEffect(() => {
    if (!isInvoices) return;

    let cancelled = false;

    async function loadInvoice() {
      try {
        const response = await fetch(`${INVOICES_API}/`);
        if (!response.ok) throw new Error('Could not load invoices');
        const invs: ApiInvoice[] = await response.json();
        const found = invs.find(i => i.invoice_number === recordId || String(i.id) === recordId);
        if (found && !cancelled) {
          setForm(mapApiInvoice(found));
        }
      } catch {
        // Fallback
      }
    }

    void loadInvoice();

    return () => {
      cancelled = true;
    };
  }, [isInvoices, recordId]);

  const tabs = Array.from(
    new Set([
      'Overview',
      ...(schema?.tabs || [])
        .filter(name => !['Overview', 'Activity', 'Related'].includes(name))
        .slice(0, 4),
      'Activity',
      'Related'
    ])
  );

  const status = String(form.status || 'Active');

  async function updateStatus() {
    const next =
      status === 'Paid'
        ? 'Submitted'
        : target === 'Issue'
          ? 'Resolved'
          : target === 'Work Order'
            ? 'In Process'
            : target === 'Quality Inspection'
              ? 'Accepted'
              : 'Submitted';

    const updated: Record<string, unknown> = {
      ...form,
      status: next
    };

    // Save Asset status through FastAPI.
    if (isAssets) {
      try {
        const response = await fetch(
          `${ASSETS_API}/${Number(form.id)}`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              status: next
            })
          }
        );

        if (!response.ok) {
          const error = await response.json().catch(() => ({}));

          throw new Error(
            typeof error.detail === 'string'
              ? error.detail
              : 'Could not update asset status'
          );
        }

        const savedAsset: ApiAsset = await response.json();
        const mappedAsset = mapApiAsset(savedAsset);

        setForm(mappedAsset);

        setData(current =>
          current.map(r =>
            String(r.name) === recordId ? mappedAsset : r
          )
        );

        notify(`Asset status updated to ${next}`);
      } catch (error) {
        notify(
          error instanceof Error
            ? error.message
            : 'Could not update asset status'
        );
      }

      return;
    }

    // Existing local status update for other modules.
    setForm(updated);

    const rows = data.map(r =>
      String(r.name) === recordId ? updated : r
    );

    if (!rows.some(r => String(r.name) === recordId)) {
      rows.unshift(updated);
    }

    setData(rows);
    writeRecords(target, rows, scope);

    notify(`${target} status changed to ${next}`);
  }

  async function saveEdit() {
    // Save Asset edits through FastAPI.
    if (isAssets) {
      try {
        const response = await fetch(
          `${ASSETS_API}/${Number(form.id)}`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              asset_name: String(form.asset_name ?? '').trim(),
              asset_category: String(form.asset_category ?? '').trim(),
              location: String(form.location ?? '').trim(),
              available_for_use_date: form.available_for_use_date || null,
              gross_purchase_amount: Number(form.gross_purchase_amount ?? 0),
              salvage_value: Number(form.salvage_value ?? 0),
              depreciation_method: String(form.depreciation_method || 'Straight Line'),
              total_number_of_depreciations: Number(form.total_number_of_depreciations || 5),
              custodian: String(form.custodian || 'Tariq Mahmood'),
              status: String(form.status || 'Draft')
            })
          }
        );

        if (!response.ok) {
          const error = await response.json().catch(() => ({}));

          const detail = Array.isArray(error.detail)
            ? error.detail
                .map((item: { msg?: string }) => item.msg)
                .join(', ')
            : error.detail;

          throw new Error(detail || 'Could not save asset changes');
        }

        const savedAsset: ApiAsset = await response.json();
        const mappedAsset = mapApiAsset(savedAsset);

        setForm(mappedAsset);

        setData(current =>
          current.map(r =>
            String(r.name) === recordId ? mappedAsset : r
          )
        );

        setEditing(false);

        notify('Asset changes saved successfully');
      } catch (error) {
        notify(
          error instanceof Error
            ? error.message
            : 'Could not save asset changes'
        );
      }

      return;
    }

    // Existing local save for all other modules.
    const rows = data.map(r =>
      String(r.name) === recordId ? form : r
    );

    if (!rows.some(r => String(r.name) === recordId)) {
      rows.unshift(form);
    }

    writeRecords(target, rows, scope);
    setData(rows);
    setEditing(false);

    notify(`${target} changes saved locally`);
  }

  async function triggerInvoiceAction(action: string) {
    if (!form.id) return;
    try {
      let url = `${INVOICES_API}/${Number(form.id)}`;
      let options: RequestInit = {};

      if (action === 'submit') {
        url += '/submit';
        options = { method: 'POST' };
      } else if (action === 'pay') {
        url += '/pay';
        options = { method: 'POST' };
      } else if (action === 'cancel') {
        url += '/cancel';
        options = { method: 'POST' };
      }

      const res = await fetch(url, options);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Invoice action failed');
      }

      const updatedInv: ApiInvoice = await res.json();
      const mapped = mapApiInvoice(updatedInv);
      setForm(mapped);
      setData(cur => cur.map(r => String(r.name) === recordId ? mapped : r));
      notify(`Invoice ${action === 'pay' ? 'payment recorded' : action + 'ted'} successfully`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed');
    }
  }

  async function triggerAssetAction(action: string) {
    if (!form.id) return;
    try {
      let url = `${ASSETS_API}/${Number(form.id)}`;
      let options: RequestInit = {};
      if (action === 'capitalize') {
        url += '/capitalize';
        options = { method: 'POST' };
      } else if (action === 'depreciate') {
        url += '/depreciate';
        options = { method: 'POST' };
      } else if (action === 'scrap') {
        url += '/scrap';
        options = { method: 'POST' };
      } else if (action === 'maintenance') {
        options = {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'Under Maintenance' })
        };
      } else if (action === 'maintenance-complete') {
        options = {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'Capitalized / In Use' })
        };
      }
      const res = await fetch(url, options);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Action failed');
      }
      const updatedAsset: ApiAsset = await res.json();
      const mapped = mapApiAsset(updatedAsset);
      setForm(mapped);
      setData(cur => cur.map(r => String(r.name) === recordId ? mapped : r));
      notify(`Asset ${action.replace('-', ' ')} successful`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed');
    }
  }

  const invoiceDetailFields: FieldSchema[] = [
    { fieldname: 'invoice_number', label: 'Invoice Number', fieldtype: 'Data', read_only: 1 },
    { fieldname: 'party_name', label: (target === 'Purchase Invoice' || title === 'Debit Note') ? 'Supplier / Vendor Name' : 'Customer / Client Name', fieldtype: 'Data' },
    { fieldname: 'invoice_type', label: 'Invoice Type', fieldtype: 'Data', read_only: 1 },
    { fieldname: 'status', label: 'Status', fieldtype: 'Select', read_only: 1 },
    { fieldname: 'posting_date', label: 'Posting Date', fieldtype: 'Date' },
    { fieldname: 'due_date', label: 'Payment Due Date', fieldtype: 'Date' },
    { fieldname: 'payment_terms', label: 'Payment Terms', fieldtype: 'Select' },
    { fieldname: 'net_total', label: 'Net Amount (PKR)', fieldtype: 'Currency' },
    { fieldname: 'tax_rate', label: 'Tax Rate (%)', fieldtype: 'Percent', read_only: 1 },
    { fieldname: 'tax_amount', label: '18% Sales Tax (GST)', fieldtype: 'Currency', read_only: 1 },
    { fieldname: 'grand_total', label: 'Grand Total (PKR)', fieldtype: 'Currency', read_only: 1 },
    { fieldname: 'paid_amount', label: 'Paid Amount (PKR)', fieldtype: 'Currency', read_only: 1 },
    { fieldname: 'outstanding_amount', label: 'Outstanding Balance (PKR)', fieldtype: 'Currency', read_only: 1 },
    { fieldname: 'company', label: 'Company', fieldtype: 'Data', read_only: 1 },
    { fieldname: 'remarks', label: 'Remarks / Notes', fieldtype: 'Small Text' }
  ];

  const detailFields = isInvoices
    ? invoiceDetailFields
    : fields.filter(f => f.fieldtype !== 'Check').slice(0, 18);

  return (
    <div className="domainDetail">
      <section className="card detailHero">
        <div>
          <button className="textButton" onClick={onBack}>
            <ArrowDownRight size={14} /> Back to {title} list
          </button>

          <div className="detailTitle">
            <span className="domainGlyph">
              <Package size={19} />
            </span>

            <div>
              <span>{schema?.module || 'ERPNext'} · {target}</span>

              <h2>{String(form.name || recordId)}</h2>

              <p>
                {String(
                  form.customer_name ||
                  form.supplier_name ||
                  form.customer ||
                  form.supplier ||
                  form.item_name ||
                  form.project_name ||
                  form.subject ||
                  form.party_name ||
                  form.asset_name ||
                  'Al-Rahim Group of Companies'
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="detailHeroActions">
          <StatusBadge value={status} />

          <button
            className="button secondary"
            onClick={() => setEditing(!editing)}
          >
            {editing ? 'Cancel' : 'Edit record'}
          </button>

          {isInvoices ? (
            <>
              {status === 'Draft' && (
                <button
                  className="button primary"
                  onClick={() => triggerInvoiceAction('submit')}
                >
                  <Check size={15} /> Submit Invoice
                </button>
              )}
              {(status === 'Unpaid' || status === 'Overdue') && (
                <button
                  className="button primary"
                  onClick={() => triggerInvoiceAction('pay')}
                >
                  <Check size={15} /> Record Payment (Mark Paid)
                </button>
              )}
              {status !== 'Cancelled' && status !== 'Paid' && (
                <button
                  className="button secondary danger"
                  onClick={() => triggerInvoiceAction('cancel')}
                >
                  <X size={15} /> Cancel Invoice
                </button>
              )}
            </>
          ) : isAssets ? (
            <>
              {status === 'Draft' && (
                <button
                  className="button primary"
                  onClick={() => triggerAssetAction('capitalize')}
                >
                  <Check size={15} /> Capitalize Asset
                </button>
              )}
              {status === 'Capitalized / In Use' && (
                <>
                  <button
                    className="button secondary"
                    onClick={() => triggerAssetAction('depreciate')}
                    title="Calculate and post annual depreciation"
                  >
                    <TrendingUp size={15} /> Post Depreciation
                  </button>
                  <button
                    className="button secondary"
                    onClick={() => triggerAssetAction('maintenance')}
                  >
                    <Clock3 size={15} /> Send to Maintenance
                  </button>
                  <button
                    className="button secondary danger"
                    onClick={() => triggerAssetAction('scrap')}
                  >
                    <Trash2 size={15} /> Scrap Asset
                  </button>
                </>
              )}
              {status === 'Under Maintenance' && (
                <button
                  className="button primary"
                  onClick={() => triggerAssetAction('maintenance-complete')}
                >
                  <Check size={15} /> Return to Service
                </button>
              )}
            </>
          ) : (
            <button className="button primary" onClick={updateStatus}>
              {target === 'Issue'
                ? 'Resolve issue'
                : target === 'Work Order'
                  ? 'Advance work order'
                  : status === 'Paid'
                    ? 'Reopen payment'
                    : 'Submit record'}
            </button>
          )}
        </div>
      </section>

      <div className="recordToolbar card">
        <div className="tabRow">
          {tabs.map(t => (
            <button
              className={tab === t ? 'tabActive' : ''}
              onClick={() => setTab(t)}
              key={t}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'Activity' ? (
        <section className="card activityPanel">
          <h3>Activity timeline</h3>

          {[
            ['Record created', '28 Oct 2026 · Ahmed Raza'],
            ['Status reviewed', `28 Oct 2026 · ${status}`],
            [
              'Party linked',
              String(
                form.customer_name ||
                form.supplier_name ||
                form.customer ||
                form.supplier ||
                'Al-Rahim Group of Companies'
              )
            ]
          ].map(([a, b]) => (
            <div className="timeline" key={a}>
              <i />
              <div>
                <b>{a}</b>
                <small>{b}</small>
              </div>
            </div>
          ))}
        </section>
      ) : tab === 'Related' ? (
        <div className="relatedCards">
          {(schema?.tabs || [
            'Transactions',
            'Communications',
            'Attachments'
          ]).map(x => (
            <button
              className="card relatedCard"
              key={x}
              onClick={() =>
                notify(`${x} related records opened`)
              }
            >
              <Activity size={17} />
              <b>{x}</b>
              <span>View linked {x.toLowerCase()}</span>
              <ArrowRight size={15} />
            </button>
          ))}
        </div>
      ) : (
        <section className="card detailFieldsPanel">
          <div className="cardHead">
            <div>
              <h3>{tab === 'Overview' ? 'Document details' : tab}</h3>
              <p>
                Field labels and types follow the ERPNext DocType definition.
              </p>
            </div>

            <span className="sourceTag">
              {fields.length} source fields
            </span>
          </div>

          <div className="detailFieldGrid">
            {detailFields.map(f => (
              <label
                className={
                  'detailField ' + (editing ? 'editing' : '')
                }
                key={f.fieldname}
              >
                <span>
                  {f.label || f.fieldname}
                  {f.reqd ? ' *' : ''}
                </span>

                {editing &&
                !f.read_only &&
                !(scope === 'arg_projects' && f.fieldname === 'customer') ? (
                  <FieldControl
                    field={f}
                    value={form[f.fieldname]}
                    onChange={v =>
                      setForm({
                        ...form,
                        [f.fieldname]: v
                      })
                    }
                  />
                ) : (
                  <b>{displayValue(form, f) || '—'}</b>
                )}
              </label>
            ))}
          </div>

          {editing && (
            <div className="detailSave">
              <button className="button primary" onClick={saveEdit}>
                <Check size={15} /> Save changes
              </button>
            </div>
          )}

          <div className="detailBottomActions">
            <button
              className="button secondary"
              onClick={() =>
                notify('Print preview prepared for ' + recordId)
              }
            >
              Print document
            </button>

            <button
              className="button secondary"
              onClick={() =>
                notify('Mock communication composer opened')
              }
            >
              Add comment
            </button>
          </div>
        </section>
      )}
    </div>
  );
}


function BankingWorkflow({title,target,notify}:{title:string;target:string;notify:(message:string)=>void}){const [tab,setTab]=useState('Unmatched');const [matched,setMatched]=useState<string[]>([]);const [loaded,setLoaded]=useState(false);const [imported,setImported]=useState(false);const lines=[['BT-2026-0142','28 Oct','Office supplies','ARG Stationers','42,600'],['BT-2026-0143','28 Oct','Customer payment · INV-0418','Nexa Retail Group','318,000'],['BT-2026-0144','27 Oct','Utility payment','Lahore Electric Supply','186,400'],['BT-2026-0145','27 Oct','Customer payment · INV-0396','Mira Garments','224,000']];if(title==='Statement Importer')return <section className="card workflowPanel bankWorkflow"><div className="workflowHead"><span className="filterTag"><Activity size={14}/>Bank statement intake</span><h3>Import a bank statement</h3><p>Load a sample file, check the column mapping, then create local Bank Transaction records.</p></div><div className="importSteps">{['Select account','Map columns','Review & import'].map((x,i)=><button className={i===(loaded?imported?2:1:0)?'active':''} key={x} onClick={()=>setLoaded(i>0||loaded)}><b>{i+1}</b>{x}</button>)}</div><div className="importSetup"><label>Company<select><option>Al-Rahim Group of Companies</option></select></label><label>Bank account<select><option>HBL · PKR Operating ··· 2048</option><option>Meezan Bank · Payroll ··· 8812</option></select></label><div className="importFile"><Package size={21}/><b>{loaded?'arg_hbl_statement_oct_2026.csv':'No file selected'}</b><small>{loaded?'12 transactions · CSV · 28 Oct 2026':'Use a sample CSV statement for this local preview'}</small><button className="button secondary" onClick={()=>{setLoaded(true);setImported(false)}}>{loaded?'Replace sample':'Load sample CSV'}</button></div></div>{loaded&&<><h4 className="bankMapTitle">Column mapping</h4><div className="mappingGrid">{[['Date','date'],['Description','description'],['Withdrawal','withdrawal'],['Deposit','deposit'],['Reference','reference']].map(([a,b])=><label key={a}>{a}<select defaultValue={b}><option value={b}>{b}</option><option>Skip column</option></select></label>)}</div><div className="bankNotice"><Check size={15}/>Date, description and at least one amount column are mapped.</div><button className="button primary" onClick={()=>{setImported(true);notify('12 bank transactions imported to local mock data')}}><Check size={15}/> {imported?'Imported 12 transactions':'Import 12 transactions'}</button></>}</section>;return <section className="card workflowPanel bankWorkflow"><div className="workflowHead"><span className="filterTag"><Activity size={14}/>Bank reconciliation workspace</span><h3>Match statement lines to ERP transactions</h3><p>Review unmatched entries and reconcile sample data locally. No live bank or ERP connection is active.</p></div><div className="bankSummary"><div><small>Bank account</small><b>HBL · PKR Operating ··· 2048</b></div><div><small>Statement balance</small><b>PKR 8,642,300</b></div><div><small>ERP balance</small><b>PKR 8,238,300</b></div><div><small>Difference</small><b className="bankDiff">PKR 404,000</b></div></div><div className="bankTabs">{['Unmatched','Matched','Incorrectly cleared','Rules'].map(t=><button className={tab===t?'active':''} key={t} onClick={()=>setTab(t)}>{t}<span>{t==='Unmatched'?lines.length-matched.length:t==='Matched'?matched.length:t==='Rules'?3:1}</span></button>)}</div>{tab==='Rules'?<div className="bankRuleList">{['Match by exact amount and reference','Auto-match invoices within 3 days','Ignore bank fees below PKR 500'].map((x,i)=><label key={x}><input type="checkbox" defaultChecked={i<2}/>{x}<small>{i===0?'Exact amount':'Enabled'}</small></label>)}<button className="button primary" onClick={()=>notify('Reconciliation rules saved locally')}>Save rules</button></div>:tab==='Incorrectly cleared'?<div className="bankNotice warn">One payment was cleared against a transaction with a different amount. Review it before reconciliation.</div>:<div className="bankLines"><div className="bankLineHead"><span>Statement line</span><span>ERP transaction match</span><span>Action</span></div>{lines.filter((_,i)=>tab==='Unmatched'?!matched.includes(lines[i][0]):matched.includes(lines[i][0])).map((r,i)=><div className="bankLine" key={r[0]}><div><b>{r[0]} · {r[2]}</b><small>{r[1]} Oct 2026 · {r[3]}</small><strong>PKR {r[4]}</strong></div><select defaultValue={i===1?'Sales Invoice · SINV-2026-0418':'suggest'}><option value="suggest">Suggested: {i===1?'SINV-2026-0418':'Select transaction…'}</option><option>Sales Invoice · SINV-2026-0418</option><option>Payment Entry · ACC-PAY-2026-103</option><option>Journal Entry · ACC-JV-2026-028</option></select><button className="button secondary" disabled={matched.includes(r[0])} onClick={()=>{setMatched([...matched,r[0]]);notify(`${r[0]} matched and reconciled locally`)}}>{matched.includes(r[0])?'Matched':'Match'}</button></div>)}</div>}{tab!=='Rules'&&<div className="bankFooter"><span>{matched.length} of {lines.length} statement lines reconciled</span><button className="button primary" disabled={!matched.length} onClick={()=>notify(`${matched.length} bank transactions reconciled locally`)}><Check size={15}/> Reconcile selected</button></div>}</section>}
export function AllWorkspaceLinks({module,onNavigate}:{module:{key:string;title:string;items:{label:string;target:string;kind:string}[]};onNavigate:(path:string)=>void}){const route=module.key==='financial_reports'?'accounts':module.key;return <section className="allLinks"><div className="card allLinksIntro"><span className="emptyIcon"><Package size={20}/></span><div><h2>{module.title} workspace links</h2><p>Destinations discovered from ERPNext workspace and application routes.</p></div><strong>{module.items.length} links</strong></div><div className="allLinksGrid">{module.items.map((item,i)=><button className="card workspaceLink" key={`${item.kind}-${item.target}-${i}`} onClick={()=>onNavigate('/'+route+'/'+slug(item.label))}><span className="linkIcon">{item.kind==='Report'?<BarChart3 size={17}/>:item.kind==='Page'?<Activity size={17}/>:<Package size={17}/>}</span><span><b>{item.label}</b><small>{item.kind} · {item.target}</small></span><ArrowRight size={16}/></button>)}</div></section>}






