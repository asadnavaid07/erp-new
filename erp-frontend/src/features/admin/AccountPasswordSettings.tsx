import React, { useState, useEffect, useRef } from 'react';
import { KeyRound, UserCheck, Camera, Trash2, Check } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../services/AuthContext';
import { hrService } from '../hr/hrService';

const field: React.CSSProperties = {
  display: 'block',
  width: '100%',
  padding: '9px 12px',
  border: '1px solid var(--border,#d6dbe3)',
  borderRadius: 8,
  background: 'var(--surface,#fff)',
  color: 'inherit',
  marginTop: 5,
  fontSize: 13
};

export default function AccountPasswordSettings({ notify }: { notify: (message: string) => void }) {
  const { user } = useAuth();
  const profileKey = user?.username ? user.username.toLowerCase() : 'default';
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Resolve initial profile details based on current user
  const getInitialProfile = () => {
    const saved = hrService.getUserProfileOverride(profileKey);
    const uname = (user?.username || '').toLowerCase();
    const isHr = uname.includes('hr') || user?.roles?.includes('HR_OFFICER');
    const isDeptHead = uname.includes('dept') || user?.roles?.some(r => r.endsWith('_HEAD'));
    const isAdmin = uname.includes('admin');
    const isCfo = uname.includes('cfo') || user?.roles?.includes('CFO');
    const isCeo = uname.includes('ceo') || user?.roles?.includes('CEO');

    const defaultName = isHr
      ? 'Amina Sheikh'
      : isDeptHead
      ? 'Muhammad Usman'
      : isAdmin
      ? 'Syed Ali Shah'
      : isCfo
      ? 'Farhan Zaidi'
      : isCeo
      ? 'Mian Muhammad'
      : 'Tariq Khan';

    const defaultRole = isHr
      ? 'Talent Acquisition & HR Operations Specialist'
      : isDeptHead
      ? 'Head of Production & Plant Operations'
      : isAdmin
      ? 'Senior Administration & Facility Officer'
      : isCfo
      ? 'Chief Financial Officer (CFO)'
      : isCeo
      ? 'Group Chief Executive Officer (CEO)'
      : 'Senior Spinning Specialist';

    const defaultDept = isHr
      ? 'Human Resources'
      : isDeptHead
      ? 'Manufacturing'
      : isAdmin
      ? 'Admin & Facilities'
      : isCfo
      ? 'Finance & Accounts'
      : isCeo
      ? 'Executive Board'
      : 'Manufacturing & Operations';

    const defaultManager = isHr
      ? 'Syed Ali Shah'
      : isDeptHead || isCfo
      ? 'Mian Muhammad'
      : isAdmin
      ? 'Farhan Zaidi'
      : isCeo
      ? 'Board of Directors'
      : 'Muhammad Usman';

    return {
      name: saved.name || defaultName,
      designation: saved.designation || defaultRole,
      department: saved.department || defaultDept,
      reportsTo: saved.reportsTo || defaultManager,
      location: saved.location || 'Lahore HQ',
      email: saved.email || user?.email || `${uname || 'staff'}@arg.com`,
      phone: saved.phone || '+92 300 4829102',
      bankName: saved.bankName || 'Meezan Bank Ltd',
      avatarUrl: saved.avatarUrl || ''
    };
  };

  const [profileForm, setProfileForm] = useState(getInitialProfile);
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  useEffect(() => {
    setProfileForm(getInitialProfile());
  }, [profileKey]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setProfileForm(prev => {
        const next = { ...prev, avatarUrl: dataUrl };
        hrService.saveUserProfileOverride(profileKey, next);
        return next;
      });
      notify('Profile picture uploaded and updated.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setProfileForm(prev => {
      const next = { ...prev, avatarUrl: '' };
      hrService.saveUserProfileOverride(profileKey, next);
      return next;
    });
    notify('Profile picture removed.');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    hrService.saveUserProfileOverride(profileKey, profileForm);
    setProfileSavedMsg('Your personal profile information has been updated.');
    notify('Account profile information updated successfully.');
    setTimeout(() => setProfileSavedMsg(''), 3500);
  };

  // Password state
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setDone('');
    if (next !== confirm) {
      setError('The new password confirmation does not match.');
      return;
    }
    if (next.length < 12) {
      setError('The new password must be at least 12 characters.');
      return;
    }
    setSaving(true);
    try {
      await api<void>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: current, new_password: next })
      });
      setCurrent('');
      setNext('');
      setConfirm('');
      setDone('Password updated. Your other active sessions have been signed out.');
      notify('Password updated successfully');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update password');
      notify(e instanceof Error ? e.message : 'Could not update password');
    } finally {
      setSaving(false);
    }
  };

  const initials = (profileForm.name || 'ST')
    .split(' ')
    .map(n => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 1. PERSONAL PROFILE & PHOTO UPLOAD SECTION */}
      <section style={{ borderTop: '1px solid var(--border,#e2e8f0)', marginTop: 14, paddingTop: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 6px', fontSize: 16 }}>
          <UserCheck size={17} /> Personal Profile & Photo
        </h3>
        <p style={{ fontSize: 12.5, opacity: 0.72, marginTop: 0, marginBottom: 14 }}>
          Upload your profile photo and update your employee profile & contact details shown on your dashboard.
        </p>

        {/* Avatar Upload Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            padding: '12px 14px',
            borderRadius: 12,
            background: 'var(--surface-sunken, #f8fafc)',
            border: '1px solid var(--border, #e2e8f0)',
            marginBottom: 14
          }}
        >
          <div
            onClick={() => fileInputRef.current?.click()}
            title="Click to upload profile picture"
            style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              overflow: 'hidden',
              background: '#dbeafe',
              color: '#1e3a8a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 20,
              cursor: 'pointer',
              border: '2px solid #2563eb',
              flexShrink: 0
            }}
          >
            {profileForm.avatarUrl ? (
              <img
                src={profileForm.avatarUrl}
                alt={profileForm.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <span>{initials}</span>
            )}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ display: 'block', fontSize: 13.5 }}>{profileForm.name}</strong>
            <span style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 8 }}>
              {profileForm.designation} &middot; {profileForm.department}
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handlePhotoUpload}
              />
              <button
                type="button"
                className="button secondary"
                onClick={() => fileInputRef.current?.click()}
                style={{ padding: '5px 11px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Camera size={13} /> Upload Picture
              </button>
              {profileForm.avatarUrl && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={handleRemovePhoto}
                  style={{ padding: '5px 11px', fontSize: 12, color: '#dc2626', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <Trash2 size={13} /> Remove
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Profile Details Form */}
        <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label className="fieldLabel" style={{ margin: 0 }}>
              Full Name
              <input
                style={field}
                type="text"
                required
                value={profileForm.name}
                onChange={e => setProfileForm({ ...profileForm, name: e.target.value })}
              />
            </label>
            <label className="fieldLabel" style={{ margin: 0 }}>
              Designation / Title
              <input
                style={field}
                type="text"
                required
                value={profileForm.designation}
                onChange={e => setProfileForm({ ...profileForm, designation: e.target.value })}
              />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label className="fieldLabel" style={{ margin: 0 }}>
              Department
              <input
                style={field}
                type="text"
                value={profileForm.department}
                onChange={e => setProfileForm({ ...profileForm, department: e.target.value })}
              />
            </label>
            <label className="fieldLabel" style={{ margin: 0 }}>
              Reporting Manager
              <input
                style={field}
                type="text"
                value={profileForm.reportsTo}
                onChange={e => setProfileForm({ ...profileForm, reportsTo: e.target.value })}
              />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label className="fieldLabel" style={{ margin: 0 }}>
              Location
              <input
                style={field}
                type="text"
                value={profileForm.location}
                onChange={e => setProfileForm({ ...profileForm, location: e.target.value })}
              />
            </label>
            <label className="fieldLabel" style={{ margin: 0 }}>
              Payroll Bank
              <input
                style={field}
                type="text"
                value={profileForm.bankName}
                onChange={e => setProfileForm({ ...profileForm, bankName: e.target.value })}
              />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label className="fieldLabel" style={{ margin: 0 }}>
              Official Email
              <input
                style={field}
                type="email"
                value={profileForm.email}
                onChange={e => setProfileForm({ ...profileForm, email: e.target.value })}
              />
            </label>
            <label className="fieldLabel" style={{ margin: 0 }}>
              Phone Number
              <input
                style={field}
                type="text"
                value={profileForm.phone}
                onChange={e => setProfileForm({ ...profileForm, phone: e.target.value })}
              />
            </label>
          </div>

          {profileSavedMsg && (
            <p role="status" style={{ fontSize: 12.5, color: '#15803d', margin: '4px 0 0' }}>
              {profileSavedMsg}
            </p>
          )}

          <div>
            <button
              type="submit"
              className="button primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4 }}
            >
              <Check size={15} /> Save Profile Info
            </button>
          </div>
        </form>
      </section>

      {/* 2. CHANGE PASSWORD SECTION */}
      <section style={{ borderTop: '1px solid var(--border,#e2e8f0)', paddingTop: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 6px', fontSize: 16 }}>
          <KeyRound size={17} /> Change password
        </h3>
        <p style={{ fontSize: 12.5, opacity: 0.72, marginTop: 0 }}>
          Set a new password for this account. Use at least 12 characters.
        </p>
        <form onSubmit={submit}>
          <label className="fieldLabel">
            Current password
            <input
              style={field}
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={e => setCurrent(e.target.value)}
            />
          </label>
          <label className="fieldLabel">
            New password
            <input
              style={field}
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={1024}
              value={next}
              onChange={e => setNext(e.target.value)}
            />
          </label>
          <label className="fieldLabel">
            Confirm new password
            <input
              style={field}
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={1024}
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" style={{ fontSize: 13, color: '#b91c1c' }}>
              {error}
            </p>
          )}
          {done && (
            <p role="status" style={{ fontSize: 13, color: '#15803d' }}>
              {done}
            </p>
          )}
          <button type="submit" className="button secondary" disabled={saving}>
            {saving ? 'Saving…' : 'Save new password'}
          </button>
        </form>
      </section>
    </div>
  );
}
