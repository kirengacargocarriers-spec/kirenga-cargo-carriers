import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  Package,
  Search,
  ShieldCheck,
  Truck,
  UserCircle2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { formatKes, LICENCE_CLASSES, SHIPMENT_STATUSES } from '../../lib/constants';
import {
  addShipmentPhotoUrl,
  assignValidatedDispatch,
  convertBookingToShipment,
  createIncidentReport,
  fetchBookingsForAdmin,
  fetchDriverAssignmentsForUser,
  fetchDriverProfileByUid,
  fetchDriverProfiles,
  fetchInvoices,
  fetchPayments,
  fetchShipmentsForAdmin,
  fetchShipmentsForDriver,
  fetchStaff,
  fetchStaffByUid,
  fetchTickets,
  fetchVehicles,
  updateOwnDriverSubmission,
  updateOwnStaffDetails,
  updateShipmentStatus,
  updateTicketStatus,
  validateDispatchEligibility,
  verifyPendingPayment,
} from '../../lib/dataService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { formatDepartmentLabel, formatEmploymentCategoryLabel } from '../../lib/invitationEmail';
import { FileUploader } from '../shared/FileUploader';
import type {
  CargoBooking,
  DriverAssignment,
  DriverDocumentRef,
  DriverProfile,
  FileMetadata,
  IncidentReport,
  Invoice,
  Payment,
  Shipment,
  ShipmentStatus,
  StaffRecord,
  SupportTicket,
  UserAccount,
  Vehicle,
  WebsiteSettings,
} from '../../types';
import { DashboardShell, type NavItem } from '../shared/DashboardShell';
import { StatusText } from '../shared/StatusText';
import { TrackingLookup } from '../shared/TrackingLookup';
import {
  type GmailComposePreset,
  GmailWorkspacePanel,
} from './shared/GmailWorkspacePanel';

interface StaffPortalProps {
  account: UserAccount;
  settings: WebsiteSettings;
  onGoPublic: () => void;
  onLogout: () => void;
}

const DRIVER_STATUSES: ShipmentStatus[] = [
  'Cargo Collected',
  'In Transit',
  'At Destination Facility',
  'Out for Delivery',
  'Delivered',
  'On Hold',
];

export const StaffPortal: React.FC<StaffPortalProps> = ({
  account,
  settings,
  onGoPublic,
  onLogout,
}) => {
  const { firebaseUser, resendVerificationEmail, refreshAccount } = useAuth();
  const perms = account.permissions || [];
  const hasPerm = (id: string) => perms.includes(id);

  // Unified dual-role awareness: Staff Only, Driver Only, or Combined Staff + Driver
  const hasDriverRole =
    Boolean(account.roleAssignments?.driverEnabled) ||
    account.department === 'drivers' ||
    account.employmentCategory === 'driver_only' ||
    account.employmentCategory === 'staff_and_driver';

  const hasStaffRole =
    account.roleAssignments?.staffEnabled !== false &&
    account.employmentCategory !== 'driver_only' &&
    account.department !== 'drivers';

  const isDriverOnly = hasDriverRole && !hasStaffRole;

  const canOps =
    hasStaffRole &&
    (['operations', 'dispatch', 'warehouse', 'management', 'fleet_management', 'documentation'].includes(account.department) ||
      hasPerm('shipments.view') ||
      hasPerm('bookings.manage') ||
      hasPerm('dispatch.manage'));
  const canDispatch =
    hasStaffRole &&
    (['dispatch', 'operations', 'management', 'fleet_management'].includes(account.department) ||
      hasPerm('dispatch.manage'));
  const canFinance =
    hasStaffRole &&
    (['finance', 'management'].includes(account.department) ||
      hasPerm('finance.view') ||
      hasPerm('finance.verify'));
  const canSupport =
    hasStaffRole &&
    (['customer_support', 'operations', 'management'].includes(account.department) ||
      hasPerm('support.manage'));
  const canEmail =
    hasStaffRole &&
    (['customer_support', 'operations', 'finance', 'management', 'documentation'].includes(account.department) ||
      hasPerm('email.access'));

  const navItems: NavItem[] = [
    { id: 'overview', label: 'My Overview', icon: LayoutDashboard, group: 'Personal' },
    { id: 'profile', label: 'My Profile', icon: UserCircle2, group: 'Personal' },
    ...(hasDriverRole
      ? [
          { id: 'driver_workspace', label: 'Driver Workspace', icon: Truck, group: 'Driver' },
          { id: 'shipments', label: 'Assigned Deliveries', icon: Package, group: 'Driver' },
        ]
      : [{ id: 'shipments', label: 'Shipments', icon: Package, group: 'Operations' }]),
    ...(canOps ? [{ id: 'bookings', label: 'Bookings', icon: ClipboardList, group: 'Operations' }] : []),
    ...(canDispatch ? [{ id: 'dispatch', label: 'Validated Dispatch', icon: ShieldCheck, group: 'Operations' }] : []),
    ...(canFinance ? [{ id: 'finance', label: 'Payments & Invoices', icon: CreditCard, group: 'Finance' }] : []),
    ...(canSupport ? [{ id: 'support', label: 'Support Tickets', icon: LifeBuoy, group: 'Support' }] : []),
    ...(canEmail ? [{ id: 'gmail', label: 'Email (Gmail)', icon: Mail, group: 'Communications' }] : []),
    { id: 'track', label: 'Track Shipment', icon: Search, group: 'Tools' },
  ];

  const [tab, setTab] = useState('overview');
  const [gmailPreset, setGmailPreset] = useState<GmailComposePreset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);

  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [bookings, setBookings] = useState<CargoBooking[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [driverProfiles, setDriverProfiles] = useState<DriverProfile[]>([]);
  const [allStaff, setAllStaff] = useState<StaffRecord[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [myStaffRecord, setMyStaffRecord] = useState<StaffRecord | null>(null);
  const [myDriverProfile, setMyDriverProfile] = useState<DriverProfile | null>(null);
  const [myAssignments, setMyAssignments] = useState<DriverAssignment[]>([]);

  // My Profile edit state
  const [profName, setProfName] = useState(account.displayName || '');
  const [profPhone, setProfPhone] = useState(account.phone || '');
  const [profPhoto, setProfPhoto] = useState(account.photoUrl || '');
  const [profAddress, setProfAddress] = useState('');
  const [profEmergName, setProfEmergName] = useState('');
  const [profEmergPhone, setProfEmergPhone] = useState('');
  const [savingProf, setSavingProf] = useState(false);

  // Driver self-verification state
  const [drvLicNum, setDrvLicNum] = useState('');
  const [drvLicClass, setDrvLicClass] = useState<string>(LICENCE_CLASSES[3]);
  const [drvLicExp, setDrvLicExp] = useState('');
  const [drvExpYrs, setDrvExpYrs] = useState('0');
  const [drvDocs, setDrvDocs] = useState<DriverDocumentRef[]>([]);
  const [drvDocType, setDrvDocType] = useState<DriverDocumentRef['docType']>('licence');
  const [savingDriver, setSavingDriver] = useState(false);

  // Incident report state
  const [incTrack, setIncTrack] = useState('');
  const [incType, setIncType] = useState<IncidentReport['incidentType']>('Delay');
  const [incLoc, setIncLoc] = useState('');
  const [incDesc, setIncDesc] = useState('');
  const [submittingInc, setSubmittingInc] = useState(false);

  // Validated dispatch form state
  const [dispShipId, setDispShipId] = useState('');
  const [dispVehId, setDispVehId] = useState('');
  const [dispDrvId, setDispDrvId] = useState('');
  const [dispErrors, setDispErrors] = useState<string[]>([]);

  // Shipment status update state
  const [activeShipment, setActiveShipment] = useState<Shipment | null>(null);
  const [nextStatus, setNextStatus] = useState<ShipmentStatus>('In Transit');
  const [locationText, setLocationText] = useState('');
  const [statusNotes, setStatusNotes] = useState('');
  const [podMeta, setPodMeta] = useState<{ id: string; fileUrl: string; fileName: string } | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [staffRec, sh] = await Promise.all([
        fetchStaffByUid(account.uid),
        isDriverOnly ? fetchShipmentsForDriver(account.uid) : fetchShipmentsForAdmin(),
      ]);
      setMyStaffRecord(staffRec);
      setShipments(sh);

      if (staffRec) {
        setProfName(staffRec.fullName || account.displayName || '');
        setProfPhone(staffRec.phone || account.phone || '');
        setProfPhoto(staffRec.photoUrl || account.photoUrl || '');
        setProfAddress(staffRec.residentialAddress || '');
        setProfEmergName(staffRec.emergencyContactName || '');
        setProfEmergPhone(staffRec.emergencyContactPhone || '');
      }

      if (hasDriverRole) {
        const [dp, asgn] = await Promise.all([
          fetchDriverProfileByUid(account.uid),
          fetchDriverAssignmentsForUser(account.uid),
        ]);
        setMyDriverProfile(dp);
        setMyAssignments(asgn);
        if (dp) {
          setDrvLicNum(dp.licenceNumber || '');
          setDrvLicClass(dp.licenceClass || LICENCE_CLASSES[3]);
          setDrvLicExp(dp.licenceExpiry || '');
          setDrvExpYrs(String(dp.yearsExperience || 0));
          setDrvDocs(dp.documents || []);
        }
      }

      if (canOps) {
        setBookings(await fetchBookingsForAdmin());
      }
      if (canDispatch) {
        const [vh, dps, stfs] = await Promise.all([
          fetchVehicles(),
          fetchDriverProfiles(),
          fetchStaff(),
        ]);
        setVehicles(vh);
        setDriverProfiles(dps);
        setAllStaff(stfs);
      }
      if (canFinance) {
        const [inv, pay] = await Promise.all([fetchInvoices(), fetchPayments()]);
        setInvoices(inv);
        setPayments(pay);
      }
      if (canSupport) {
        setTickets(await fetchTickets());
      }
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    }
  }, [account.displayName, account.phone, account.photoUrl, account.uid, canDispatch, canFinance, canOps, canSupport, hasDriverRole, isDriverOnly]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const roleBadgeLabel =
    hasDriverRole && hasStaffRole
      ? 'Staff + Driver'
      : isDriverOnly
      ? 'Fleet Driver'
      : 'Staff Member';

  return (
    <DashboardShell
      account={account}
      workspaceTitle={`${roleBadgeLabel} · ${formatDepartmentLabel(account.department)}`}
      navItems={navItems}
      activeTab={tab}
      onSelectTab={(id) => {
        setTab(id);
        setNotice(null);
        setError(null);
      }}
      onGoPublic={onGoPublic}
      onLogout={onLogout}
      companyName={settings.companyName}
      logoUrl={settings.logoUrl}
    >
      {/* Email verification reminder banner */}
      {firebaseUser && !firebaseUser.emailVerified && (
        <div className="mb-4 rounded-[18px] bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
          <span>
            Please verify your email address (<strong>{firebaseUser.email}</strong>) to unlock live shipment status updates and dispatch actions.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await resendVerificationEmail();
                setVerificationSent(true);
              }}
              className="rounded-full bg-amber-900 text-amber-50 px-3 py-1 text-[11px] font-semibold"
            >
              {verificationSent ? 'Email Sent' : 'Resend Link'}
            </button>
            <button
              type="button"
              onClick={() => void refreshAccount()}
              className="rounded-full border border-amber-700/40 px-3 py-1 text-[11px] font-semibold"
            >
              I Verified
            </button>
          </div>
        </div>
      )}

      {error && <div className="mb-4 p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-[16px]">{error}</div>}
      {notice && <div className="mb-4 p-3.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-[16px]">{notice}</div>}

      {/* Overview Tab */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="rounded-[22px] bg-gradient-to-br from-[#0B0B0B] via-[#2A080A] to-[#0E1626] text-white p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {profPhoto ? (
                <img src={profPhoto} alt={account.displayName} className="w-14 h-14 rounded-full object-cover border-2 border-[#D4AF37]" />
              ) : (
                <div className="w-14 h-14 rounded-full bg-[#380808] border border-[#D4AF37]/60 flex items-center justify-center font-brand text-xl text-[#F4D58A]">
                  {account.displayName.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#F4D58A] font-semibold">{roleBadgeLabel}</p>
                <h2 className="font-brand text-xl">{account.displayName}</h2>
                <p className="text-xs text-white/75">
                  {account.jobTitle || myStaffRecord?.jobTitle || 'Employee'} · {formatDepartmentLabel(account.department)}
                  {myStaffRecord?.employeeCode ? ` · ${myStaffRecord.employeeCode}` : ''}
                </p>
              </div>
            </div>
            {hasDriverRole && myDriverProfile && (
              <span
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                  myDriverProfile.verificationStatus === 'Approved'
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                }`}
              >
                Driver: {myDriverProfile.verificationStatus}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-[20px] p-5">
              <p className="text-xs text-slate-500">{isDriverOnly ? 'Assigned Trips' : 'Active Shipments'}</p>
              <p className="text-2xl font-mono font-semibold text-[#07111F] tabular-nums mt-1">{shipments.length}</p>
            </div>
            {hasDriverRole && (
              <div className="bg-white border border-slate-200 rounded-[20px] p-5">
                <p className="text-xs text-slate-500">My Dispatch Assignments</p>
                <p className="text-2xl font-mono font-semibold text-[#650F12] tabular-nums mt-1">{myAssignments.length}</p>
              </div>
            )}
            {canOps && (
              <div className="bg-white border border-slate-200 rounded-[20px] p-5">
                <p className="text-xs text-slate-500">Pending Bookings</p>
                <p className="text-2xl font-mono font-semibold text-[#07111F] tabular-nums mt-1">
                  {bookings.filter((b) => b.status === 'Booking Received').length}
                </p>
              </div>
            )}
            {canFinance && (
              <div className="bg-white border border-slate-200 rounded-[20px] p-5">
                <p className="text-xs text-slate-500">Payments Awaiting Verification</p>
                <p className="text-2xl font-mono font-semibold text-[#07111F] tabular-nums mt-1">
                  {payments.filter((p) => p.status === 'pending_verification').length}
                </p>
              </div>
            )}
            {canSupport && (
              <div className="bg-white border border-slate-200 rounded-[20px] p-5">
                <p className="text-xs text-slate-500">Open Support Tickets</p>
                <p className="text-2xl font-mono font-semibold text-[#07111F] tabular-nums mt-1">
                  {tickets.filter((t) => t.status === 'Open').length}
                </p>
              </div>
            )}
          </div>

          {(account.responsibilities || myStaffRecord?.responsibilities || []).length > 0 && (
            <div className="bg-white border border-slate-200 rounded-[20px] p-5">
              <h3 className="text-sm font-bold text-[#07111F] mb-3">My Assigned Responsibilities</h3>
              <div className="flex flex-wrap gap-2">
                {(account.responsibilities || myStaffRecord?.responsibilities || []).map((r, i) => (
                  <span key={i} className="rounded-full bg-[#FDF8EB] border border-[#D4AF37]/40 px-3 py-1 text-xs text-[#6B500D]">
                    {r}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* My Profile Tab */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-[22px] p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#07111F]">Profile Photograph</h3>
            <FileUploader
              category="profile_photo"
              label="Upload Employee Photo"
              helperText="JPEG, PNG or WebP (max 5 MB)."
              dark={false}
              previewShape="circle"
              entityType="staff"
              entityId={myStaffRecord?.id || account.uid}
              currentUrl={profPhoto}
              onUploaded={(meta: FileMetadata) => setProfPhoto(meta.fileUrl)}
              onDeleted={() => setProfPhoto('')}
            />
            <div className="pt-2 border-t border-slate-200 text-xs space-y-1.5 text-slate-600">
              <p><strong className="text-slate-900">Role:</strong> {formatEmploymentCategoryLabel(account.employmentCategory || 'staff_only')}</p>
              <p><strong className="text-slate-900">Department:</strong> {formatDepartmentLabel(account.department)}</p>
              <p><strong className="text-slate-900">Email:</strong> <span className="font-mono">{account.email}</span></p>
              {myStaffRecord?.employeeCode && (
                <p><strong className="text-slate-900">Employee ID:</strong> <span className="font-mono">{myStaffRecord.employeeCode}</span></p>
              )}
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!myStaffRecord?.id) return;
              setSavingProf(true);
              setError(null);
              try {
                await updateOwnStaffDetails(myStaffRecord.id, account.uid, {
                  fullName: profName.trim(),
                  phone: profPhone.trim(),
                  photoUrl: profPhoto || undefined,
                  residentialAddress: profAddress.trim() || undefined,
                  emergencyContactName: profEmergName.trim() || undefined,
                  emergencyContactPhone: profEmergPhone.trim() || undefined,
                });
                await refreshAccount();
                setNotice('Your profile details have been saved.');
              } catch (err) {
                setError(getFriendlyErrorMessage(err));
              } finally {
                setSavingProf(false);
              }
            }}
            className="lg:col-span-2 bg-white border border-slate-200 rounded-[22px] p-6 space-y-4"
          >
            <h3 className="text-sm font-bold text-[#07111F]">Personal & Emergency Contact Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Full Name</label>
                <input required value={profName} onChange={(e) => setProfName(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Phone Number</label>
                <input required value={profPhone} onChange={(e) => setProfPhone(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Residential Address</label>
                <input value={profAddress} onChange={(e) => setProfAddress(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Emergency Contact Name</label>
                <input value={profEmergName} onChange={(e) => setProfEmergName(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Emergency Contact Phone</label>
                <input value={profEmergPhone} onChange={(e) => setProfEmergPhone(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              </div>
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={savingProf || !myStaffRecord?.id} className="px-5 py-2.5 rounded-[14px] bg-[#080808] text-[#F4D58A] text-xs font-semibold disabled:opacity-60">
                {savingProf ? 'Saving…' : 'Save Personal Details'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Driver Workspace Tab */}
      {tab === 'driver_workspace' && hasDriverRole && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-[22px] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#07111F]">Driver Verification & Credentials</h2>
                <p className="text-xs text-slate-500">
                  Delivery assignments unlock automatically once an administrator approves your licence and documents.
                </p>
              </div>
              <span
                className={`rounded-full px-3.5 py-1 text-xs font-semibold border ${
                  myDriverProfile?.verificationStatus === 'Approved'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : myDriverProfile?.verificationStatus === 'Rejected' || myDriverProfile?.verificationStatus === 'Suspended'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {myDriverProfile?.verificationStatus || 'Pending Verification'}
              </span>
            </div>

            {myDriverProfile?.verificationNotes && (
              <div className="rounded-[14px] bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-700">
                <strong>Admin note:</strong> {myDriverProfile.verificationNotes}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-[16px] bg-slate-50 border border-slate-200 p-4">
                <p className="text-slate-500">Availability</p>
                <p className="font-semibold text-[#07111F] mt-1">{myDriverProfile?.availability || 'Off Duty'}</p>
              </div>
              <div className="rounded-[16px] bg-slate-50 border border-slate-200 p-4">
                <p className="text-slate-500">Assigned Vehicle</p>
                <p className="font-mono font-semibold text-[#07111F] mt-1">{myDriverProfile?.assignedVehiclePlate || 'Not assigned'}</p>
              </div>
              <div className="rounded-[16px] bg-slate-50 border border-slate-200 p-4">
                <p className="text-slate-500">Active Trips</p>
                <p className="font-mono font-semibold text-[#07111F] mt-1">{myAssignments.length}</p>
              </div>
            </div>

            {myDriverProfile && myDriverProfile.verificationStatus !== 'Approved' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!myDriverProfile.id) return;
                  setSavingDriver(true);
                  setError(null);
                  try {
                    await updateOwnDriverSubmission(myDriverProfile.id, {
                      phone: profPhone.trim() || undefined,
                      licenceNumber: drvLicNum.trim(),
                      licenceClass: drvLicClass,
                      licenceExpiry: drvLicExp,
                      yearsExperience: Number(drvExpYrs || 0),
                      documents: drvDocs,
                    });
                    setNotice('Driver credentials and documents submitted for administrator verification.');
                    await loadData();
                  } catch (err) {
                    setError(getFriendlyErrorMessage(err));
                  } finally {
                    setSavingDriver(false);
                  }
                }}
                className="pt-4 border-t border-slate-200 space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input required placeholder="Licence Number" value={drvLicNum} onChange={(e) => setDrvLicNum(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs" />
                  <select value={drvLicClass} onChange={(e) => setDrvLicClass(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs bg-white">
                    {LICENCE_CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input required type="date" value={drvLicExp} onChange={(e) => setDrvLicExp(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs" />
                  <input type="number" min={0} max={60} placeholder="Years experience" value={drvExpYrs} onChange={(e) => setDrvExpYrs(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
                  <select value={drvDocType} onChange={(e) => setDrvDocType(e.target.value as DriverDocumentRef['docType'])} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs bg-white">
                    <option value="licence">Driving Licence</option>
                    <option value="national_id">National ID / Passport</option>
                    <option value="psv_badge">PSV / Commercial Endorsement</option>
                    <option value="good_conduct">Good Conduct Certificate</option>
                    <option value="medical">Medical Clearance</option>
                  </select>
                  <div className="md:col-span-2">
                    <FileUploader
                      category="driver_doc"
                      label="Upload Driver Document"
                      helperText="PDF, JPEG, PNG or WebP (max 8 MB)."
                      dark={false}
                      compact
                      entityType="driver_profile"
                      entityId={myDriverProfile.id}
                      onUploaded={(meta) => {
                        setDrvDocs((prev) => [
                          ...prev,
                          {
                            fileId: meta.id,
                            fileName: meta.fileName,
                            fileUrl: meta.fileUrl,
                            docType: drvDocType,
                            uploadedAt: new Date().toISOString(),
                          },
                        ]);
                      }}
                    />
                  </div>
                </div>

                {drvDocs.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {drvDocs.map((d) => (
                      <span key={d.fileId} className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-[11px] text-slate-700">
                        {d.fileName} ({d.docType})
                      </span>
                    ))}
                  </div>
                )}

                <button type="submit" disabled={savingDriver} className="px-5 py-2.5 rounded-[14px] bg-[#080808] text-[#F4D58A] text-xs font-semibold">
                  {savingDriver ? 'Submitting…' : 'Submit for Verification'}
                </button>
              </form>
            )}
          </div>

          {/* Assigned Trips */}
          <div className="bg-white border border-slate-200 rounded-[22px] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-[#07111F]">My Dispatch Assignments ({myAssignments.length})</h3>
            </div>
            {myAssignments.length === 0 ? (
              <div className="p-8 text-sm text-slate-500">No active dispatch assignments yet.</div>
            ) : (
              <div className="divide-y divide-slate-200">
                {myAssignments.map((asgn) => (
                  <div key={asgn.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-sm font-bold text-[#07111F]">{asgn.trackingNumber}</p>
                      <p className="text-xs text-slate-600">{asgn.originLabel} → {asgn.destinationLabel} · Vehicle: {asgn.vehiclePlate}</p>
                      {asgn.pickupInstructions && <p className="text-[11px] text-slate-500 mt-1">Pickup: {asgn.pickupInstructions}</p>}
                      {asgn.deliveryInstructions && <p className="text-[11px] text-slate-500">Delivery: {asgn.deliveryInstructions}</p>}
                    </div>
                    <StatusText value={asgn.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Report Delay / Breakdown / Incident */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmittingInc(true);
              setError(null);
              try {
                await createIncidentReport(account, {
                  trackingNumber: incTrack.trim().toUpperCase(),
                  incidentType: incType,
                  location: incLoc.trim(),
                  description: incDesc.trim(),
                });
                setNotice('Incident / delay report submitted to Dispatch & Administration.');
                setIncTrack('');
                setIncLoc('');
                setIncDesc('');
              } catch (err) {
                setError(getFriendlyErrorMessage(err));
              } finally {
                setSubmittingInc(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-[22px] p-6 space-y-4"
          >
            <h3 className="text-sm font-bold text-[#07111F] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#650F12]" />
              Report Delay, Breakdown, or Delivery Incident
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input required placeholder="Tracking Number (e.g. KCC-26-...)" value={incTrack} onChange={(e) => setIncTrack(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs" />
              <select value={incType} onChange={(e) => setIncType(e.target.value as IncidentReport['incidentType'])} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs bg-white">
                <option value="Delay">Transit Delay</option>
                <option value="Breakdown">Vehicle Breakdown</option>
                <option value="Customs Hold">Border / Customs Hold</option>
                <option value="Damage">Damaged Cargo</option>
                <option value="Accident">Road Incident</option>
                <option value="Other">Other</option>
              </select>
              <input required placeholder="Current Location" value={incLoc} onChange={(e) => setIncLoc(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs" />
            </div>
            <textarea required rows={2} placeholder="Describe the situation and any assistance needed…" value={incDesc} onChange={(e) => setIncDesc(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs" />
            <button type="submit" disabled={submittingInc} className="px-5 py-2.5 rounded-[14px] bg-[#650F12] text-white text-xs font-semibold">
              {submittingInc ? 'Submitting…' : 'Submit Incident Report'}
            </button>
          </form>
        </div>
      )}

      {/* Shipments / Assigned Deliveries Tab */}
      {tab === 'shipments' && (
        <div className="space-y-6">
          {activeShipment && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  await updateShipmentStatus(
                    account,
                    activeShipment,
                    nextStatus,
                    locationText,
                    statusNotes,
                    'operational_update',
                    podMeta?.fileUrl || undefined
                  );
                  setNotice(`Updated ${activeShipment.trackingNumber} to ${nextStatus}.`);
                  setActiveShipment(null);
                  setLocationText('');
                  setStatusNotes('');
                  setPodMeta(null);
                  await loadData();
                } catch (err) {
                  setError(getFriendlyErrorMessage(err));
                }
              }}
              className="bg-white border border-slate-200 rounded-[22px] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#07111F]">
                  Update Status — <span className="font-mono">{activeShipment.trackingNumber}</span>
                </h2>
                <button type="button" onClick={() => setActiveShipment(null)} className="text-xs text-slate-500 hover:underline">
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as ShipmentStatus)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm bg-white">
                  {(isDriverOnly ? DRIVER_STATUSES : SHIPMENT_STATUSES).map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <input required placeholder="Current verified location" value={locationText} onChange={(e) => setLocationText(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm" />
                <input placeholder="Operational note" value={statusNotes} onChange={(e) => setStatusNotes(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FileUploader
                  category="pod"
                  label="Proof of delivery (optional)"
                  helperText="Signed note or delivery photo (PNG, JPG, WEBP, PDF)."
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  maxMb={10}
                  dark={false}
                  compact
                  shipmentId={activeShipment.id}
                  entityType="shipment_pod"
                  entityId={activeShipment.id}
                  currentUrl={podMeta?.fileUrl || activeShipment.proofOfDeliveryUrl}
                  currentFileId={podMeta?.id}
                  currentFileName={podMeta?.fileName}
                  onUploaded={(meta) =>
                    setPodMeta({ id: meta.id, fileUrl: meta.fileUrl, fileName: meta.fileName })
                  }
                  onDeleted={() => setPodMeta(null)}
                />
                <FileUploader
                  category="shipment_photo"
                  label="Shipment photo (optional)"
                  helperText="Attach cargo condition or seal photo."
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  maxMb={8}
                  dark={false}
                  compact
                  shipmentId={activeShipment.id}
                  entityType="shipment_photo"
                  entityId={activeShipment.id}
                  onUploaded={async (meta) => {
                    if (activeShipment.id) {
                      await addShipmentPhotoUrl(account, activeShipment.id, meta.fileUrl);
                      setNotice(`Attached photo to ${activeShipment.trackingNumber}.`);
                      await loadData();
                    }
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-4">
                <p className="text-[11px] text-slate-500">
                  Recorded strictly as a verified operational update, not simulated live GPS telemetry.
                </p>
                <button type="submit" className="px-5 py-2.5 bg-[#07111F] text-white text-sm font-semibold rounded-[14px] whitespace-nowrap">
                  Save status update
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-[22px] overflow-hidden">
            {shipments.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">
                {isDriverOnly ? 'No shipments currently assigned to your driver account.' : 'No shipments recorded yet.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Tracking</th>
                      <th className="px-5 py-3">Route</th>
                      <th className="px-5 py-3">Vehicle / Driver</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {shipments.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono font-semibold">{s.trackingNumber}</td>
                        <td className="px-5 py-3">{s.originCity} → {s.destinationCity}</td>
                        <td className="px-5 py-3 text-xs text-slate-600">
                          {s.assignedVehiclePlate || 'Unassigned'} · {s.assignedDriverName || 'Unassigned'}
                        </td>
                        <td className="px-5 py-3"><StatusText value={s.status} /></td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveShipment(s);
                              setNextStatus(isDriverOnly ? 'In Transit' : s.status);
                              setLocationText(s.lastLocation || s.originCity);
                            }}
                            className="text-xs font-semibold text-[#0369A1] hover:underline"
                          >
                            Update status
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bookings Tab */}
      {tab === 'bookings' && canOps && (
        <div className="bg-white border border-slate-200 rounded-[22px] overflow-hidden">
          {bookings.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">No bookings awaiting review.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-5 py-3">Booking / Track</th>
                    <th className="px-5 py-3">Sender</th>
                    <th className="px-5 py-3">Route</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="px-5 py-3 font-mono text-xs font-semibold">{b.bookingRef} / {b.trackingNumber}</td>
                      <td className="px-5 py-3">{b.senderName}</td>
                      <td className="px-5 py-3">{b.originCity} → {b.destinationCity}</td>
                      <td className="px-5 py-3"><StatusText value={b.status} /></td>
                      <td className="px-5 py-3 text-right">
                        {b.status === 'Booking Received' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await convertBookingToShipment(account, b, Math.round(b.weightKg * 50));
                              setNotice(`Confirmed booking ${b.bookingRef} and generated shipment.`);
                              await loadData();
                            }}
                            className="text-xs font-semibold text-[#0369A1] hover:underline"
                          >
                            Confirm &amp; invoice
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Validated Dispatch Tab */}
      {tab === 'dispatch' && canDispatch && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setDispErrors([]);
            const sh = shipments.find((x) => x.id === dispShipId) || null;
            const vh = vehicles.find((x) => x.id === dispVehId) || null;
            const dp = driverProfiles.find((x) => x.id === dispDrvId) || null;
            const stf = dp ? allStaff.find((x) => x.uid === dp.uid) || null : null;
            if (!sh) {
              setDispErrors(['Select a shipment to dispatch.']);
              return;
            }
            const check = validateDispatchEligibility(sh, dp, stf, vh);
            if (!check.valid) {
              setDispErrors(check.errors);
              return;
            }
            try {
              await assignValidatedDispatch(account, sh, dp!, stf, vh!);
              setNotice(`Dispatched ${sh.trackingNumber} with verified driver ${dp!.fullName}.`);
              setDispShipId('');
              setDispVehId('');
              setDispDrvId('');
              await loadData();
            } catch (err) {
              setDispErrors([getFriendlyErrorMessage(err)]);
            }
          }}
          className="bg-white border border-slate-200 rounded-[22px] p-6 space-y-4"
        >
          <h2 className="text-sm font-bold text-[#07111F]">Validated Dispatch Assignment</h2>
          <p className="text-xs text-slate-500">
            Only approved drivers with unexpired licences and active vehicles meeting cargo weight capacity can be assigned.
          </p>
          {dispErrors.length > 0 && (
            <div className="rounded-[14px] bg-red-50 border border-red-200 p-3 text-xs text-red-800 space-y-1">
              {dispErrors.map((msg, i) => <p key={i}>• {msg}</p>)}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select value={dispShipId} onChange={(e) => setDispShipId(e.target.value)} className="px-3 py-2.5 border border-slate-300 rounded-[14px] text-xs bg-white">
              <option value="">Select shipment…</option>
              {shipments.map((s) => <option key={s.id} value={s.id}>{s.trackingNumber} ({s.weightKg} kg)</option>)}
            </select>
            <select value={dispVehId} onChange={(e) => setDispVehId(e.target.value)} className="px-3 py-2.5 border border-slate-300 rounded-[14px] text-xs bg-white">
              <option value="">Select vehicle…</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber} — {v.capacityTons}t ({v.status})</option>)}
            </select>
            <select value={dispDrvId} onChange={(e) => setDispDrvId(e.target.value)} className="px-3 py-2.5 border border-slate-300 rounded-[14px] text-xs bg-white">
              <option value="">Select verified driver…</option>
              {driverProfiles.map((dp) => <option key={dp.id} value={dp.id}>{dp.fullName} — {dp.verificationStatus} / {dp.availability}</option>)}
            </select>
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-[14px] bg-[#080808] text-[#F4D58A] text-xs font-semibold">
            Validate &amp; Assign
          </button>
        </form>
      )}

      {/* Finance Tab */}
      {tab === 'finance' && canFinance && (
        <div className="bg-white border border-slate-200 rounded-[22px] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#07111F]">Payment Verification Queue</h2>
          </div>
          {payments.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">No payments submitted yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-5 py-3">Ref</th>
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-5 py-3 font-mono font-semibold">{p.referenceCode}</td>
                      <td className="px-5 py-3">{p.customerName}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(p.amountKes)}</td>
                      <td className="px-5 py-3"><StatusText value={p.status.replace('_', ' ')} /></td>
                      <td className="px-5 py-3 text-right space-x-3">
                        {p.status === 'pending_verification' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const inv = invoices.find((i) => i.id === p.invoiceId);
                                await verifyPendingPayment(account, p, true, inv);
                                await loadData();
                              }}
                              className="text-xs font-semibold text-emerald-700 hover:underline"
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await verifyPendingPayment(account, p, false);
                                await loadData();
                              }}
                              className="text-xs font-semibold text-red-700 hover:underline"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Support Tab */}
      {tab === 'support' && canSupport && (
        <div className="bg-white border border-slate-200 rounded-[22px] divide-y divide-slate-200">
          {tickets.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">No support tickets.</div>
          ) : (
            tickets.map((t) => (
              <div key={t.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-slate-500">{t.ticketNumber} · {t.customerEmail}</p>
                  <p className="text-sm font-bold text-[#07111F] mt-0.5">{t.subject}</p>
                  <p className="text-xs text-slate-600 mt-1">{t.message}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {canEmail && (
                    <button
                      type="button"
                      onClick={() => {
                        setGmailPreset({
                          to: t.customerEmail,
                          subject: `Re: [${t.ticketNumber}] ${t.subject}`,
                          body: `Hello ${t.customerName},\n\nThank you for contacting ${settings.companyName} regarding "${t.subject}" (Ticket ${t.ticketNumber}).\n\n`,
                        });
                        setTab('gmail');
                      }}
                      className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-[12px] text-xs font-semibold text-[#0369A1]"
                    >
                      Reply via Gmail
                    </button>
                  )}
                  <select
                    value={t.status}
                    onChange={async (e) => {
                      if (!t.id) return;
                      await updateTicketStatus(account, t.id, e.target.value as SupportTicket['status']);
                      await loadData();
                    }}
                    className="px-3 py-1.5 border border-slate-300 rounded-[12px] text-xs bg-white shrink-0"
                  >
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Gmail Tab */}
      {tab === 'gmail' && canEmail && (
        <GmailWorkspacePanel
          actor={account}
          companyName={settings.companyName}
          presetDraft={gmailPreset}
          onClearPreset={() => setGmailPreset(null)}
          onNotify={(msg, isErr) => {
            if (isErr) {
              setError(msg);
              setNotice(null);
            } else {
              setNotice(msg);
              setError(null);
            }
          }}
        />
      )}

      {tab === 'track' && <TrackingLookup />}
    </DashboardShell>
  );
};
