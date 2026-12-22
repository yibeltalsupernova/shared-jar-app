import { supabase } from './supabase';

export type Household = {
  id: string;
  name: string;
  currency: string;
  pay_cadence: 'weekly' | 'biweekly' | 'monthly';
  owner_user_id: string;
  created_at: string;
};
export type Membership = {
  id: string;
  household_id: string;
  user_id: string;
  display_name: string;
  role: 'owner' | 'member';
  status: 'active' | 'removed';
  joined_at: string;
};
export type HouseholdWithMembership = { household: Household; membership: Membership };

export async function getActiveHouseholds(userId: string): Promise<HouseholdWithMembership[]> {
  const memberships = await supabase.selectRows<Membership[]>('members', {
    user_id: `eq.${userId}`, status: 'eq.active', order: 'joined_at.desc',
  });
  if (!memberships.length) return [];
  const ids = [...new Set(memberships.map((item) => item.household_id))];
  const households = await supabase.selectRows<Household[]>('households', {
    id: `in.(${ids.join(',')})`, order: 'created_at.desc',
  });
  const byId = new Map(households.map((item) => [item.id, item]));
  return memberships.flatMap((membership) => {
    const household = byId.get(membership.household_id);
    return household ? [{ household, membership }] : [];
  });
}
export async function getActiveMembers(householdId: string): Promise<Membership[]> {
  return supabase.selectRows<Membership[]>('members', {
    household_id: `eq.${householdId}`, status: 'eq.active', order: 'joined_at.asc',
  });
}
export async function createHousehold(input: { name: string; currency: string; payCadence: string; displayName: string }) {
  return supabase.rpc<string>('create_household', {
    p_name: input.name.trim(),
    p_currency: input.currency.trim().toUpperCase(),
    p_pay_cadence: input.payCadence,
    p_display_name: input.displayName.trim(),
  });
}
export async function createHouseholdInvitation(householdId: string, invitedEmail: string) {
  return supabase.rpc<string>('create_household_invitation', {
    p_household_id: householdId,
    p_invited_email: invitedEmail.trim() || null,
  });
}
export async function acceptHouseholdInvitation(token: string, displayName: string) {
  return supabase.rpc<string>('accept_household_invitation', {
    p_token: token,
    p_display_name: displayName.trim(),
  });
}
export function invitationErrorMessage(message: string) {
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid invitation') || normalized.includes('expired') || normalized.includes('already used') || normalized.includes('revoked')) {
    return 'This invitation is no longer valid. Ask the household owner for a new invitation link.';
  }
  if (normalized.includes('email does not match')) {
    return 'This invitation was sent to a different email address. Sign in with the invited account or ask for a new invitation.';
  }
  if (normalized.includes('already has a membership')) {
    return 'This account already has a membership record for this household.';
  }
  if (normalized.includes('authentication required') || normalized.includes('sign in')) {
    return 'Your session has expired. Sign in again, then reopen the invitation link.';
  }
  return 'We could not accept this invitation. Check the link and try again, or ask the household owner for help.';
}
