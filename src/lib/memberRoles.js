import { serverTimestamp, doc, getDoc, setDoc, updateDoc, collection, onSnapshot } from 'firebase/firestore';
import { getFirebaseModules } from './firebase';
import { cloudAccessBlocked } from './demoMode';
import { ADMIN_EMAIL, STORE_ID, ROLE_KEYS, normalizeRole, normalizeUserProfile } from './roles';

const memberRef = (db, uid) => doc(db, 'stores', STORE_ID, 'members', uid);
const presenceRef = (db, uid) => doc(db, 'stores', STORE_ID, 'presence', uid);

function authUserToBaseProfile(authUser, fallback = {}) {
  const email = authUser?.email || fallback.email || '';
  const role = normalizeRole(fallback.role, email);
  return normalizeUserProfile({
    uid: authUser?.uid || fallback.uid,
    email,
    name: authUser?.displayName || fallback.name || email.split('@')[0] || 'Unknown User',
    role,
    storeId: STORE_ID,
    status: fallback.status || 'active',
    disabled: fallback.disabled === true,
  });
}

function accessError(code, message) {
  const err = new Error(message || code);
  err.code = code;
  return err;
}

export function isPendingMember(profile) {
  return profile?.status === 'pending';
}

export function isDisabledMember(profile) {
  return profile?.disabled === true || profile?.status === 'disabled';
}

export async function loadOrCreateMemberProfile(authUser, fallback = {}) {
  if (cloudAccessBlocked() || !authUser?.uid || authUser.uid === 'demo_user') {
    return authUserToBaseProfile(authUser, fallback);
  }

  const { db } = await getFirebaseModules();
  const ref = memberRef(db, authUser.uid);
  const snap = await getDoc(ref);
  const baseProfile = authUserToBaseProfile(authUser, fallback);
  const isBootstrapAdmin = String(authUser.email || '').toLowerCase() === ADMIN_EMAIL;
  let profile;

  if (snap.exists()) {
    profile = normalizeUserProfile({
      ...baseProfile,
      ...snap.data(),
      uid: authUser.uid,
      email: authUser.email || snap.data().email || baseProfile.email,
      name: snap.data().name || authUser.displayName || baseProfile.name,
      lastLoginAt: new Date().toISOString(),
    });
  } else if (isBootstrapAdmin) {
    // Bond can create his own admin member record if it is missing.
    profile = normalizeUserProfile({
      ...baseProfile,
      role: ROLE_KEYS.ADMIN,
      status: 'active',
      disabled: false,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    });
  } else {
    // New sign-ups may only request access. An admin must approve them.
    const pendingProfile = {
      uid: authUser.uid,
      email: authUser.email || baseProfile.email,
      name: fallback.name || authUser.displayName || baseProfile.name,
      role: ROLE_KEYS.MANAGER,
      roleLabel: 'Manager',
      storeId: STORE_ID,
      status: 'pending',
      disabled: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedAtServer: serverTimestamp(),
    };
    await setDoc(ref, pendingProfile, { merge: true });
    throw accessError('account-pending', 'account-pending');
  }

  if (isDisabledMember(profile) && !isPendingMember(profile)) {
    throw accessError('account-disabled', 'account-disabled');
  }

  if (isPendingMember(profile)) {
    throw accessError('account-pending', 'account-pending');
  }

  const writableProfile = {
    uid: profile.uid,
    email: profile.email,
    name: profile.name,
    role: isBootstrapAdmin ? ROLE_KEYS.ADMIN : normalizeRole(profile.role, profile.email),
    roleLabel: profile.roleLabel,
    storeId: STORE_ID,
    status: profile.status || 'active',
    disabled: profile.disabled === true,
    lastLoginAt: profile.lastLoginAt,
    updatedAt: new Date().toISOString(),
    updatedAtServer: serverTimestamp(),
  };

  await setDoc(ref, {
    ...writableProfile,
    createdAt: profile.createdAt || new Date().toISOString(),
  }, { merge: true });

  await setDoc(presenceRef(db, profile.uid), {
    uid: profile.uid,
    email: profile.email,
    name: profile.name,
    role: writableProfile.role,
    roleLabel: profile.roleLabel,
    storeId: STORE_ID,
    status: writableProfile.status,
    disabled: writableProfile.disabled,
    lastSeen: new Date().toISOString(),
    online: true,
    updatedAtServer: serverTimestamp(),
  }, { merge: true });

  return profile;
}

export async function updateMemberRole(uid, role, updatedBy = null) {
  if (cloudAccessBlocked()) return;
  const { db } = await getFirebaseModules();
  const normalizedRole = normalizeRole(role);
  const update = {
    role: normalizedRole,
    roleLabel: normalizeUserProfile({ role: normalizedRole }).roleLabel,
    updatedAt: new Date().toISOString(),
    updatedAtServer: serverTimestamp(),
    updatedBy: updatedBy ? { uid: updatedBy.uid, email: updatedBy.email, name: updatedBy.name } : null,
  };
  await updateDoc(memberRef(db, uid), update);
  await setDoc(presenceRef(db, uid), update, { merge: true });
}

export async function updateMemberStatus(uid, disabled, updatedBy = null) {
  if (cloudAccessBlocked()) return;
  const { db } = await getFirebaseModules();
  const update = {
    disabled: disabled === true,
    status: disabled ? 'disabled' : 'active',
    updatedAt: new Date().toISOString(),
    updatedAtServer: serverTimestamp(),
    updatedBy: updatedBy ? { uid: updatedBy.uid, email: updatedBy.email, name: updatedBy.name } : null,
  };
  await updateDoc(memberRef(db, uid), update);
  await setDoc(presenceRef(db, uid), update, { merge: true });
}

export async function syncMemberFromPresence(uid, presenceData = {}) {
  if (cloudAccessBlocked()) return null;
  const { db } = await getFirebaseModules();
  const existing = await getDoc(memberRef(db, uid));
  if (existing.exists()) return normalizeUserProfile({ uid, ...existing.data() });

  const email = presenceData.email || '';
  const isBootstrapAdmin = String(email).toLowerCase() === ADMIN_EMAIL;
  const role = isBootstrapAdmin ? ROLE_KEYS.ADMIN : ROLE_KEYS.MANAGER;
  const profile = normalizeUserProfile({ uid, ...presenceData, role, email });
  if (!profile?.uid) return null;

  // Presence-only accounts are imported as pending. An admin must approve them
  // before they can read or write store data.
  await setDoc(memberRef(db, uid), {
    uid: profile.uid,
    email: profile.email || '',
    name: profile.name || profile.email?.split('@')[0] || 'Unknown User',
    role,
    roleLabel: profile.roleLabel,
    storeId: STORE_ID,
    status: isBootstrapAdmin ? 'active' : 'pending',
    disabled: isBootstrapAdmin ? false : true,
    migratedFromPresence: true,
    updatedAt: new Date().toISOString(),
    updatedAtServer: serverTimestamp(),
  }, { merge: true });
  return profile;
}

export async function subscribeMembers(callback, onError) {
  if (cloudAccessBlocked()) return () => {};
  const { db } = await getFirebaseModules();
  return onSnapshot(collection(db, 'stores', STORE_ID, 'members'), snap => {
    callback(snap.docs.map(d => normalizeUserProfile({ uid: d.id, ...d.data() })));
  }, onError);
}

export function canManageRole(targetUser, actingUser) {
  const actingRole = normalizeRole(actingUser?.role, actingUser?.email);
  const targetRole = normalizeRole(targetUser?.role, targetUser?.email);
  if (actingRole !== ROLE_KEYS.ADMIN) return false;
  if (String(targetUser?.email || '').toLowerCase() === ADMIN_EMAIL) return false;
  return targetRole !== ROLE_KEYS.ADMIN;
}
