import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { api } from '../../services/api';

const field:React.CSSProperties={display:'block',width:'100%',padding:'10px 12px',border:'1px solid var(--border,#d6dbe3)',borderRadius:8,background:'var(--surface,#fff)',color:'inherit',marginTop:6};
export default function AccountPasswordSettings({notify}:{notify:(message:string)=>void}) {
  const [current,setCurrent]=useState('');const [next,setNext]=useState('');const [confirm,setConfirm]=useState('');const [error,setError]=useState('');const [done,setDone]=useState('');const [saving,setSaving]=useState(false);
  const submit=async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setError('');setDone('');
    if(next!==confirm){setError('The new password confirmation does not match.');return}
    if(next.length<12){setError('The new password must be at least 12 characters.');return}
    setSaving(true);
    try{await api<void>('/api/auth/change-password',{method:'POST',body:JSON.stringify({current_password:current,new_password:next})});setCurrent('');setNext('');setConfirm('');setDone('Password updated. Your other active sessions have been signed out.');notify('Password updated successfully')}
    catch(e){setError(e instanceof Error?e.message:'Could not update password');notify(e instanceof Error?e.message:'Could not update password')}
    finally{setSaving(false)}
  };
  return <section style={{borderTop:'1px solid var(--border,#e2e8f0)',marginTop:18,paddingTop:18}}>
    <h3 style={{display:'flex',alignItems:'center',gap:8,margin:'0 0 6px'}}><KeyRound size={17}/>Change password</h3>
    <p style={{fontSize:13,opacity:.72,marginTop:0}}>Set a new password for this account. Use at least 12 characters.</p>
    <form onSubmit={submit}>
      <label className="fieldLabel">Current password<input style={field} type="password" autoComplete="current-password" required value={current} onChange={e=>setCurrent(e.target.value)}/></label>
      <label className="fieldLabel">New password<input style={field} type="password" autoComplete="new-password" required minLength={12} maxLength={1024} value={next} onChange={e=>setNext(e.target.value)}/></label>
      <label className="fieldLabel">Confirm new password<input style={field} type="password" autoComplete="new-password" required minLength={12} maxLength={1024} value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
      {error&&<p role="alert" style={{fontSize:13,color:'#b91c1c'}}>{error}</p>}{done&&<p role="status" style={{fontSize:13,color:'#15803d'}}>{done}</p>}
      <button type="submit" className="button secondary" disabled={saving}>{saving?'Saving…':'Save new password'}</button>
    </form>
  </section>;
}
