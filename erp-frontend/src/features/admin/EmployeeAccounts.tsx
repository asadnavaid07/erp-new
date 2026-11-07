import { useCallback, useEffect, useState } from 'react';
import { Check, UserPlus } from 'lucide-react';
import { api } from '../../services/api';

type Account = {id:number;username:string;email:string;role:string;is_active:boolean;created_at:string};
const roles = [
  ['EMPLOYEE','General employee','Common employee tools and My Cash'],
  ['FINANCE_EMPLOYEE','Finance employee','Accounts, invoicing, payments and My Cash'],
  ['SALES_EMPLOYEE','Sales employee','Selling, CRM and My Cash'],
  ['BUYING_EMPLOYEE','Procurement employee','Buying and My Cash'],
  ['STOCK_EMPLOYEE','Warehouse employee','Stock and My Cash'],
  ['MANUFACTURING_EMPLOYEE','Manufacturing employee','Manufacturing and My Cash'],
  ['SUPPORT_EMPLOYEE','Support employee','Support and My Cash'],
];
const inputStyle:React.CSSProperties={display:'block',width:'100%',padding:'11px 12px',border:'1px solid var(--border,#d6dbe3)',borderRadius:8,background:'var(--surface,#fff)',color:'inherit',marginTop:6};
const labelStyle:React.CSSProperties={display:'block',fontSize:13,fontWeight:600,marginBottom:14};
const panelStyle:React.CSSProperties={padding:22,border:'1px solid var(--border,#e2e8f0)',borderRadius:14,background:'var(--surface,#fff)',marginBottom:18};
const buttonStyle:React.CSSProperties={display:'inline-flex',alignItems:'center',gap:8,padding:'10px 15px',border:0,borderRadius:8,background:'#174a98',color:'#fff',fontWeight:600,cursor:'pointer'};

export default function EmployeeAccounts({notify}:{notify:(message:string)=>void}) {
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [username,setUsername]=useState(''); const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [role,setRole]=useState(roles[0][0]);
  const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false); const [error,setError]=useState(''); const [success,setSuccess]=useState('');
  const load=useCallback(async()=>{setLoading(true);setError('');try{setAccounts(await api<Account[]>('/api/admin/users'))}catch(e){setError(e instanceof Error?e.message:'Could not load employee accounts')}finally{setLoading(false)}},[]);
  useEffect(()=>{void load()},[load]);
  const submit=async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setError('');setSuccess('');setSaving(true);
    try {
      const created=await api<Account>('/api/admin/users',{method:'POST',body:JSON.stringify({username,email,password,role})});
      setAccounts(current=>[...current,created].sort((a,b)=>a.username.localeCompare(b.username)));
      setSuccess(`Account ${created.username} was created. Share the username and password with the employee using your approved secure channel.`);
      setUsername('');setEmail('');setPassword('');setRole(roles[0][0]);notify('Employee login created');
    } catch(e) {const message=e instanceof Error?e.message:'Could not create employee account';setError(message);notify(message)}
    finally {setSaving(false)}
  };
  const selectedRole=roles.find(r=>r[0]===role);
  return <div style={{maxWidth:1200,margin:'0 auto',padding:'22px 24px'}}>
    <header style={{...panelStyle,display:'flex',justifyContent:'space-between',alignItems:'center',gap:18,flexWrap:'wrap'}}>
      <div><small style={{letterSpacing:'.08em',opacity:.65}}>ADMINISTRATION · ACCESS CONTROL</small><h1 style={{margin:'6px 0'}}>Employee Accounts</h1><p style={{margin:0,opacity:.75}}>Create a login and assign its department screens.</p></div>
      <button type="button" onClick={()=>void load()} style={{...buttonStyle,background:'#64748b'}}>Refresh list</button>
    </header>
    <div style={{display:'grid',gridTemplateColumns:'minmax(300px,.8fr) minmax(400px,1.2fr)',gap:18,alignItems:'start'}}>
      <section style={panelStyle}>
        <h2 style={{marginTop:0,display:'flex',alignItems:'center',gap:9}}><UserPlus size={20}/> Add employee</h2>
        <p style={{fontSize:13,opacity:.75}}>Credentials are saved in the ERP database. The password is hashed and cannot be viewed later.</p>
        <form onSubmit={submit}>
          <label style={labelStyle}>Username<input style={inputStyle} required minLength={3} maxLength={80} pattern="[A-Za-z0-9_.-]+" autoComplete="off" value={username} onChange={e=>setUsername(e.target.value)} placeholder="e.g. ali.khan"/></label>
          <label style={labelStyle}>Work email<input style={inputStyle} type="email" required maxLength={254} autoComplete="off" value={email} onChange={e=>setEmail(e.target.value)} placeholder="ali.khan@company.com"/></label>
          <label style={labelStyle}>Temporary password<input style={inputStyle} type="password" required minLength={12} maxLength={1024} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 12 characters"/><small style={{display:'block',marginTop:5,opacity:.68}}>Use at least 12 characters. The employee can sign in with this password.</small></label>
          <label style={labelStyle}>Employee role<select style={inputStyle} value={role} onChange={e=>setRole(e.target.value)}>{roles.map(([value,title])=><option value={value} key={value}>{title}</option>)}</select></label>
          <div style={{padding:12,borderRadius:8,background:'rgba(23,74,152,.07)',fontSize:13,marginBottom:15}}><b>Screen access:</b> {selectedRole?.[2]}</div>
          {error&&<p role="alert" style={{color:'#b91c1c',fontSize:13}}>{error}</p>}
          {success&&<p role="status" style={{color:'#15803d',fontSize:13,display:'flex',gap:7,alignItems:'flex-start'}}><Check size={16}/>{success}</p>}
          <button type="submit" disabled={saving} style={{...buttonStyle,opacity:saving ? .65 : 1}}>{saving?'Creating account…':'Create employee login'}</button>
        </form>
      </section>
      <section style={{...panelStyle,overflowX:'auto'}}>
        <h2 style={{marginTop:0}}>Employee logins</h2>
        {loading?<p role="status">Loading accounts…</p>:error&&!accounts.length?<p role="alert">{error}</p>:!accounts.length?<p>No employee accounts yet. Create the first one with the form.</p>:
          <table style={{width:'100%',borderCollapse:'collapse',textAlign:'left',fontSize:14}}><thead><tr>{['Username','Email','Role','Status','Created'].map(x=><th key={x} style={{padding:'11px 9px',borderBottom:'1px solid var(--border,#e2e8f0)',whiteSpace:'nowrap'}}>{x}</th>)}</tr></thead><tbody>{accounts.map(a=><tr key={a.id}><td style={{padding:'11px 9px',borderBottom:'1px solid var(--border,#e2e8f0)'}}><b>{a.username}</b></td><td style={{padding:'11px 9px',borderBottom:'1px solid var(--border,#e2e8f0)'}}>{a.email}</td><td style={{padding:'11px 9px',borderBottom:'1px solid var(--border,#e2e8f0)'}}>{roles.find(r=>r[0]===a.role)?.[1]||a.role}</td><td style={{padding:'11px 9px',borderBottom:'1px solid var(--border,#e2e8f0)'}}>{a.is_active?'Active':'Inactive'}</td><td style={{padding:'11px 9px',borderBottom:'1px solid var(--border,#e2e8f0)',whiteSpace:'nowrap'}}>{new Date(a.created_at).toLocaleDateString()}</td></tr>)}</tbody></table>}
      </section>
    </div>
  </div>;
}
