import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowDownLeft, ArrowUpRight, Bell, BookOpen, Boxes, BriefcaseBusiness, Building2, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, ClipboardList, CreditCard, Download, Eye, EyeOff, FilePlus2, FileText, Filter, Home, LayoutDashboard, Landmark, ListFilter, LockKeyhole, Mail, Menu, MoreHorizontal, Moon, Package, Plus, Search, Settings2, ShoppingCart, SlidersHorizontal, Sun, UserCheck, Users, Wallet, X } from 'lucide-react';
import navigation from '../navigation.json';
import { API_BASE } from '../services/api';
import erpnextScreens from '../erpnext-screens.json';
import argLogo from '../assets/arg-logo.png';
import argLogoReversed from '../assets/arg-logo-reversed.png';
import argMarkLight from '../assets/arg-mark-light.png';
import argMarkDark from '../assets/arg-mark-dark.png';
import { AllWorkspaceLinks, ARGERPIntroDashboard, ARGERPOverviewDashboard, DomainDetail, DomainWorkspace, ModuleDashboard, type ScreenSchema } from '../features/domain/DomainPages';
import RecordTable from '../components/records/RecordTable';
import CRMWorkspace from '../features/crm/CRMWorkspace';
import CRMOverviewCard from '../features/crm/CRMOverviewCard';
import BuyingWorkspace from '../features/buying/BuyingWorkspace';
import { buyingNavigation, buyingSection } from '../features/buying/navigation';
import { crmNavigation, crmSection } from '../features/crm/navigation';
import CashManagementModule from '../features/cash/CashManagementModule';
import EmployeeCashModule from '../features/cash/EmployeeCashModule';
import AccountsWorkspace from '../features/accounts/AccountsWorkspace';
import QualityWorkspace from '../features/quality/QualityWorkspace';
import { ProcurementWorkspace } from '../features/procurement/ProcurementWorkspace';
import { HRWorkspace } from '../features/hr/HRWorkspace';
import { ErrorBoundary } from '../components/ErrorBoundary';
import ManufacturingModule from '../features/manufacturing/ManufacturingModule';
import PaymentModule from '../features/payments/PaymentModule';
import EmployeeAccounts from '../features/admin/EmployeeAccounts';
import AccountPasswordSettings from '../features/admin/AccountPasswordSettings';
import { useAuth, type AuthUser } from '../services/AuthContext';
import { canAccessDashboard, canAccessModule, canAccessMyCash, canPerformAction, getDefaultRouteForUser, getRoleDisplayBadge, isSuperAdmin } from '../services/rbac';

type NavItem = {label:string;target:string;kind:string}; type Module = {key:string;title:string;items:NavItem[]};
const modules = navigation as Module[];
const screenSchemas = erpnextScreens as unknown as Record<string, ScreenSchema>;
const icons = [LayoutDashboard, Wallet, ShoppingCart, Package, BriefcaseBusiness, Boxes, ClipboardList, CreditCard, Users, FileText, Settings2, Building2, Activity, BookOpen];
const rowsSeed = [
  {id:'SINV-2026-0418',party:'Nexa Retail Group',date:'28 Oct 2026',due:'27 Nov 2026',amount:1284500,status:'Unpaid',type:'Sales Invoice'},
  {id:'PINV-2026-0286',party:'Alpine Components Ltd.',date:'27 Oct 2026',due:'26 Nov 2026',amount:682300,status:'Overdue',type:'Purchase Invoice'},
  {id:'SINV-2026-0417',party:'Crescent Industries',date:'26 Oct 2026',due:'25 Nov 2026',amount:945000,status:'Paid',type:'Sales Invoice'},
  {id:'PAY-2026-0904',party:'Harbor Logistics',date:'25 Oct 2026',due:'—',amount:324800,status:'Submitted',type:'Payment Entry'},
  {id:'SINV-2026-0416',party:'Meridian Trading Co.',date:'24 Oct 2026',due:'23 Nov 2026',amount:2175600,status:'Unpaid',type:'Sales Invoice'},
  {id:'JV-2026-1120',party:'Month-end accruals',date:'23 Oct 2026',due:'—',amount:483200,status:'Draft',type:'Journal Entry'},
  {id:'PINV-2026-0285',party:'Northstar Packaging',date:'22 Oct 2026',due:'21 Nov 2026',amount:156700,status:'Paid',type:'Purchase Invoice'},
  {id:'SINV-2026-0415',party:'Atlas Wholesale',date:'21 Oct 2026',due:'20 Nov 2026',amount:792400,status:'Overdue',type:'Sales Invoice'},
  {id:'PAY-2026-0903',party:'Orchid Textiles',date:'20 Oct 2026',due:'—',amount:532000,status:'Submitted',type:'Payment Entry'},
  {id:'SINV-2026-0414',party:'Bluewater Supply',date:'19 Oct 2026',due:'18 Nov 2026',amount:384900,status:'Unpaid',type:'Sales Invoice'},
];
const money=(n:number)=>new Intl.NumberFormat('en-PK',{style:'currency',currency:'PKR',maximumFractionDigits:0}).format(n);
function slug(value:string){return value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')}
function routeKey(module:Module){return module.key==='financial_reports'?'accounts':module.key}

function getProcurementItemsForUser(user: AuthUser | null, allItems: NavItem[]): NavItem[] {
  if (!allItems || !Array.isArray(allItems)) return [];
  if (!user) return allItems;
  const username = user.username?.toLowerCase() || '';
  const roles = user.roles || [];

  if (username === 'khizra' || isSuperAdmin(roles)) {
    return allItems;
  }

  let allowedLabels: string[] = [];
  if (username === 'cfo' || roles.includes('CFO') || roles.includes('FINANCE_HEAD')) {
    allowedLabels = [
      'Executive Dashboard', 'Approvals & Sign-offs', 'CFO Financial Review', 'Finance Funds Lock', 'Invoice & Payment Clearance', 'Audit Trail & Activity Log', 'User Guide & Role Accounts',
      'Overview', 'Approval Engine', 'Invoice Clearance', 'Audit & Compliance', 'User Guide'
    ];
  } else if (roles.includes('FINANCE_EMPLOYEE')) {
    allowedLabels = [
      'Purchase Requests', 'Goods Receiving & Inspection', 'Invoice & Payment Clearance', 'User Guide & Role Accounts',
      'Purchase Requisitions', 'Goods Receiving', 'Invoice Clearance', 'User Guide'
    ];
  } else if (username === 'procurement' || roles.includes('BUYING_HEAD')) {
    allowedLabels = [
      'Executive Dashboard', 'Purchase Requests', 'Approvals & Sign-offs', 'Procurement Sourcing', 'Ready for Purchase Order', 'Quotes & Price Comparison',
      'Purchase Orders (PO)', 'Registered Suppliers', 'Central Stores & Inventory', 'Audit Trail & Activity Log', 'User Guide & Role Accounts',
      'Overview', 'Purchase Requisitions', 'Approval Engine', 'Comparative Statements', 'Purchase Orders', 'Vendor Due Diligence', 'Stores & Inventory', 'Audit & Compliance', 'User Guide'
    ];
  } else if (roles.includes('BUYING_EMPLOYEE')) {
    allowedLabels = [
      'Purchase Requests', 'Quotes & Price Comparison', 'User Guide & Role Accounts',
      'Purchase Requisitions', 'Comparative Statements', 'User Guide'
    ];
  } else if (roles.includes('STOCK_HEAD') && username !== 'stock_keeper') {
    allowedLabels = [
      'Purchase Requests', 'Approvals & Sign-offs', 'Goods Receiving & Inspection', 'Central Stores & Inventory', 'Completed Files', 'User Guide & Role Accounts',
      'Purchase Requisitions', 'Approval Engine', 'Goods Receiving', 'Inventory', 'Stores & Inventory', 'User Guide'
    ];
  } else if (username === 'stock_keeper' || roles.includes('STOCK_EMPLOYEE')) {
    allowedLabels = [
      'Purchase Requests', 'Goods Receiving & Inspection', 'Central Stores & Inventory', 'Completed Files', 'User Guide & Role Accounts',
      'Purchase Requisitions', 'Goods Receiving', 'Inventory', 'Stores & Inventory', 'User Guide'
    ];
  } else if (username === 'admin_officer' || roles.includes('ADMIN')) {
    allowedLabels = [
      'Executive Dashboard', 'Approvals & Sign-offs', 'Admin Gatekeeping', 'Admin Completeness Audit', 'Purchase Requests', 'Audit Trail & Activity Log', 'Policies & Configuration', 'User Guide & Role Accounts',
      'Overview', 'Approval Engine', 'Purchase Requisitions', 'Audit & Compliance', 'Settings', 'User Guide'
    ];
  } else if (username === 'ceo' || roles.includes('CEO')) {
    allowedLabels = [
      'Executive Dashboard', 'Approvals & Sign-offs', 'Executive Board Approval', 'Purchase Requests', 'Audit Trail & Activity Log', 'Policies & Configuration', 'User Guide & Role Accounts',
      'Overview', 'Approval Engine', 'Purchase Requisitions', 'Audit & Compliance', 'Settings', 'User Guide'
    ];
  } else if (roles.some((r: string) => r.endsWith('_HEAD'))) {
    allowedLabels = [
      'Purchase Requests', 'Approvals & Sign-offs', 'Goods Receiving & Inspection', 'User Guide & Role Accounts',
      'Purchase Requisitions', 'Approval Engine', 'Goods Receiving', 'User Guide'
    ];
  } else {
    allowedLabels = [
      'Purchase Requests', 'Goods Receiving & Inspection', 'User Guide & Role Accounts',
      'Purchase Requisitions', 'Goods Receiving', 'User Guide'
    ];
  }

  return (allItems || []).filter(item => item?.label && allowedLabels.includes(item.label));
}

function getHrItemsForUser(user: AuthUser | null, allItems: NavItem[]): NavItem[] {
  if (!allItems || !Array.isArray(allItems)) return [];
  if (!user) return allItems;
  const username = user.username?.toLowerCase() || '';
  const roles = user.roles || [];

  if (username === 'khizra' || isSuperAdmin(roles) || roles.includes('HR_OFFICER') || username === 'hr_officer') {
    return allItems;
  }

  if (username === 'cfo' || roles.includes('CFO') || roles.includes('FINANCE_HEAD')) {
    return (allItems || []).filter(item => item?.label && [
      'Dashboard', 'Staff Directory & Team', 'Salary & Monthly Payslips', 'Taxes & Medical Benefits', 'Company Policies',
      'Employee Directory', 'Payroll & Compensation', 'Taxation & Benefits'
    ].includes(item.label));
  }

  // Department Heads see team-level HR screens including Staff Directory
  if (roles.some((r: string) => r.endsWith('_HEAD'))) {
    const headAllowedLabels = [
      'Dashboard',
      'My Staff Portal', 'Employee Self-Service',
      'Staff Directory & Team', 'Employee Directory',
      'Daily Attendance & Shifts', 'Attendance & Rostering',
      'Leave Requests & Balances', 'Leave Management',
      'Salary & Monthly Payslips', 'Payroll & Compensation',
      'Taxes & Medical Benefits', 'Taxation & Benefits',
      'Expense Claims & Travel', 'Expense & Travel',
      'Job Openings & Hiring', 'Recruitment & ATS',
      'Company Policies'
    ];
    return (allItems || []).filter(item => item?.label && headAllowedLabels.includes(item.label));
  }

  // All standard departmental employees see personal self-service (NO Employee Directory)
  const allowedLabels = [
    'Dashboard',
    'My Staff Portal', 'Employee Self-Service',
    'Daily Attendance & Shifts', 'Attendance & Rostering',
    'Leave Requests & Balances', 'Leave Management',
    'Salary & Monthly Payslips', 'Payroll & Compensation',
    'Taxes & Medical Benefits', 'Taxation & Benefits',
    'Expense Claims & Travel', 'Expense & Travel',
    'Company Policies'
  ];

  return (allItems || []).filter(item => item?.label && allowedLabels.includes(item.label));
}

function App(){
  const {user,loading:authLoading,login,logout}=useAuth();
  const [path,setPath]=useState(location.pathname); const [expanded,setExpanded]=useState(''); const [collapsed,setCollapsed]=useState(true); const [mobileOpen,setMobileOpen]=useState(false); const [query,setQuery]=useState(''); const [filter,setFilter]=useState('All statuses'); const [page,setPage]=useState(1); const [modal,setModal]=useState(false); const [toast,setToast]=useState(''); const [tab,setTab]=useState('Overview'); const [period,setPeriod]=useState('FY 2026-27'); const [records,setRecords]=useState(rowsSeed); const [newName,setNewName]=useState(''); const [newAmount,setNewAmount]=useState('100000'); const [newPostingDate,setNewPostingDate]=useState('2026-11-06'); const [newPaymentTerms,setNewPaymentTerms]=useState('Net 30 Days'); const [company,setCompany]=useState('ARG Textiles Lahore'); const [theme,setTheme]=useState<'light'|'dark'>('light'); const [notificationsOpen,setNotificationsOpen]=useState(false); const [notificationsRead,setNotificationsRead]=useState(false); const notificationsRef=useRef<HTMLDivElement>(null); const [topbarMenu,setTopbarMenu]=useState<'company'|'fiscal'|'profile'|null>(null); const [accountDialog,setAccountDialog]=useState<'settings'|'logout'|null>(null); const [signedOut,setSignedOut]=useState(true); const [loginEmail,setLoginEmail]=useState(''); const [loginPassword,setLoginPassword]=useState(''); const [loginError,setLoginError]=useState(''); const [showLoginPassword,setShowLoginPassword]=useState(false); const companyMenuRef=useRef<HTMLDivElement>(null); const fiscalMenuRef=useRef<HTMLDivElement>(null); const profileMenuRef=useRef<HTMLDivElement>(null); const voiceScribeRef=useRef<HTMLIFrameElement>(null);
  useEffect(()=>{if(location.pathname==='/'){history.replaceState({},'','/dashboard');setPath('/dashboard')}const pop=()=>setPath(location.pathname);const openAccSettings=()=>setAccountDialog('settings');addEventListener('popstate',pop);addEventListener('arg-open-account-settings',openAccSettings);return()=>{removeEventListener('popstate',pop);removeEventListener('arg-open-account-settings',openAccSettings)}},[]);
  useEffect(()=>{if(path.startsWith('/procurement/'))setExpanded('procurement')},[path]);
  useEffect(()=>{if(!notificationsOpen)return;const close=(event:PointerEvent)=>{if(!notificationsRef.current?.contains(event.target as Node))setNotificationsOpen(false)};const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setNotificationsOpen(false)};document.addEventListener('pointerdown',close);document.addEventListener('keydown',onKey);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',onKey)}},[notificationsOpen]);
  useEffect(()=>{if(!topbarMenu)return;const close=(event:PointerEvent)=>{const target=event.target as Node;if(![companyMenuRef.current,fiscalMenuRef.current,profileMenuRef.current].some(ref=>ref?.contains(target)))setTopbarMenu(null)};const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setTopbarMenu(null)};document.addEventListener('pointerdown',close);document.addEventListener('keydown',onKey);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',onKey)}},[topbarMenu]);
  useEffect(()=>{if(!path.startsWith('/other_tools/voicescribe'))return;voiceScribeRef.current?.contentWindow?.postMessage({type:'theme-change',theme,colorScheme:theme,darkMode:theme==='dark'},'https://voice-scribe-frontend-vercel.vercel.app')},[theme,path]);
  const roleBadge = useMemo(() => getRoleDisplayBadge(user?.roles || []), [user?.roles]);
  const allowedModules = useMemo(() => {
    if (!user) return [];
    return modules.filter(m => canAccessModule(user.roles, m.key));
  }, [user]);
  const module = allowedModules.find(m => path.startsWith('/' + routeKey(m))) ??
                 modules.find(m => path.startsWith('/' + routeKey(m))) ??
                 allowedModules[0] ??
                 modules.find(m => m.key === 'financial_reports')!;
  const isCashRoute = path.startsWith('/cash-management');
  const isEmployeeCashRoute = path.startsWith('/my-cash');
  const isEmployeeAccountsRoute = path.startsWith('/admin/users');
  useEffect(() => {
    if (authLoading) return;
    if (user) {
      setSignedOut(false);
      const userRoles = user.roles || [];
      const defaultRoute = getDefaultRouteForUser(userRoles);

      // Block standard employees from accessing Executive Dashboard
      if ((path === '/dashboard' || path === '/overview') && !canAccessDashboard(userRoles)) {
        history.replaceState({}, '', defaultRoute);
        setPath(defaultRoute);
        return;
      }
      if (isEmployeeAccountsRoute && !isSuperAdmin(userRoles)) {
        history.replaceState({}, '', defaultRoute);
        setPath(defaultRoute);
        notify('Employee account management is restricted to CEO and Admin.');
        return;
      }
      const hasCFOAccess = isSuperAdmin(userRoles) || userRoles.includes('CFO') || userRoles.includes('FINANCE_HEAD');
      const hasEmployeeAccess = canAccessMyCash(userRoles);
      if (isCashRoute && !hasCFOAccess) {
        history.replaceState({}, '', defaultRoute);
        setPath(defaultRoute);
        notify('Cash Management is restricted to CFO and Finance Head.');
        return;
      }
      if (isEmployeeCashRoute && !hasEmployeeAccess) {
        history.replaceState({}, '', defaultRoute);
        setPath(defaultRoute);
        notify('My Cash is available to employee accounts only.');
        return;
      }
      const targetMod = modules.find(m => path.startsWith('/' + routeKey(m)));
      if (targetMod && !canAccessModule(userRoles, targetMod.key)) {
        history.replaceState({}, '', defaultRoute);
        setPath(defaultRoute);
        notify(`Access restricted: You do not have permission to view ${targetMod.title}.`);
      }
    } else {
      setSignedOut(true);
    }
  }, [user, authLoading, isCashRoute, isEmployeeCashRoute, isEmployeeAccountsRoute, path]);
  const isLandingDashboard=path==='/dashboard'; const isOverviewDashboard=path==='/overview'; const isHome = false; const allLinks=path.endsWith('/all-workspace-links'); const routeSegment=path.split('/')[2]||''; const current=module.key==='buying'?buyingSection(routeSegment):module.key==='crm'?crmSection(routeSegment):module.items.find(i=>slug(i.label)===routeSegment)?.label ?? (isLandingDashboard?'Main Dashboard':isOverviewDashboard?'Dashboard':isHome?'Dashboard':allLinks?'All workspace links':decodeURIComponent((path.split('/').length>3?path.split('/')[2]:path.split('/').pop())||module.title).replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()));

  const activeItem=module.items.find(i=>slug(i.label)===routeSegment); const target=activeItem?.target||current; const schema=screenSchemas[target]; const screenKind=activeItem?.kind||(path.endsWith('/dashboard')?'Dashboard':'DocType'); const isModuleDashboard=!isHome&&(path.endsWith('/dashboard')||screenKind==='Dashboard'||module.key==='home'); const isDetail=path.split('/').length>3&&!allLinks;
  const isExternalToolFullscreen = module.key === 'other_tools' && (target === 'VoiceScribe' || target === 'Project Management Tool' || target === 'FreightCore Shipping Platform');
  useEffect(() => {
    if (isExternalToolFullscreen) {
      setCollapsed(true);
      setMobileOpen(false);
      setTopbarMenu(null);
      setNotificationsOpen(false);
    }
  }, [isExternalToolFullscreen]);
  function go(to:string){if(path.startsWith('/buying/')&&to!==path&&!window.dispatchEvent(new Event('buying-before-navigate',{cancelable:true})))return;if(to.startsWith('/other_tools/')&&!to.endsWith('/dashboard')&&!to.endsWith('/all-workspace-links'))setCollapsed(true);history.pushState({},'',to);setPath(to.startsWith('/crm/')?to.split('?')[0]:to);setTab('Overview');setMobileOpen(false);setPage(1)} function notify(s:string){setToast(s);setTimeout(()=>setToast(''),2600)}
  const filtered=useMemo(()=>records.filter(r=>(`${r.id} ${r.party} ${r.type}`.toLowerCase().includes(query.toLowerCase()))&&(filter==='All statuses'||r.status===filter)),[records,query,filter]);
  const detailId=path.split('/')[3]; const detailRecord=records.find(r=>r.id===detailId);
  const pages=Math.max(1,Math.ceil(filtered.length/6)),visible=filtered.slice((page-1)*6,page*6);
  const onExport=()=>{const csv=['ID,Party,Date,Due,Amount,Status,Type',...filtered.map(r=>`${r.id},"${r.party}",${r.date},${r.due},${r.amount},${r.status},${r.type}`)].join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='arg-erp-records.csv';a.click();URL.revokeObjectURL(a.href);notify('CSV export downloaded')};
  async function create() {
    if (!newName.trim()) {
      notify('Enter a party or record name to continue');
      return;
    }
    const isInvoicing = module.key === 'invoicing' || current === 'Sales Invoice' || current === 'Purchase Invoice' || current === 'Credit Note' || current === 'Debit Note';
    if (isInvoicing) {
      try {
        const netVal = parseFloat(newAmount) || 0;
        const pType = (current.includes('Purchase') || current.includes('Debit')) ? 'Supplier' : 'Customer';
        const res = await fetch(`${API_BASE}/api/invoices/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            invoice_type: current,
            party_name: newName.trim(),
            party_type: pType,
            posting_date: newPostingDate || '2026-11-06',
            net_total: netVal,
            payment_terms: newPaymentTerms,
            status: 'Draft'
          })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || 'Could not create invoice');
        }
        const createdInv = await res.json();
        notify(`Invoice ${createdInv.invoice_number} created with 18% GST (Grand Total: PKR ${Number(createdInv.grand_total).toLocaleString()})`);
        setModal(false);
        setNewName('');
        setNewAmount('100000');
        window.dispatchEvent(new CustomEvent('arg-erp-invoices-updated'));
        return;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Error creating invoice');
        return;
      }
    }
    setRecords([{ ...rowsSeed[0], id: `SINV-2026-${String(records.length + 419).padStart(4, '0')}`, party: newName.trim(), date: '28 Oct 2026', due: '27 Nov 2026', amount: 0, status: 'Draft', type: current }, ...records]);
    setModal(false);
    setNewName('');
    notify('Draft record created');
  }
  const toggleTheme=()=>setTheme(current=>{const next=current==='dark'?'light':'dark';localStorage.setItem('arg-erp-theme',next);return next});
  const sidebar=<><div className="brand"><img className="brandLogo" src={theme==='dark'?argLogoReversed:argLogo} alt="ARG · Vision Beyond Horizon"/><img className="collapsedBrandMark" src={theme==='dark'?argMarkDark:argMarkLight} alt="ARG"/><button className="iconButton brandSwitch" title="Change workspace" onClick={()=>notify('ARG Textiles · Lahore') }><ChevronDown size={16}/></button></div>{canAccessDashboard(user?.roles)&&(<><button className={'navStandalone '+(isLandingDashboard?'active':'')} title={collapsed?'Home':undefined} onClick={()=>go('/dashboard')}><Home size={18}/>{!collapsed&&<span>Home</span>}</button><button className={'navStandalone '+(isOverviewDashboard?'active':'')} title={collapsed?'Dashboard':undefined} onClick={()=>go('/overview')}><LayoutDashboard size={18}/>{!collapsed&&<span>Dashboard</span>}</button></>)}{isSuperAdmin(user?.roles)&&<button className={'navStandalone '+(isEmployeeAccountsRoute?'active':'')} onClick={()=>go('/admin/users')}><Users size={18}/>{!collapsed&&<span>Employee Accounts</span>}</button>}<div className="sideScroll">{allowedModules.map((m,i)=>{const Icon=m.key==='assets'?Package:m.key==='banking'?Landmark:m.key==='hr'?UserCheck:icons[i%icons.length],open=expanded===m.key;return <section className="navGroup" key={m.key}><button className={'navModule '+(open?'selected':'')} title={collapsed?m.title:undefined} onClick={()=>{
  if(open&&!collapsed){
    setExpanded('');
  } else {
    setExpanded(m.key);
    if(m.key==='procurement'){
      const pItems = getProcurementItemsForUser(user, m.items);
      const defaultSlug = pItems[0]?slug(pItems[0].label):'purchase-requests';
      go('/procurement/' + defaultSlug);
    } else if(m.key==='hr'){
      const hrItems = getHrItemsForUser(user, m.items);
      const defaultSlug = hrItems[0]?slug(hrItems[0].label):'dashboard';
      go('/hr/' + defaultSlug);
    } else {
      go('/'+routeKey(m)+'/dashboard');
    }
  }
}}><Icon size={18}/>{!collapsed&&<><span>{m.title}</span><ChevronDown className={open?'rotate':''} size={15}/></>}</button>{open&&!collapsed&&<div className="subnav">{m.key==='buying'?buyingNavigation.map(item=><button key={item.path} className={'navLink '+(module.key==='buying'&&routeSegment===item.key?'active':'')} onClick={()=>go(item.path)}>{item.label}</button>):m.key==='crm'?crmNavigation.map(item=><button key={item.path} className={'navLink '+(module.key==='crm'&&crmSection(routeSegment)===item.label?'active':'')} onClick={()=>go(item.path)}>{item.label}</button>):m.key==='procurement'?(
  <>
    {getProcurementItemsForUser(user, m.items).map(item=>{
      const itemSlug = slug(item.label);
      const isActive = current === item.label || routeSegment === itemSlug || (itemSlug === 'executive-dashboard' && (routeSegment === 'overview' || routeSegment === 'dashboard'));
      return (
        <button key={item.label} className={'navLink '+(isActive?'active':'')} onClick={()=>go('/'+routeKey(m)+'/'+itemSlug)} title={item.kind}>{item.label}</button>
      );
    })}
  </>
):m.key==='hr'?(
  <>
    {getHrItemsForUser(user, m.items).map(item=>{
      const itemSlug = slug(item.label);
      const isActive = current === item.label || routeSegment === itemSlug || (itemSlug === 'dashboard' && (routeSegment === 'overview' || routeSegment === 'dashboard' || !routeSegment));
      return (
        <button key={item.label} className={'navLink '+(isActive?'active':'')} onClick={()=>go('/hr/'+itemSlug)} title={item.kind}>{item.label}</button>
      );
    })}
  </>
):(
  <><button className={'navLink '+(isHome?'active':'')} onClick={()=>go('/'+routeKey(m)+'/dashboard')}>Dashboard</button>{m.items.slice(0,14).map(item=><button key={item.label} className={'navLink '+(current===item.label?'active':'')} onClick={()=>go('/'+routeKey(m)+'/'+slug(item.label))} title={item.kind}>{item.label}</button>)}{m.items.length>14&&<button className="navLink moreLinks" onClick={()=>go('/'+routeKey(m)+'/all-workspace-links')}>View all {m.items.length} links <ArrowDownLeft size={13}/></button>}</>
)}</div>}</section>})}</div>{(isSuperAdmin(user?.roles) || user?.roles?.includes('CFO') || user?.roles?.includes('FINANCE_HEAD'))&&<button className={'navStandalone '+(isCashRoute?'active':'')} onClick={()=>go('/cash-management/dashboard')}><Wallet size={18}/>{!collapsed&&<span>Cash Management</span>}</button>}{canAccessMyCash(user?.roles)&&<button className={'navStandalone '+(isEmployeeCashRoute?'active':'')} onClick={()=>go('/my-cash/dashboard')}><Wallet size={18}/>{!collapsed&&<span>My Cash</span>}</button>}<div className="sideFoot"><div className="fyBadge"><b>ARG ERP</b><small>FY 2026-27 · PKR</small></div></div></>;
  return <div className={'app '+(theme==='dark'?'theme-dark':'theme-light')+(module.key==='crm'?' crm-active':'')+(isExternalToolFullscreen?' external-tool-fullscreen':'')}><aside className={'sidebar '+(collapsed?'collapsed':'')+(mobileOpen?' mobileShown':'')}>{sidebar}</aside><main className="main"><header className="topbar"><button className="iconButton menuButton" onClick={()=>{if(innerWidth<1100){setCollapsed(false);setMobileOpen(!mobileOpen)}else setCollapsed(!collapsed)}}><Menu size={20}/></button><div className="crumb"><span>Workspace</span><ChevronRight size={14}/><strong>{current}</strong></div><label className="globalSearch"><Search size={17}/><input id="global-search" placeholder="Search records, reports, customers…" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/><kbd>⌘ K</kbd></label><button className="themeToggle iconButton" type="button" title={theme==='dark'?'Switch to light theme':'Switch to dark theme'} aria-label={theme==='dark'?'Switch to light theme':'Switch to dark theme'} onClick={toggleTheme}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button><div className="topbarMenuWrap" ref={companyMenuRef}><button className="companySelect" title="Choose company" aria-expanded={topbarMenu==='company'} onClick={()=>setTopbarMenu(value=>value==='company'?null:'company')}><Building2 size={16}/> {company} <ChevronDown size={15}/></button>{topbarMenu==='company'&&<div className="topbarDropdown companyDropdown" role="menu"><b className="dropdownCaption">Switch company</b>{['ARG Textiles Lahore','ARG Textiles Karachi'].map(name=><button role="menuitemradio" aria-checked={company===name} className={'dropdownOption '+(company===name?'dropdownSelected':'')} key={name} onClick={()=>{setCompany(name);setTopbarMenu(null)}}><Building2 size={16}/><span>{name}<small>{name.endsWith('Lahore')?'Head office':'Regional office'}</small></span>{company===name&&<Check size={15}/>}</button>)}</div>}</div><div className="topbarMenuWrap fiscalMenuWrap" ref={fiscalMenuRef}><button className="dateRange" title="Choose fiscal year" aria-expanded={topbarMenu==='fiscal'} onClick={()=>setTopbarMenu(value=>value==='fiscal'?null:'fiscal')}><CalendarDays size={16}/><span>{period==='FY 2026-27'?'01 Jul 2026 – 30 Jun 2027':'01 Jul 2025 – 30 Jun 2026'}</span><ChevronDown size={14}/></button>{topbarMenu==='fiscal'&&<div className="topbarDropdown fiscalDropdown" role="menu"><b className="dropdownCaption">Fiscal year</b>{['FY 2026-27','FY 2025-26'].map(year=><button role="menuitemradio" aria-checked={period===year} className={'dropdownOption '+(period===year?'dropdownSelected':'')} key={year} onClick={()=>{setPeriod(year);setTopbarMenu(null)}}><CalendarDays size={16}/><span>{year}<small>{year==='FY 2026-27'?'01 Jul 2026 – 30 Jun 2027':'01 Jul 2025 – 30 Jun 2026'}</small></span>{period===year&&<Check size={15}/>}</button>)}</div>}</div><div className="notificationWrap" ref={notificationsRef}><button className="iconButton bellButton" aria-label="Notifications" aria-expanded={notificationsOpen} aria-haspopup="dialog" onClick={()=>setNotificationsOpen(open=>!open)}><Bell size={18}/>{!notificationsRead&&<i/>}</button>{notificationsOpen&&<section className="notificationPanel" role="dialog" aria-label="Notifications"><header><div><h2>Notifications</h2><p>{notificationsRead?'You’re all caught up':'3 updates for your workspace'}</p></div><button className="notificationClose" onClick={()=>setNotificationsOpen(false)} aria-label="Close notifications"><X size={17}/></button></header><div className="notificationList"><button className="notificationItem" onClick={()=>{setNotificationsOpen(false);go('/accounts/sales-invoice')}}><span className="notificationGlyph overdueGlyph"><CreditCard size={17}/></span><span><b>Invoice needs attention</b><small>Alpine Components · payment overdue</small><em>12 minutes ago</em></span>{!notificationsRead&&<i/>}</button><button className="notificationItem" onClick={()=>{setNotificationsOpen(false);go('/assets/dashboard')}}><span className="notificationGlyph maintenanceGlyph"><Package size={17}/></span><span><b>Maintenance due soon</b><small>Loom · Toyota JAT-910 · Unit 3</small><em>1 hour ago</em></span>{!notificationsRead&&<i/>}</button><button className="notificationItem" onClick={()=>{setNotificationsOpen(false);go('/accounts/dashboard')}}><span className="notificationGlyph reportGlyph"><FileText size={17}/></span><span><b>Monthly finance summary is ready</b><small>October 2026 · ARG Textiles</small><em>Yesterday</em></span>{!notificationsRead&&<i/>}</button></div><footer><button onClick={()=>setNotificationsRead(true)} disabled={notificationsRead}>{notificationsRead?'All caught up':'Mark all as read'}</button><button onClick={()=>{setNotificationsOpen(false);go('/home/notifications')}}>View notification center <ChevronRight size={14}/></button></footer></section>}</div><div className="topbarMenuWrap profileMenuWrap" ref={profileMenuRef}><button className="profile" aria-label="User menu" aria-expanded={topbarMenu==='profile'} onClick={()=>setTopbarMenu(value=>value==='profile'?null:'profile')}><span className="avatar">A</span><span><b>{user?.username||'Account'}</b><small>{roleBadge.title}</small></span><ChevronDown size={14}/></button>{topbarMenu==='profile'&&<div className="topbarDropdown profileDropdown" role="menu"><div className="profileMenuIdentity"><span className="avatar">A</span><span><b>{user?.username||'Account'}</b><small>{roleBadge.title} · {roleBadge.subtitle}</small></span></div><button role="menuitem" className="dropdownAction" onClick={()=>{setTopbarMenu(null);setAccountDialog('settings')}}><Settings2 size={16}/>Account settings</button><button role="menuitem" className="dropdownAction logoutAction" onClick={()=>{setTopbarMenu(null);setAccountDialog('logout')}}><ArrowDownLeft size={16}/>Log out</button></div>}</div></header><div className="pageScroll">{isEmployeeAccountsRoute&&isSuperAdmin(user?.roles)?<EmployeeAccounts notify={notify}/>:isLandingDashboard?<ARGERPIntroDashboard onNavigate={go}/>:isOverviewDashboard?<ARGERPOverviewDashboard onNavigate={go} crmCard={<CRMOverviewCard company={company} onNavigate={go}/>}/>:module.key==='payments'?<PaymentModule path={path} onNavigate={go} notify={notify} roles={user?.roles||[]}/>:isCashRoute&&(isSuperAdmin(user?.roles)||user?.roles?.includes('CFO')||user?.roles?.includes('FINANCE_HEAD'))?<CashManagementModule path={path} onNavigate={go} notify={notify}/>:isEmployeeCashRoute&&(canAccessMyCash(user?.roles)||user?.roles?.includes('EMPLOYEE'))?<EmployeeCashModule path={path} onNavigate={go} notify={notify}/>:module.key==='manufacturing'?<ManufacturingModule path={path} notify={notify}/>:module.key==='quality'?<QualityWorkspace path={path} onNavigate={go} notify={notify}/>:module.key==='procurement'?<ErrorBoundary fallbackTitle="Purchasing & Procurement Workspace"><ProcurementWorkspace path={path} company={company} globalQuery={query} onNavigate={go} notify={notify} roles={user?.roles||[]} currentUser={user}/></ErrorBoundary>:module.key==='hr'?<ErrorBoundary fallbackTitle="HR Portal & Workspace"><HRWorkspace path={path} company={company} globalQuery={query} onNavigate={go} notify={notify} roles={user?.roles||[]} currentUser={user}/></ErrorBoundary>:module.key==='buying'?<BuyingWorkspace path={path} company={company} globalQuery={query} onNavigate={go} notify={notify}/>:module.key==='crm'?<CRMWorkspace path={path} company={company} globalQuery={query} onNavigate={go} notify={notify}/>:module.key==='financial_reports'?<AccountsWorkspace currentTab={routeSegment||'dashboard'} onNavigate={go} notify={notify}/>:module.key==='other_tools'&&target==='VoiceScribe'?<section className="voiceScribeEmbed"><div className="voiceScribeFrameHead"><div><b>VoiceScribe</b><span>VoiceScribe workspace embedded in ARG ERP</span></div><a href="https://voice-scribe-frontend-vercel.vercel.app/" target="_blank" rel="noreferrer">Open in new tab <ArrowUpRight size={14}/></a></div><iframe ref={voiceScribeRef} src={`https://voice-scribe-frontend-vercel.vercel.app/?theme=${theme}&colorScheme=${theme}`} title="VoiceScribe" loading="lazy" onLoad={()=>voiceScribeRef.current?.contentWindow?.postMessage({type:'theme-change',theme,colorScheme:theme,darkMode:theme==='dark'},'https://voice-scribe-frontend-vercel.vercel.app')} allow="microphone; camera; clipboard-read; clipboard-write"/><div className="externalToolExitPill"><button type="button" onClick={()=>{setCollapsed(false);go('/other_tools/dashboard')}}><ChevronLeft size={13}/> ARG ERP</button><a href="https://voice-scribe-frontend-vercel.vercel.app/" target="_blank" rel="noreferrer" title="Open in New Tab"><ArrowUpRight size={13}/></a></div></section>:module.key==='other_tools'&&target==='Project Management Tool'?<section className="voiceScribeEmbed"><div className="voiceScribeFrameHead"><div><b>Project Management Tool</b><span>Project Management Tool workspace embedded in ARG ERP</span></div><a href="https://project-management-tool-lt42.vercel.app/" target="_blank" rel="noopener noreferrer">Open in New Tab <ArrowUpRight size={14}/></a></div><iframe src="https://project-management-tool-lt42.vercel.app/" title="Project Management Tool" loading="lazy"/><div className="externalToolExitPill"><button type="button" onClick={()=>{setCollapsed(false);go('/other_tools/dashboard')}}><ChevronLeft size={13}/> ARG ERP</button><a href="https://project-management-tool-lt42.vercel.app/" target="_blank" rel="noopener noreferrer" title="Open in New Tab"><ArrowUpRight size={13}/></a></div></section>:module.key==='other_tools'&&target==='FreightCore Shipping Platform'?<section className="voiceScribeEmbed"><div className="voiceScribeFrameHead"><div><b>FreightCore Shipping Platform</b><span>FreightCore Shipping Platform workspace embedded in ARG ERP</span></div><a href="https://freightcore-shipping-platform-backu.vercel.app/" target="_blank" rel="noopener noreferrer">Open in New Tab <ArrowUpRight size={14}/></a></div><iframe src="https://freightcore-shipping-platform-backu.vercel.app/" title="FreightCore Shipping Platform" loading="lazy"/><div className="externalToolExitPill"><button type="button" onClick={()=>{setCollapsed(false);go('/other_tools/dashboard')}}><ChevronLeft size={13}/> ARG ERP</button><a href="https://freightcore-shipping-platform-backu.vercel.app/" target="_blank" rel="noopener noreferrer" title="Open in New Tab"><ArrowUpRight size={13}/></a></div></section>:<><div className="pageHead"><div><div className="eyebrow">{module.title} <span>·</span> {isHome?'Overview':'Workspace'}</div><h1>{isHome?'Financial overview':current}</h1><p>{isHome?'A clear view of your cash flow, receivables and business performance.':`Review and manage ${current.toLowerCase()} across ARG Textiles.`}</p></div><div className="headActions"><span className="sync"><span className="liveDot"/> Last synced 5 minutes ago</span><label className="pageFiscalSelectWrap"><select className="selectControl pageFiscalSelect" aria-label="Fiscal year" value={period} onChange={event=>setPeriod(event.target.value)}><option>FY 2026-27</option><option>FY 2025-26</option></select><ChevronDown size={14}/></label>{screenKind==='DocType'&&<>{canPerformAction(user?.roles, 'EXPORT', module.key)&&<button className="button secondary" onClick={onExport}><Download size={16}/> Export</button>}{canPerformAction(user?.roles, 'CREATE', module.key)&&<button className="button primary" onClick={()=>setModal(true)}><Plus size={17}/> New {current}</button>}</>}</div></div>
  {isDetail?<DomainDetail target={target} scope={module.key} title={current} recordId={detailId} schema={schema} tab={tab} setTab={setTab} notify={notify} onBack={()=>history.back()}/>:allLinks?<AllWorkspaceLinks module={module} onNavigate={go}/>:isHome?<><div className="metricGrid">{[{name:'Total outgoing bills',value:'Rs 51,681,588',delta:'+8.5%',up:true,icon:ArrowUpRight},{name:'Total incoming bills',value:'Rs 33,209,120',delta:'−3.2%',up:false,icon:ArrowDownLeft},{name:'Incoming payments',value:'Rs 44,559,508',delta:'+12.1%',up:true,icon:ArrowDownLeft},{name:'Outgoing payments',value:'Rs 29,219,443',delta:'+4.6%',up:true,icon:ArrowUpRight}].map((m,i)=><div className="metric card" key={m.name}><div className="metricTop"><span className="metricIcon"><m.icon size={19}/></span><span className={'delta '+(!m.up?'negative':'')}>{m.up?'↗':'↘'} {m.delta}</span></div><small>{m.name}</small><strong>{m.value}</strong><div className="metricFoot"><span>vs last month</span><div className={'spark '+(i===1?'sparkRed':'')}><i/><i/><i/><i/><i/><i/><i/><i/></div></div></div>)}</div><section className="card pnlCard"><div className="cardHead"><div><h2>Profit and loss</h2><p>Income, expenses and profit across the fiscal year</p></div><div className="cardTools"><button className="iconButton" onClick={()=>notify('Chart settings opened')}><SlidersHorizontal size={17}/></button><button className="iconButton" onClick={()=>notify('More chart actions')}><MoreHorizontal size={19}/></button></div></div><div className="summaryStrip"><div className="summaryPrimary"><small>Net profit</small><b>Rs 17,983,407.00</b></div><div><small>Total income</small><b>Rs 61,970,661.00</b></div><div><small>Total expense</small><b>Rs 43,987,254.00</b></div></div><div className="chartWrap"><div className="chartYAxis"><span>60.0L</span><span>45.0L</span><span>30.0L</span><span>15.0L</span><span>0</span></div><div className="chartPlot"><div className="gridLines"><i/><i/><i/><i/><i/></div><svg viewBox="0 0 1000 230" preserveAspectRatio="none" aria-label="Income and expense chart"><path d="M0 120 C60 85 100 110 170 90 S280 112 340 80 S440 92 500 44 S620 61 680 103 S780 111 840 66 S930 92 1000 36" fill="none" stroke="#174a98" strokeWidth="3"/><path d="M0 120 C60 85 100 110 170 90 S280 112 340 80 S440 92 500 44 S620 61 680 103 S780 111 840 66 S930 92 1000 36 L1000 230 L0 230Z" fill="url(#chartFill)" opacity=".13"/><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#174a98"/><stop offset="1" stopColor={theme==='dark'?'#1d1c19':'#fff'}/></linearGradient></defs>{[...Array(12)].map((_,i)=><g key={i}><rect x={i*82+15} y={65+(i%4)*12} width="18" height={165-(65+(i%4)*12)} rx="6" fill="#174a98"/><rect x={i*82+39} y={112+(i%3)*8} width="18" height={118-(i%3)*8} rx="6" fill="#d8bb6a"/></g>)}</svg><div className="chartMonths">{['Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun'].map(x=><span key={x}>{x}</span>)}</div></div></div></section><div className="lowerGrid"><section className="card billsCard"><div className="cardHead"><div><h2>Incoming and outgoing bills</h2><p>Monthly invoice totals · {period}</p></div><button className="selectControl" onClick={()=>notify('Monthly view selected')}>Monthly <ChevronDown size={14}/></button></div><div className="barChart">{[20,28,23,26,22,30,25,26,33,24,32,35].map((v,i)=><div className="barPair" key={i}><i style={{height:`${v*5}px`}}/><i style={{height:`${(v-5)*5}px`}}/><small>{['J','A','S','O','N','D','J','F','M','A','M','J'][i]}</small></div>)}</div></section><section className="card ageCard"><div className="cardHead"><div><h2>Receivables ageing</h2><p>Outstanding customer balances by age</p></div><button className="iconButton" onClick={()=>go('/accounts/accounts-receivable') }><MoreHorizontal size={18}/></button></div><div className="ageBody"><div className="donut"><div><small>Outstanding</small><b>Rs 13.26M</b></div></div><div className="ageLegend">{[['0–30 days','7,279,346','#174a98'],['31–60 days','3,422,037','#d8bb6a'],['61–90 days','1,575,329','#f5a000'],['90+ days','985,266','#f34467']].map(([n,v,c])=><div key={n}><span><i style={{background:c}}/>{n}<b>Rs {v}</b></span><hr style={{background:c}}/></div>)}</div></div></section></div><div className="sectionTitle"><div><h2>Recent activity</h2><p>Your latest finance records</p></div><button className="textButton" onClick={()=>go('/accounts/sales-invoice')}>View all records <ArrowUpRight size={15}/></button></div><RecordTable rows={records.slice(0,4)} onSelect={r=>{go('/accounts/'+slug(r.type)+'/'+r.id);setTab('Overview')}} /></>:isModuleDashboard?<ModuleDashboard moduleKey={module.key} title={module.title} onNavigate={go} notify={notify} theme={theme}/>:<DomainWorkspace moduleKey={module.key} moduleTitle={module.title} title={current} target={target} kind={screenKind} schema={schema} globalQuery={query} onNavigate={go} notify={notify}/> }
  </>}<footer className="footer">{isCashRoute||isEmployeeCashRoute?<><span>ARG ERP <b>·</b> Cash Management · live ledger data</span><span>PKR · server-posted balances</span></>:module.key==='hr'&&!isLandingDashboard?<><span>ARG ERP <b>·</b> Human Resources & Payroll · Frappe HRMS</span><span>{company}</span></>:module.key==='manufacturing'?<><span>ARG ERP <b>·</b> Manufacturing · live operations data</span><span>Server-posted inventory and production</span></>:module.key==='quality'&&!isLandingDashboard?<><span>ARG ERP <b>·</b> Quality Assurance · ISO 9001 certified</span><span>Testing & compliance logs</span></>:module.key==='buying'&&!isLandingDashboard?<><span>ARG ERP <b>·</b> Buying · saved supplier orders</span><span>{company}</span></>:module.key==='crm'&&!isLandingDashboard?<><span>ARG ERP <b>·</b> Customer relationship management</span><span>{company}</span></>:<><span>ARG ERP <b>·</b> Independent preview with mock data</span><span>All figures are illustrative</span></>}</footer></div></main>{mobileOpen&&<button className="scrim" onClick={()=>setMobileOpen(false)} aria-label="Close navigation"/>}{modal && (
        <div className="modalShade" onClick={() => setModal(false)}>
          <section className="modal" onClick={e => e.stopPropagation()}>
            <header>
              <div>
                <span className="modalIcon"><FilePlus2 size={19} /></span>
                <div>
                  <h2>Create {current === 'Dashboard' ? 'record' : current}</h2>
                  <p>{(module.key === 'invoicing' || current.includes('Invoice') || current.includes('Note')) ? 'Create an official ERP invoice with automatic 18% GST calculation.' : 'A mock draft will be added to this local preview.'}</p>
                </div>
              </div>
              <button className="iconButton" onClick={() => setModal(false)}><X size={18} /></button>
            </header>

            <label className="fieldLabel">
              {(module.key === 'invoicing' || current.includes('Invoice') || current.includes('Note'))
                ? ((current.includes('Purchase') || current.includes('Debit')) ? 'Supplier / Vendor Name' : 'Customer / Client Name')
                : 'Party or record name'} <span>*</span>
              <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Gul Ahmed Textile Mills" />
            </label>

            {(module.key === 'invoicing' || current.includes('Invoice') || current.includes('Note')) ? (
              <>
                <div className="formRow">
                  <label className="fieldLabel">
                    Net Amount (PKR) <span>*</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={newAmount}
                      onChange={e => setNewAmount(e.target.value)}
                      placeholder="e.g. 100000"
                    />
                  </label>
                  <label className="fieldLabel">
                    Posting date
                    <input
                      type="date"
                      value={newPostingDate}
                      onChange={e => setNewPostingDate(e.target.value)}
                    />
                  </label>
                </div>

                <div className="formRow">
                  <label className="fieldLabel">
                    Payment Terms
                    <select value={newPaymentTerms} onChange={e => setNewPaymentTerms(e.target.value)}>
                      <option value="Net 30 Days">Net 30 Days</option>
                      <option value="Net 15 Days">Net 15 Days</option>
                      <option value="Immediate / Cash">Immediate / Cash</option>
                      <option value="Due on Receipt">Due on Receipt</option>
                    </select>
                  </label>
                  <label className="fieldLabel">
                    Status
                    <select defaultValue="Draft" disabled>
                      <option>Draft (Editable)</option>
                    </select>
                  </label>
                </div>

                <div style={{
                  background: 'var(--surface-sunken, #f1f5f9)',
                  padding: '12px 14px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle, #cbd5e1)',
                  fontSize: '13px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  margin: '8px 0 16px 0'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Tax Rate: <b>18% Sales Tax (GST)</b></span>
                    <span>Tax Amount: <b>PKR {((parseFloat(newAmount) || 0) * 0.18).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(0,0,0,0.08)', paddingTop: '6px' }}>
                    <span style={{ fontWeight: 600 }}>Grand Total:</span>
                    <span style={{ fontWeight: 700, color: 'var(--brand-primary, #0284c7)' }}>
                      PKR {((parseFloat(newAmount) || 0) * 1.18).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <div className="formRow">
                <label className="fieldLabel">Posting date<input type="date" defaultValue="2026-10-28" /></label>
                <label className="fieldLabel">Status<select defaultValue="Draft"><option>Draft</option><option>Submitted</option></select></label>
              </div>
            )}

            <div className="modalActions">
              <button className="button secondary" onClick={() => setModal(false)}>Cancel</button>
              <button className="button primary" onClick={create}><Check size={16} /> Save as draft</button>
            </div>
          </section>
        </div>
      )}{accountDialog&&<div className="modalShade" onClick={()=>setAccountDialog(null)}><section className="modal accountDialog" onClick={event=>event.stopPropagation()}><header><div><span className="modalIcon"><Settings2 size={19}/></span><div><h2>{accountDialog==='settings'?'Account settings':'Log out'}</h2><p>{accountDialog==='settings'?'Manage your preview profile and appearance.':'You are about to end this preview session.'}</p></div></div><button className="iconButton" onClick={()=>setAccountDialog(null)} aria-label="Close"><X size={18}/></button></header>{accountDialog==='settings'?<><div className="accountSettingRow"><span className="avatar">A</span><div><b>{user?.username||'Account'}</b><small>{roleBadge.title} ({roleBadge.subtitle})</small></div></div><label className="fieldLabel">Company<select value={company} onChange={event=>setCompany(event.target.value)}><option>ARG Textiles Lahore</option><option>ARG Textiles Karachi</option></select></label><label className="fieldLabel">Appearance<select value={theme} onChange={event=>{const next=event.target.value as 'light'|'dark';setTheme(next);localStorage.setItem('arg-erp-theme',next)}}><option value="light">Light theme</option><option value="dark">Dark theme</option></select></label><AccountPasswordSettings notify={notify}/><div className="modalActions"><button className="button primary" onClick={()=>setAccountDialog(null)}>Done</button></div></>:<div className="modalActions logoutModalActions"><button className="button secondary" onClick={()=>setAccountDialog(null)}>Cancel</button><button className="button primary logoutConfirm" onClick={()=>{setAccountDialog(null);void logout()}}>Log out</button></div>}</section></div>}{signedOut&&<div className="signedOutScreen"><section className="loginCard" aria-labelledby="login-title"><img className="loginLogo" src={argLogo} alt="ARG · Vision Beyond Horizon"/><div className="loginBrandRule"><span/></div><h1 id="login-title">ARG ERP</h1><p className="loginWelcome">Sign in to continue to your workspace.</p><form className="loginForm" onSubmit={async event=>{event.preventDefault();if(!loginEmail.trim()||!loginPassword){setLoginError('Enter both your email and password to continue.');return}try{setLoginError('');await login(loginEmail.trim(),loginPassword);setTheme('light');localStorage.setItem('arg-erp-theme','light');setExpanded('');setTopbarMenu(null);setNotificationsOpen(false);go('/dashboard');setLoginPassword('')}catch(error){setLoginError(error instanceof Error?error.message:'Sign in failed')}}}><label>Username or email<span className="loginInput"><Mail size={16}/><input type="text" inputMode="email" value={loginEmail} onChange={event=>{setLoginEmail(event.target.value);setLoginError('')}} placeholder="Username or email" autoComplete="username"/></span></label><label>Password<span className="loginInput"><LockKeyhole size={16}/><input type={showLoginPassword?'text':'password'} value={loginPassword} onChange={event=>{setLoginPassword(event.target.value);setLoginError('')}} placeholder="Enter your password" autoComplete="current-password"/><button type="button" className="passwordToggle" onClick={()=>setShowLoginPassword(show=>!show)} aria-label={showLoginPassword?'Hide password':'Show password'}>{showLoginPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>{loginError&&<p className="loginError" role="alert">{loginError}</p>}<button type="submit" className="button primary loginSubmit">Sign in to ARG ERP <ChevronRight size={16}/></button></form><p className="loginPreviewNote">Sign in with your ERP account credentials.</p></section></div>}{toast&&<div className="toast"><Check size={16}/>{toast}</div>}</div>
}
export default App;




function RecordDetail({record,tab,setTab,onStatus,notify}:{record:typeof rowsSeed[number];tab:string;setTab:(tab:string)=>void;onStatus:(status:string)=>void;notify:(message:string)=>void}){return <><div className="detailTop card"><div><button className="textButton" onClick={()=>history.back()}><ChevronLeft size={15}/> Back to list</button><h2>{record.id}</h2><p>{record.type} · Created 28 Oct 2026 by Ahmed Raza</p><span className={'status '+slug(record.status)}><i/>{record.status}</span></div><div className="detailActions"><button className="button secondary" onClick={()=>notify('Print preview is ready')}>Print</button>{record.status!=='Paid'&&<button className="button primary" onClick={()=>{onStatus('Paid');notify('Record marked as paid')}}><Check size={16}/> Mark paid</button>}</div></div><div className="recordToolbar card"><div className="tabRow">{['Overview','Activity','Insights'].map(t=><button className={tab===t?'tabActive':''} onClick={()=>setTab(t)} key={t}>{t}</button>)}</div></div>{tab==='Overview'?<div className="detailGrid"><section className="card detailInfo"><div className="cardHead"><div><h2>Record details</h2><p>Summary and payment information</p></div><button className="iconButton" onClick={()=>notify('More record actions')}><MoreHorizontal size={18}/></button></div><dl><div><dt>Party / description</dt><dd>{record.party}</dd></div><div><dt>Posting date</dt><dd>{record.date}</dd></div><div><dt>Due date</dt><dd>{record.due}</dd></div><div><dt>Company</dt><dd>ARG Textiles Lahore</dd></div><div><dt>Amount</dt><dd>{money(record.amount)}</dd></div><div><dt>Status</dt><dd><span className={'status '+slug(record.status)}><i/>{record.status}</span></dd></div></dl></section><section className="card detailInfo"><h2>Related activity</h2><p className="detailMuted">Record created in local preview.</p><div className="timeline"><i/><div><b>Draft prepared</b><small>28 Oct 2026 · Ahmed Raza</small></div></div><div className="timeline"><i/><div><b>Party linked</b><small>{record.party}</small></div></div></section></div>:<section className="card tabPanel"><span className="emptyIcon">{tab==='Activity'?<Activity/>:<FileText/>}</span><h2>{tab} for {record.id}</h2><p>{tab==='Activity'?'Mock activity history for this local record.':'No additional record analytics are available in this sample.'}</p></section>}</>}
