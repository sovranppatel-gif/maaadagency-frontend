// Centralized type definitions for the Master Admin dashboard.
// Mirrors the shape future MongoDB documents / API responses should take,
// so swapping the mock data layer (lib/mock-data, lib/api) for real HTTP
// calls requires no changes to components or pages.

export type Role = "MASTER_ADMIN" | "ADMIN" | "EMPLOYEE";

export type LeadSource = "WhatsApp" | "Website" | "Manual" | "EMPLOYEE_MANUAL" | "Referral" | "Phone Call" | "Office Walk-in" | "Other" | "Post-delivery Feedback";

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

export interface WorkProgressHistoryItem {
  id: string;
  previousProgress: number;
  newProgress: number;
  completedWork?: string;
  nextPlannedActivity?: string;
  note?: string;
  supportingReference?: string;
  updatedByName?: string;
  updatedAt: string;
}

export interface WorkChecklistItem {
  id: string;
  title: string;
  description?: string;
  required: boolean;
  completed: boolean;
  completedByName?: string;
  completedAt?: string;
  displayOrder: number;
}

export interface WorkBlocker {
  category: string;
  description: string;
  expectedResolutionDate?: string;
  supportingReference?: string;
  reportedByName?: string;
  reportedAt?: string;
  status: "ACTIVE" | "RESOLVED";
  resolutionNote?: string;
  resolvedByName?: string;
  resolvedAt?: string;
}

export interface WorkDeadlineExtension {
  id: string;
  currentDeadline: string;
  requestedDeadline: string;
  reason: string;
  supportingNote?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requestedByName?: string;
  requestedAt: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface WorkSubmission {
  id: string;
  version: number;
  summary: string;
  completedDeliverables?: string;
  remarks?: string;
  externalLinks: Array<{ label?: string; url: string }>;
  files: Attachment[];
  checklistSnapshot: unknown[];
  progressSnapshot: number;
  submittedByName?: string;
  submittedAt: string;
  reviewStatus: "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED";
  feedback?: string;
  reviewedByName?: string;
  reviewedAt?: string;
}

export type ExecutionWorkflowType = "GENERAL" | "PRINTING" | "DISPLAY" | "PRINTING_AND_DISPLAY";
export type ExecutionStageStatus = "PENDING" | "IN_PROGRESS" | "PENDING_APPROVAL" | "CHANGES_REQUESTED" | "APPROVED" | "COMPLETED";
export interface ExecutionWorkflowStage {
  id: string;
  key: string;
  name: string;
  order: number;
  instructions?: string;
  required: boolean;
  evidenceRequired: boolean;
  approvalRequired: boolean;
  status: ExecutionStageStatus;
  submittedAt?: string;
  completedAt?: string;
  reviewNote?: string;
  evidence?: Array<{ fileAssetId: string; type: string; uploadedByName?: string; uploadedAt: string }>;
}
export interface ExecutionWorkflow {
  templateId?: string;
  templateName?: string;
  templateVersion: number;
  workflowType: ExecutionWorkflowType;
  stages: ExecutionWorkflowStage[];
  history?: Array<{ action: string; actorName?: string; note?: string; at: string }>;
}
export interface PrintingItem {
  id: string;
  productName: string;
  materialType?: string;
  width?: number;
  height?: number;
  measurementUnit: string;
  orderedQuantity: number;
  printedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  finishingRequirements?: string;
  designInstructions?: string;
  productionRemarks?: string;
  expectedCompletionDate?: string;
  productionHistory?: Array<{ id: string; printedDelta: number; acceptedDelta: number; rejectedDelta: number; reprint: boolean; reason?: string; note?: string; recordedByName?: string; recordedAt: string }>;
}
export interface DisplayLocation {
  id: string;
  locationName: string;
  address: string;
  mapLink?: string;
  displayType: string;
  width?: number;
  height?: number;
  measurementUnit: string;
  latitude?: number;
  longitude?: number;
  removalDate?: string;
  materialRequirements?: Array<{ printingItemId: string; quantity: number }>;
  installationInstructions?: string;
  readinessStatus: "PENDING_CONFIRMATION" | "CONFIRMED" | "PERMISSION_PENDING" | "READY";
  responsibleEmployeeId?: string;
  scheduledInstallationDate?: string;
  actualInstallationDate?: string;
  installationDeadline?: string;
  campaignStartDate?: string;
  campaignEndDate?: string;
  status: "PENDING_CONFIRMATION" | "LOCATION_CONFIRMED" | "MATERIAL_PENDING" | "READY_FOR_INSTALLATION" | "INSTALLATION_SCHEDULED" | "INSTALLATION_IN_PROGRESS" | "INSTALLED" | "PROOF_SUBMITTED" | "DISPLAY_LIVE" | "CAMPAIGN_COMPLETED" | "REMOVAL_PENDING" | "REMOVED";
  removalRequired: boolean;
  removalStatus: "NOT_REQUIRED" | "PENDING" | "SCHEDULED" | "REMOVED";
  reportedIssues?: string;
  remarks?: string;
  installationEvidence?: Array<{ id: string; fileAssetId: string; type: string; uploadedByName?: string; uploadedAt: string; reviewStatus: "PENDING" | "VERIFIED" | "REJECTED"; verificationNote?: string }>;
}
export interface OperationalAssignment {
  id?: string;
  employeeId: string;
  scope: "PRINTING" | "DISPLAY" | "STAGE" | "LOCATION" | "QUALITY";
  scopeId?: string;
  status: "ACTIVE" | "REVOKED";
}
export interface ExecutionSummary {
  workflowType: ExecutionWorkflowType;
  stageProgress: number;
  printingProgress: number;
  installationProgress: number;
  overallProgress: number;
  orderedQuantity: number;
  printedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  remainingQuantity: number;
  installedLocations: number;
  pendingInstallations: number;
  verifiedInstallations: number;
  campaignsExpiringSoon: number;
  completedCampaigns: number;
  pendingRemovals: number;
  currentStage?: { key: string; name: string; status: string };
  completedStages: number;
  totalStages: number;
  printingStatus: string;
  installationStatus: string;
  campaignStatus: string;
  readyForDelivery: boolean;
  totalLocations: number;
  liveDisplays: number;
}

export interface Work {
  id: string;
  code?: string;
  leadId?: string;
  leadCode?: string;
  quotationId?: string;
  quotationNumber?: string;
  quotationVersion?: number;
  acceptedAmountPaise?: number;
  salesEmployeeId?: string;
  salesEmployeeName?: string;
  clientId: string;
  clientName: string;
  clientDetails?: {
    id: string;
    name: string;
    company?: string;
    phone?: string;
    email?: string;
  };
  project?: { id: string; name: string; code?: string };
  employeeId?: string;
  assignedEmployeeName?: string;
  assignedEmployeeRole?: string;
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
  progressUpdatedAt?: string;
  progressUpdatedByName?: string;
  progressHistory?: WorkProgressHistoryItem[];
  blockedReason?: string;
  attachments: Attachment[];
  employeeReport?: EmployeeReport;
  revisionHistory: RevisionRequest[];
  activity: ActivityItem[];
  assignedByName?: string;
  assignedAt?: string;
  completedAt?: string;
  completedByName?: string;
  checklist?: WorkChecklistItem[];
  checklistProgressEnabled?: boolean;
  blocker?: WorkBlocker;
  deadlineExtensions?: WorkDeadlineExtension[];
  submissions?: WorkSubmission[];
  deliverySummary?: {status:string;progress:number};
  executionWorkflow?: ExecutionWorkflow;
  executionSummary?: ExecutionSummary;
  printingItems?: PrintingItem[];
  designRevisions?: Array<{ id: string; printingItemId?: string; revision: number; fileAssetIds: string[]; instructions?: string; approvalStatus: "PENDING_CLIENT_APPROVAL" | "CLIENT_APPROVED" | "CLIENT_REJECTED"; approvalReference?: string; approvalRemarks?: string; approvalDate?: string; recordedAt: string }>;
  displayLocations?: DisplayLocation[];
  operationalAssignments?: OperationalAssignment[];
  executionWorkflowTemplateId?: string;
  purchaseOrderSummary?: {
    id?: string;
    code?: string;
    poNumber?: string;
    status: "PENDING" | "RECEIVED" | "UNDER_VERIFICATION" | "VERIFIED" | "CHANGES_REQUIRED" | "NOT_REQUIRED";
    poAmountPaise?: number | null;
    receivedDate?: string;
    verifiedAt?: string;
    hasAmountDiscrepancy?: boolean;
    quotationVersion?: number;
  };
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
  workflowTemplateId?: string;
  workflowTemplateName?: string;
  workflowType?: ExecutionWorkflowType;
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
export type PaymentVerificationStatus = "NONE" | "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";

export interface PaymentTransactionItem {
  id: string;
  entryType?: "PAYMENT" | "REVERSAL";
  paymentType?: "ADVANCE" | "PARTIAL" | "FINAL";
  amountPaise: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  referenceId?: string;
  proofName?: string;
  proofReference?: string;
  proofAssetId?: string;
  notes?: string;
  recordedByName?: string;
  recordedByRole?: string;
  verificationStatus: "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";
  verifiedByName?: string;
  verifiedAt?: string;
  rejectionReason?: string;
  linkedPromiseId?: string;
  reversalOfTransactionId?: string;
  createdAt: string;
}

export interface PendingPaymentTransaction {
  paymentId: string;
  paymentCode: string;
  workId: string;
  workCode: string;
  clientId: string;
  clientName: string;
  transaction: PaymentTransactionItem;
}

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
  verificationStatus?: PaymentVerificationStatus;
  verifiedByName?: string;
  verifiedAt?: string;
  notes?: string;
  auditHistory?: Array<{
    id?: string;
    action: string;
    actorName?: string;
    amountPaise?: number;
    note?: string;
    at?: string;
  }>;
  lastReminderSentAt?: string;
  transactions?: PaymentTransactionItem[];
  createdAt: string;
}

export type PromiseStatus = "OPEN" | "FULFILLED" | "PARTIALLY_FULFILLED" | "OVERDUE" | "CANCELLED";

export interface PaymentPromiseItem {
  id: string;
  code: string;
  workId: string;
  workCode?: string;
  clientId: string;
  clientName: string;
  promisedAmountPaise: number;
  fulfilledAmountPaise: number;
  promisedDate: string;
  customerStatement: string;
  nextFollowUpDate?: string;
  remarks?: string;
  status: PromiseStatus;
  recordedByName: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface WorkPaymentLedger {
  accessLevel: "ADMIN" | "EXECUTION" | "SALES_READONLY";
  summary: {
    totalProjectValuePaise: number;
    contractValueSource?: string;
    approvedFinalBillValuePaise?: number | null;
    contractBillVariancePaise?: number | null;
    reconciliationRequired?: boolean;
    totalMilestonesDuePaise: number;
    verifiedReceivedPaise: number;
    pendingVerificationPaise: number;
    pendingAmountPaise: number;
    scheduledOutstandingPaise?: number;
    unscheduledRemainingPaise?: number | null;
    overdueAmountPaise: number;
    nextDuePayment: {
      id: string;
      code: string;
      paymentMilestone: string;
      remainingPaise: number;
      dueDate?: string;
    } | null;
    paymentCompletionPercent: number;
  };
  milestones: PaymentRecordItem[];
  promises: PaymentPromiseItem[];
}

export type BillStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "ISSUED"
  | "SENT"
  | "CANCELLED";

export type BillTaxMode = "NONE" | "CGST_SGST" | "IGST";

export interface BillLineItem {
  id?: string;
  serviceId?: string;
  serviceName: string;
  description?: string;
  quantityMilli: number;
  unit: string;
  unitRatePaise: number;
  discountBps: number;
  taxRateBps: number;
  subtotalPaise?: number;
  discountPaise?: number;
  taxPaise?: number;
  totalPaise?: number;
}

export interface AgencyBillingSettings {
  agencyName: string;
  legalName: string;
  registeredAddress: string;
  gstin: string;
  stateCode: string;
  billingEmail: string;
  billingPhone: string;
  logoAssetId?: string;
  defaultPaymentTerms: string;
}

export interface FinalBillItem {
  id: string;
  code: string;
  workId: string;
  workCode?: string;
  quotationId?: string;
  quotationNumber?: string;
  quotationVersion?: number;
  invoiceNumber?: string;
  issueDate: string;
  servicePeriod?: string;
  paymentTerms?: string;
  notes?: string;
  taxMode: BillTaxMode;
  agencyDetails: AgencyBillingSettings;
  customerDetails: {
    name: string;
    company?: string;
    billingAddress?: string;
    gstin?: string;
    email?: string;
    phone?: string;
  };
  lineItems: BillLineItem[];
  totals: {
    subtotalPaise: number;
    discountPaise: number;
    taxPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    grandTotalPaise: number;
  };
  verifiedPaidPaise: number;
  outstandingBalancePaise: number;
  paymentStatusLabel: "UNPAID" | "PARTIALLY_PAID" | "FULLY_PAID";
  paymentReferences: Array<{
    paymentCode: string;
    method: string;
    referenceId: string;
    amountPaise: number;
    paymentDate?: string;
  }>;
  status: BillStatus;
  version: number;
  creditNotes: Array<{
    id: string;
    noteNumber: string;
    amountPaise: number;
    reason: string;
    issuedByName: string;
    issuedAt: string;
  }>;
  changeRequestNote?: string;
  submittedByName?: string;
  submittedAt?: string;
  approvedByName?: string;
  approvedAt?: string;
  issuedByName?: string;
  issuedAt?: string;
  adminAuthorizeSend: boolean;
  sentByName?: string;
  sentAt?: string;
  sentRecipientEmail?: string;
  history: Array<{
    id: string;
    action: string;
    fromStatus?: string;
    toStatus?: string;
    actorName?: string;
    actorRole?: string;
    note?: string;
    timestamp: string;
  }>;
}

export interface PaymentSummary {
  totalDuePaise: number;
  totalReceivedPaise: number;
  totalPendingVerificationPaise: number;
  outstandingPaise: number;
  overdueAmountPaise: number;
  overdueCount: number;
  unpaidCount: number;
  paidCount: number;
}

export type PaymentDashboardStatus =
  | "UNPAID"
  | "PARTIALLY_PAID"
  | "FULLY_PAID"
  | "OVERDUE"
  | "PENDING_VERIFICATION"
  | "NEEDS_RECONCILIATION";

export interface PaymentDashboardAccount {
  workId: string;
  workCode: string;
  title: string;
  clientId: string;
  clientName: string;
  projectId: string;
  projectName: string;
  quotationId: string;
  quotationNumber: string;
  quotationVersion: number | null;
  workStatus: WorkStatus;
  contractValuePaise: number;
  contractValueSource: string;
  approvedFinalBillValuePaise: number | null;
  finalBillId: string;
  finalBillCode: string;
  finalBillStatus: string;
  scheduledDuesPaise: number;
  verifiedReceivedPaise: number;
  pendingVerificationPaise: number;
  outstandingBalancePaise: number;
  overdueAmountPaise: number;
  nextPaymentDate: string | null;
  paymentProgressPercent: number;
  paymentStatus: PaymentDashboardStatus;
  hasPendingVerification: boolean;
  isOverdue: boolean;
  reconciliationRequired: boolean;
  reconciliationReasons: string[];
  activityDates: string[];
  createdAt: string;
  milestoneIds: string[];
}

export interface PaymentDashboardData {
  summary: {
    scope: "ALL_WORK_ORDERS";
    totalContractValuePaise: number;
    totalScheduledDuesPaise: number;
    totalVerifiedCollectionsPaise: number;
    totalOutstandingBalancePaise: number;
    totalOverduePaise: number;
    totalPendingVerificationPaise: number;
    currentMonthCollectionsPaise: number;
  };
  monthlyCollections: Array<{ month: number; label: string; amountPaise: number }>;
  collectionYear: number;
  clients: Array<{ id: string; name: string }>;
  items: PaymentDashboardAccount[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    filtered: boolean;
    totalWorkOrders: number;
  };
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
