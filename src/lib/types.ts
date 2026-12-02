// Centralized type definitions for the Master Admin dashboard.
// Mirrors the shape future MongoDB documents / API responses should take,
// so swapping the mock data layer (lib/mock-data, lib/api) for real HTTP
// calls requires no changes to components or pages.

export type Role = "MASTER_ADMIN" | "ADMIN" | "EMPLOYEE";

export type LeadSource = "WhatsApp" | "Website" | "Manual" | "EMPLOYEE_MANUAL" | "Referral" | "Phone Call" | "Office Walk-in" | "Other";

export type CreationSource = "WHATSAPP_BOT" | "ADMIN_MANUAL" | "EMPLOYEE_MANUAL" | "EXCEL_IMPORT" | "WEBSITE" | "API" | "OTHER";

export type Priority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type LeadQuality = "HOT" | "WARM" | "COLD" | "TRY" | "WASTE";

export type CallResponse =
  | "NOT_PICKED"
  | "BUSY"
  | "NO_RESPONSE"
  | "INTERESTED"
  | "CALL_BACK"
  | "NOT_CONNECTED"
  | "CALL_CUT"
  | "OUT_OF_SERVICE"
  | "PRICING_CONCERN"
  | "NOT_INTERESTED"
  | "OTHER";

export interface LeadQualityHistoryItem {
  id: string;
  fromQuality?: LeadQuality | null;
  toQuality?: LeadQuality | null;
  actor: string;
  actorRole?: Role;
  reason?: string;
  timestamp: string;
}

export type VisitType =
  | "SITE_VISIT"
  | "OFFICE_MEETING"
  | "CLIENT_MEETING"
  | "FIELD_VISIT"
  | "VIRTUAL_MEETING"
  | "OTHER";

export type VisitStatus = "SCHEDULED" | "RESCHEDULED" | "COMPLETED" | "CANCELLED";

export type VisitOutcome =
  | "INTERESTED"
  | "FOLLOW_UP_REQUIRED"
  | "QUOTATION_REQUESTED"
  | "NOT_INTERESTED"
  | "OTHER";

export type VisitLocationType = "CUSTOMER_LOCATION" | "OFFICE" | "PROJECT_SITE" | "VIRTUAL" | "OTHER";

export type VisitEventType = "SCHEDULED" | "RESCHEDULED" | "COMPLETED" | "CANCELLED" | "REASSIGNED";

export interface VisitScheduleSnapshot {
  start: string;
  end?: string | null;
}

export interface VisitHistoryItem {
  id: string;
  eventType: VisitEventType;
  previousStatus?: VisitStatus | null;
  newStatus?: VisitStatus | null;
  previousSchedule?: VisitScheduleSnapshot;
  newSchedule?: VisitScheduleSnapshot;
  actorName: string;
  actorRole?: Role | "SYSTEM";
  note?: string;
  timestamp: string;
}

export interface LeadVisit {
  id: string;
  code?: string;
  leadId: string;
  assignedEmployeeId?: string;
  visitType: VisitType;
  title: string;
  scheduledStart: string;
  scheduledEnd?: string | null;
  timezone: string;
  locationType: VisitLocationType;
  locationAddress: string;
  meetingLink: string;
  status: VisitStatus;
  customerContactPerson?: string;
  customerResponse: string;
  outcome?: VisitOutcome;
  notes: string;
  cancellationReason: string;
  completedAt?: string;
  cancelledAt?: string;
  history: VisitHistoryItem[];
  lead?: {
    id: string;
    code?: string;
    clientName: string;
    contactPersonName?: string;
    phone: string;
    service: string;
    requirement: string;
    status: LeadStatus;
    quality?: LeadQuality | null;
    assignedEmployeeId?: string;
  };
  assignedEmployee?: {
    id: string;
    code?: string;
    name: string;
    avatarColor?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export type LeadStatus =
  | "New"
  | "Assigned"
  | "In Progress"
  | "Submitted"
  | "Changes Requested"
  | "Approved"
  | "Completed";

export type WorkStatus =
  | "UNASSIGNED"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "COMPLETED";

export type Availability = "Available" | "Busy" | "On Leave";
export type EmployeeDepartment =
  | "Sales"
  | "Graphic Design"
  | "Production"
  | "Installation"
  | "Accounts"
  | "Administration"
  | "Other";
export type EmploymentType = "Full Time" | "Part Time" | "Contract" | "Intern";

export type ProjectStatus = "Planning" | "Active" | "Review" | "Completed" | "On Hold";

export type MessageDirection = "inbound" | "outbound";

export type MessageType = "text" | "image" | "document" | "audio" | "template";

export type MessageStatus = "sent" | "delivered" | "read" | "failed";

export interface Attachment {
  id: string;
  name: string;
  url?: string;
  type: "image" | "pdf" | "doc" | "zip" | "other";
  size: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface ActivityItem {
  id: string;
  label: string;
  description?: string;
  actor?: string;
  timestamp: string;
  icon?: string;
}

export interface HistoricalFollowUp {
  callDate?: string | null;
  rawDateLabel?: string;
  callResponse?: CallResponse | "";
  rawResponse?: string;
  note?: string;
  sourceSheet?: string;
  sourceRow?: number;
  importJobId?: string;
  importedAt?: string;
}

export interface LeadImportMetadata {
  importJobId?: string;
  sourceFileName?: string;
  sourceSheet?: string;
  sourceRow?: number;
  sourceSerial?: string;
  rawSource?: string;
  rawQuality?: string;
  rawAddress?: string;
  rawVisitNote?: string;
  visitWarnings?: string[];
  fingerprint?: string;
  importedAt?: string;
}

export interface LeadReassignmentItem {
  id: string;
  fromEmployeeId?: string | null;
  fromEmployeeName?: string;
  toEmployeeId: string;
  toEmployeeName?: string;
  reassignedByName?: string;
  reason?: string;
  timestamp: string;
}

export type DealStatus = "OPEN" | "CLOSURE_REQUESTED" | "CLOSED_LOST" | "WON";

export interface DealClosureRequest {
  status: "NONE" | "REQUESTED" | "APPROVED" | "REJECTED";
  reasonCategory?: string;
  reason?: string;
  quotationId?: string;
  quotationNumber?: string;
  requestedByName?: string;
  requestedAt?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface Lead {
  id: string;
  code?: string;
  clientId: string;
  clientName: string;
  contactPersonName?: string;
  phone: string;
  alternatePhone?: string;
  company?: string;
  email?: string;
  service: string;
  requirement: string;
  description: string;
  quantitySizeDimensions?: string;
  internalRemarks?: string;
  referenceWebsite?: string;
  deadline?: string;
  enquiryDate?: string;
  budget?: string;
  locationAddress?: string;
  preferredContactTime?: string;
  notes?: string;
  source: LeadSource;
  creationSource?: CreationSource;
  createdByEmployeeId?: string;
  createdByName?: string;
  createdByRole?: Role;
  priority: Priority;
  quality?: LeadQuality | null;
  status: LeadStatus;
  assignedEmployeeId?: string;
  assignedDate?: string;
  assignedByName?: string;
  reassignmentHistory?: LeadReassignmentItem[];
  followUpLimit?: number;
  followUpReviewRequired?: boolean;
  followUpsClosed?: boolean;
  dealStatus?: DealStatus;
  dealClosureRequest?: DealClosureRequest;
  attachments: Attachment[];
  activity: ActivityItem[];
  qualityHistory?: LeadQualityHistoryItem[];
  historicalFollowUps?: HistoricalFollowUp[];
  importMetadata?: LeadImportMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeReport {
  summary: string;
  files: Attachment[];
  screenshots: Attachment[];
  remarks: string;
  timeSpent: string;
  submittedAt: string;
}

export interface RevisionRequest {
  id: string;
  notes: string;
  priority: Priority;
  deadline?: string;
  requestedAt: string;
}

export interface Work {
  id: string;
  code?: string;
  leadId?: string;
  quotationId?: string;
  quotationNumber?: string;
  quotationVersion?: number;
  acceptedAmountPaise?: number;
  salesEmployeeId?: string;
  clientId: string;
  clientName: string;
  project?: { id: string; name: string; code?: string };
  employeeId?: string;
  teamDepartment?: string;
  title: string;
  description: string;
  scope?: string;
  deliverables?: string;
  service: string;
  priority: Priority;
  startDate?: string;
  deadline: string;
  status: WorkStatus;
  progress: number;
  progressNote?: string;
  blockedReason?: string;
  attachments: Attachment[];
  employeeReport?: EmployeeReport;
  revisionHistory: RevisionRequest[];
  activity: ActivityItem[];
  createdAt: string;
  updatedAt: string;
}

export interface Employee {
  id: string;
  code?: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  alternatePhone?: string;
  department?: EmployeeDepartment;
  employmentType?: EmploymentType;
  address?: string;
  city?: string;
  reportingManager?: string | { id: string; name: string; code?: string };
  isActive?: boolean;
  loginStatus?: "NO_LOGIN" | "INVITATION_PENDING" | "ACTIVE" | "DISABLED";
  avatarColor: string;
  availability: Availability;
  activeWorks: number;
  completedWorks: number;
  pendingReview: number;
  skills: string[];
  joinedAt: string;
}

export interface EmployeeLeadSummary {
  id: string;
  code?: string;
  clientName: string;
  service: string;
  requirement: string;
  status: LeadStatus;
  priority: Priority;
  updatedAt: string;
}

export interface EmployeeProfile extends Employee {
  works?: Work[];
  leads?: EmployeeLeadSummary[];
}

export interface Client {
  id: string;
  name: string;
  company?: string;
  phone: string;
  email?: string;
  avatarColor: string;
  totalLeads: number;
  activeProjects: number;
  completedProjects: number;
  lastContact: string;
  createdAt: string;
}

export interface WhatsAppMessage {
  id: string;
  conversationId: string;
  direction: MessageDirection;
  message: string;
  messageType: MessageType;
  mediaUrl?: string;
  mediaName?: string;
  timestamp: string;
  status: MessageStatus;
}

export type ConversationFilter = "All" | "Unread" | "New Leads" | "Assigned" | "Active" | "Completed";

export interface WhatsAppConversation {
  id: string;
  clientId: string;
  clientName: string;
  phone: string;
  avatarColor: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  status: ConversationFilter;
  online: boolean;
  lastSeen: string;
  assignedEmployeeId?: string;
  leadId?: string;
  /** Customer asked for a person; the bot is paused for this thread. */
  humanHandoff?: boolean;
}

export interface ProjectTask {
  id: string;
  title: string;
  done: boolean;
  assigneeId?: string;
}

export interface ProjectComment {
  id: string;
  author: string;
  message: string;
  timestamp: string;
}

export interface Project {
  id: string;
  name: string;
  clientId: string;
  clientName: string;
  services: string[];
  teamIds: string[];
  progress: number;
  deadline: string;
  status: ProjectStatus;
  tasks: ProjectTask[];
  files: Attachment[];
  comments: ProjectComment[];
  createdAt: string;
}

export interface ServiceItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  status: "Active" | "Disabled";
  leadsCount: number;
}

export type NotificationCategory = "Work" | "WhatsApp" | "System";

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  category: NotificationCategory;
  read: boolean;
  timestamp: string;
  href?: string;
}

export interface BotOption {
  id: string;
  label: string;
}

export interface BotStep {
  id: string;
  order: number;
  title: string;
  message: string;
  options?: BotOption[];
  collectsField?: string;
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
  category: string;
  active: boolean;
  order: number;
}

export interface AiSettings {
  envEnabled: boolean;
  enabled: boolean;
  confidenceThreshold: number;
  contextMessages: number;
  provider: string;
  providerSupported: boolean;
  model: string;
  apiKeyConfigured: boolean;
}

export interface WhatsAppApiConfig {
  businessAccountId: string;
  phoneNumberId: string;
  accessToken: string;
  webhookVerifyToken: string;
  webhookUrl: string;
  autoLeadCreationEnabled: boolean;
  connected: boolean;
}

export type FileCategory = "Client Files" | "Employee Reports" | "Project Files" | "Screenshots" | "Designs" | "Documents";

export interface FileRecord {
  id: string;
  name: string;
  type: "image" | "pdf" | "doc" | "zip" | "other";
  category: FileCategory;
  clientName?: string;
  projectName?: string;
  uploadedBy: string;
  uploadedAt: string;
  size: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarColor: string;
  employeeId?: string;
}

export interface NotificationPreferences {
  inApp: boolean;
  push: boolean;
  email: boolean;
  mutedEvents: string[];
}

export interface CommunicationStatus {
  firebaseConfigured: boolean;
  firebaseProjectId: string;
  fcmNotificationsEnabled: boolean;
  emailConfigured: boolean;
  emailProvider: string | null;
  emailReason?: string;
  emailAutomationEnabled: boolean;
}

export interface EmailTemplateRecord {
  id: string;
  key: string;
  name: string;
  category: "SECURITY" | "QUOTATION" | "WORK" | "PAYMENT";
  subject: string;
  htmlBody: string;
  textBody: string;
  allowedVariables: string[];
  active: boolean;
  version: number;
  updatedByName?: string;
  updatedAt?: string;
}

export type EmailJobStatus = "QUEUED" | "PROCESSING" | "SENT" | "FAILED" | "CANCELLED" | "SUPPRESSED";

export interface EmailJobRecord {
  id: string;
  templateKey: string;
  templateVersion: number;
  category: "SECURITY" | "QUOTATION" | "WORK" | "PAYMENT" | "MANUAL";
  recipientEmail: string;
  recipientName: string;
  relatedModel: string;
  relatedId?: string;
  relatedCode?: string;
  leadId?: string;
  quotationId?: string;
  workId?: string;
  paymentId?: string;
  subject: string;
  textBody: string;
  attachmentType: "NONE" | "QUOTATION_PDF";
  scheduledAt: string;
  status: EmailJobStatus;
  attemptCount: number;
  maxAttempts: number;
  provider?: string;
  providerMessageId?: string;
  deliveryEvent?: string;
  lastError?: string;
  suppressionReason?: string;
  approvalRequired: boolean;
  approvedByName?: string;
  createdByName?: string;
  processedAt?: string;
  createdAt: string;
}

export interface CommunicationSettingsData {
  firebase: {
    configured: boolean;
    projectId: string;
    credentialSource: string;
    reason: string;
  };
  email: {
    configured: boolean;
    activeProvider: string | null;
    providerPreference: "smtp";
    smtpConfigured: boolean;
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    smtpUser: string;
    passwordConfigured: boolean;
    senderMatchesSmtpUser: boolean;
    senderName: string;
    senderEmail: string;
    replyToEmail: string;
    webhookSecretConfigured: boolean;
    reason: string;
  };
  config: {
    emailAutomationEnabled: boolean;
    fcmNotificationsEnabled: boolean;
    approvalRequiredForScheduled: boolean;
    senderName: string;
    senderEmail: string;
    replyToEmail: string;
    providerPreference: "smtp";
  };
  suppressionCount: number;
  cronConfigured: boolean;
}

export type PaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "CANCELLED";
export type PaymentMethod = "UPI" | "BANK_TRANSFER" | "CASH" | "CARD" | "CHEQUE" | "GATEWAY" | "OTHER";

export interface PaymentRecordItem {
  id: string;
  code: string;
  workId?: string;
  workCode?: string;
  quotationId?: string;
  quotationNumber?: string;
  leadId?: string;
  clientId: string;
  clientName: string;
  salesEmployeeId?: string;
  executionEmployeeId?: string;
  approvedTotalPaise: number;
  paymentMilestone: string;
  amountDuePaise: number;
  dueDate?: string;
  amountReceivedPaise: number;
  paymentDate?: string;
  paymentMethod: PaymentMethod;
  referenceId?: string;
  status: PaymentStatus;
  verifiedByName?: string;
  verifiedAt?: string;
  notes?: string;
  lastReminderSentAt?: string;
  createdAt: string;
}

export interface PaymentSummary {
  totalDuePaise: number;
  totalReceivedPaise: number;
  outstandingPaise: number;
  overdueCount: number;
  unpaidCount: number;
  paidCount: number;
}

export interface ChatParticipantSummary {
  userId: string;
  uid: string;
  name: string;
  role: string;
  employeeRole?: string;
}

export interface ChatConversationItem {
  id: string;
  roomKey: string;
  type: "DIRECT" | "LEAD" | "WORK";
  title: string;
  leadId?: string;
  leadCode?: string;
  workId?: string;
  workCode?: string;
  participantSummary: ChatParticipantSummary[];
  participantUids: string[];
  myUid: string;
  unreadCount: number;
  lastMessageAt?: string;
  lastMessagePreview?: string;
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  roomKey: string;
  senderUserId: string;
  senderUid: string;
  senderName: string;
  senderRole: string;
  body: string;
  readByUids: string[];
  createdAt: string;
}
