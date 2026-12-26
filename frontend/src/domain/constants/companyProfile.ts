/**
 * SalonSys SaaS Platform Portal — Verified Corporate Company Profile
 *
 * Configured corporate details for iSysware Technologies (Pvt) Ltd.
 * Printable documents and financial statements reference these verified fields
 * rather than arbitrary or unverified strings.
 */

export interface CompanyProfile {
  legalName: string;
  tradeName: string;
  supportEmail: string;
  operatingPortal: string;
  jurisdiction: string;
  country: string;
  registeredAddress?: string;
  phone?: string;
  website?: string;
  logoUrl?: string;
  taxNumberNTN?: string;
  registrationNumberSTRN?: string;
  isVerifiedCorporate?: boolean;
}

export const CONFIGURED_COMPANY_PROFILE: CompanyProfile = {
  legalName: 'iSysware Technologies (Pvt) Ltd',
  tradeName: 'SalonSys',
  supportEmail: 'support@salonsys.pk',
  operatingPortal: 'SalonSys SaaS Master Administration Platform',
  jurisdiction: 'Federal Capital Territory, Islamabad',
  country: 'Pakistan',
  // Note: Specific physical building registration is kept unverified and omitted
  // from public documents until verified government incorporation is configured.
};
