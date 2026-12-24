import { DEPARTMENTS } from './constants';
import type { EmploymentCategory, StaffDepartment } from '../types';

export interface InvitationEmailInput {
  fullName: string;
  department: StaffDepartment;
  jobTitle: string;
  employmentCategory: EmploymentCategory;
  registrationUrl: string;
  expiresAtIso: string;
  companyEmail?: string;
}

export function formatEmploymentCategoryLabel(category: EmploymentCategory): string {
  if (category === 'staff_and_driver') return 'Staff + Driver (Combined Role)';
  if (category === 'driver_only') return 'Fleet Driver';
  return 'Staff Member';
}

export function formatDepartmentLabel(department: StaffDepartment): string {
  if (department === 'none') return 'General';
  return DEPARTMENTS.find((d) => d.id === department)?.label || department.replace(/_/g, ' ');
}

export function buildInvitationEmail(input: InvitationEmailInput): {
  subject: string;
  body: string;
} {
  const deptLabel = formatDepartmentLabel(input.department);
  const roleLabel = formatEmploymentCategoryLabel(input.employmentCategory);
  const expiryText = (() => {
    try {
      return new Date(input.expiresAtIso).toLocaleString('en-KE', {
        year: 'numeric',
        month: 'long',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return input.expiresAtIso;
    }
  })();

  const subject = 'Your KIRENGA CARGO CARRIERS Staff Account Invitation';
  const body = [
    'KIRENGA CARGO CARRIERS',
    'East & Central Africa Cargo Logistics & Fleet Operations',
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    '',
    `Hello ${input.fullName},`,
    '',
    'You have been invited to create your official employee account with KIRENGA CARGO CARRIERS.',
    '',
    'ASSIGNED DETAILS',
    `• Assigned Role: ${roleLabel}`,
    `• Department: ${deptLabel}`,
    `• Job Title: ${input.jobTitle || roleLabel}`,
    `• Link Expires: ${expiryText}`,
    '',
    'Please use the private registration link below to complete your employee profile and create your account password:',
    '',
    input.registrationUrl,
    '',
    'IMPORTANT SECURITY NOTES',
    '• This invitation link is personal, single-use, and expires automatically on the date above.',
    '• Please do not forward or share this link with anyone.',
    input.employmentCategory === 'driver_only' || input.employmentCategory === 'staff_and_driver'
      ? '• After registering, please upload your driving licence and verification documents. Delivery assignments unlock after administrator approval.'
      : '• Once registered, sign in with your email and password to access your authorized Kirenga Workplace.',
    '',
    'If you did not expect this invitation, please disregard this email or contact our administration team.',
    '',
    'Best regards,',
    'KIRENGA CARGO CARRIERS Administration',
    input.companyEmail || 'kirengacargocarriers@gmail.com',
    'Nairobi, Kenya | Uganda | Tanzania | Rwanda | DRC',
  ].join('\n');

  return { subject, body };
}
