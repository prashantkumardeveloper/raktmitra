import { BLOOD_GROUPS, BLOOD_GROUP_LABELS, type BloodComponent, type BloodGroup } from './types.js';

/**
 * Medically reviewed Red Blood Cell (RBC) compatibility matrix.
 * Key = Recipient Blood Group
 * Value = Compatible Donor Blood Groups for Packed Red Blood Cells / Whole Blood RBC transfusion.
 *
 * IMPORTANT: RBC compatibility MUST NOT be applied to Plasma or Platelets.
 */
export const RBC_RECIPIENT_COMPATIBLE_DONORS: Record<BloodGroup, readonly BloodGroup[]> = {
  O_NEG: ['O_NEG'],
  O_POS: ['O_NEG', 'O_POS'],
  A_NEG: ['O_NEG', 'A_NEG'],
  A_POS: ['O_NEG', 'O_POS', 'A_NEG', 'A_POS'],
  B_NEG: ['O_NEG', 'B_NEG'],
  B_POS: ['O_NEG', 'O_POS', 'B_NEG', 'B_POS'],
  AB_NEG: ['O_NEG', 'A_NEG', 'B_NEG', 'AB_NEG'],
  AB_POS: ['O_NEG', 'O_POS', 'A_NEG', 'A_POS', 'B_NEG', 'B_POS', 'AB_NEG', 'AB_POS'],
} as const;

/**
 * Separate Fresh Frozen Plasma (FFP) ABO compatibility matrix.
 * Plasma compatibility is the inverse of RBC ABO compatibility (AB is universal plasma donor).
 * Rh factor is tracked separately per institutional blood-bank protocol.
 */
export const PLASMA_RECIPIENT_COMPATIBLE_DONORS: Record<BloodGroup, readonly BloodGroup[]> = {
  AB_POS: ['AB_POS', 'AB_NEG'],
  AB_NEG: ['AB_POS', 'AB_NEG'],
  A_POS: ['A_POS', 'A_NEG', 'AB_POS', 'AB_NEG'],
  A_NEG: ['A_POS', 'A_NEG', 'AB_POS', 'AB_NEG'],
  B_POS: ['B_POS', 'B_NEG', 'AB_POS', 'AB_NEG'],
  B_NEG: ['B_POS', 'B_NEG', 'AB_POS', 'AB_NEG'],
  O_POS: [...BLOOD_GROUPS],
  O_NEG: [...BLOOD_GROUPS],
} as const;

export function getCompatibleDonorGroups(
  recipientGroup: BloodGroup,
  component: BloodComponent = 'RBC',
): readonly BloodGroup[] {
  if (component === 'RBC') {
    return RBC_RECIPIENT_COMPATIBLE_DONORS[recipientGroup];
  }
  if (component === 'PLASMA') {
    return PLASMA_RECIPIENT_COMPATIBLE_DONORS[recipientGroup];
  }
  // Platelet compatibility depends on ABO plasma compatibility, Rh status, and apheresis protocol;
  // never fall back blindly to RBC compatibility. Require exact group unless blood bank overrides.
  return [recipientGroup];
}

export function isCompatibleDonation(
  donorGroup: BloodGroup,
  recipientGroup: BloodGroup,
  component: BloodComponent = 'RBC',
): boolean {
  return getCompatibleDonorGroups(recipientGroup, component).includes(donorGroup);
}

export function getCompatibleRecipientGroupsForDonor(
  donorGroup: BloodGroup,
  component: BloodComponent = 'RBC',
): BloodGroup[] {
  return BLOOD_GROUPS.filter((recipient) =>
    getCompatibleDonorGroups(recipient, component).includes(donorGroup),
  );
}

export function formatBloodGroup(group: BloodGroup): string {
  return BLOOD_GROUP_LABELS[group];
}

export function parseBloodGroupLabel(label: string): BloodGroup | null {
  const normalized = label.trim().toUpperCase();
  const entry = Object.entries(BLOOD_GROUP_LABELS).find(
    ([code, text]) => code === normalized || text.toUpperCase() === normalized,
  );
  return entry ? (entry[0] as BloodGroup) : null;
}
