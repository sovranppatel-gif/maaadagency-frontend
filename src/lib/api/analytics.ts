import { http, toQueryString } from "../http";

export interface DashboardSummary {
  feedback?: import("./feedback").FeedbackStats;
  totalLeads: number;
  newLeads: number;
  followUpsDueToday?: number;
  pendingDeliveries?: number;
  overdueWorkOrders?: number;
  employeeCreatedLeads?: number;
  unassignedLeads?: number;
  qualifiedLeads?: number;
  quotationsAwaitingApproval?: number;
  quotationsAwaitingCustomerDecision?: number;
  acceptedQuotations?: number;
  convertedWorkOrders?: number;
  activeWork: number;
  activeWorkOrders?: number;
  pendingReview: number;
  completed: number;
  completedWorkOrders?: number;
  employees: number;
  whatsappChats: number;
  messagesToday: number;
  unreadMessages: number;
  leadsByStatus: Record<string, number>;
  worksByStatus: Record<string, number>;
  business?: {
    activeClients: number;
    quotationsByStatus: Record<string, number>;
    workflowStageCounts: Record<
      | "newLeads"
      | "requirementsCollected"
      | "followUpsLogged"
      | "quotationsCreated"
      | "quotationsApprovedOrSent"
      | "customerAccepted"
      | "customerAcceptancePendingVerification"
      | "poVerifiedOrWaived"
      | "workAssigned"
      | "workInProgress"
      | "workSubmittedOrUnderReview"
      | "workCompleted"
      | "deliveriesConfirmed"
      | "feedbackScheduledOrCompleted",
      number
    >;
    pendingActions: {
      unassignedLeads?: number;
      followUpsDueToday?: number;
      overdueFollowUps: number;
      pendingQuotationApproval: number;
      customerAcceptanceAwaitingVerification?: number;
      acceptedAwaitingWorkAssignment?: number;
      poPendingCount?: number;
      poAwaitingVerificationCount?: number;
      advancePendingCount?: number;
      unassignedWorkOrders?: number;
      overdueWorkOrders?: number;
      workPendingReview: number;
      pendingDeadlineExtensions: number;
      activeWorkBlockers: number;
      designApprovalsPending?: number;
      printingInProgress?: number;
      qualityChecksPending?: number;
      installationPending?: number;
      displayProofPending?: number;
      campaignsExpiringSoon?: number;
      readyForDelivery?: number;
      deliveriesScheduledToday?: number;
      overdueDeliveries?: number;
      deliveryVerificationPending?: number;
      feedbackCallsDue?: number;
      pendingClientFeedback?: number;
      overdueFeedbackCalls?: number;
      openComplaints?: number;
      overdueComplaints?: number;
      pendingPaymentVerifications?: number;
      pendingVerificationAmountPaise?: number;
      invoiceApprovalsPending?: number | null;
      overdueClientPayments?: number;
      overdueClientPaymentAmountPaise?: number;
    };
    workStatusCounts: ChartDatum[];
    quotationStatusCounts: ChartDatum[];
    finance?: {
      totalContractValuePaise: number;
      verifiedCollectionsPaise: number;
      outstandingBalancePaise: number;
      overdueAmountPaise: number;
      pendingVerificationPaise: number;
      currentMonthCollectionsPaise: number;
      periodCollectionsPaise: number;
      acceptedContractValueInRangePaise: number;
      overpaidPaise: number;
      reconciliationExceptions: number;
      pendingVerificationCount: number;
      monthlyPerformance: Array<{
        label: string;
        acceptedContractValuePaise: number;
        collectionsPaise: number;
      }>;
      aging: {
        notYetDuePaise: number;
        days1To30Paise: number;
        days31To60Paise: number;
        days61To90Paise: number;
        over90DaysPaise: number;
        unscheduledOutstandingPaise: number;
      };
      topOutstandingClients: Array<{
        clientId: string;
        clientName: string;
        outstandingBalancePaise: number;
        overdueAmountPaise: number;
      }>;
      recentPayments: Array<{
        id: string;
        clientName: string;
        workTitle: string;
        workId: string;
        amountPaise: number;
        paymentDate: string;
        paymentMethod: string;
        verificationStatus: string;
        entryType: string;
      }>;
    };
  };
  commercial?: {
    poPendingCount: number;
    poAwaitingVerificationCount: number;
    advancePendingCount: number;
  };
}

export interface EmployeeDashboardSummary {
  department?: string;
  isSales?: boolean;
  myLeads: number;
  leadsCreatedByMe: number;
  myFollowUps: number;
  myVisits: number;
  myQuotations: number;
  myAssignedWorkOrders: number;
  activeWorkOrders: number;
  completedWorkOrders: number;
  sales?: {
    assignedLeads: number;
    followUpsDueToday: number;
    overdueFollowUps: number;
    quotationsPending: number;
    poSubmissionsPending: number;
    customerAcceptanceFollowUps: number;
    assignedFeedbackCalls: number;
  } | null;
  execution?: {
    assignedWork: number;
    todayDeadlines: number;
    overdueWork: number;
    printingResponsibilities: number;
    installationLocations: number;
    assignedDeliveries: number;
    assignedComplaints: number;
    pendingSubmissionsAndApprovals: number;
  } | null;
}

export interface ChartDatum {
  label: string;
  value: number;
}

export interface AnalyticsData {
  leadsByService: ChartDatum[];
  leadsBySource: ChartDatum[];
  workByStatus: ChartDatum[];
  employeePerformance: ChartDatum[];
  monthlyLeads: ChartDatum[];
  monthlyCompleted: ChartDatum[];
  totals: {
    totalLeads: number;
    totalClients: number;
    conversionRate: number;
    avgCompletionDays: number;
  };
  financial: {
    periodFrom: string | null;
    periodTo: string | null;
    netCollectionsInRangePaise: number;
    invoicedValueInRangePaise: number;
    invoicesIssuedInRange: number;
    currentInvoiceOutstandingPaise: number;
    overdueScheduledPaise: number;
    pendingVerificationPaise: number;
    quotationPipelinePaise: number;
    acceptedQuotationValuePaise: number;
    duePromiseCount: number;
    duePromiseAmountPaise: number;
    profitabilityAvailable: boolean;
  };
  customerRejections?: {
    totalRejectedQuotations: number;
    totalRejectedVersions: number;
    totalLostLeads: number;
    notRecordedCount: number;
    reasonDistribution: Array<{
      category: string;
      label: string;
      count: number;
      sharePct: number;
    }>;
    monthlyTrend: Array<{
      label: string;
      rejectedQuotations: number;
      lostLeads: number;
    }>;
  };
}

export interface WeeklyWhatsAppDatum extends ChartDatum {
  inbound: number;
  outbound: number;
}

export const getDashboardSummary = (filters: { from?: string; to?: string } = {}) =>
  http.get<DashboardSummary>(`/analytics/dashboard${toQueryString(filters)}`, { cache: "no-store" });
export const getEmployeeDashboardSummary = () => http.get<EmployeeDashboardSummary>("/analytics/employee-dashboard");
export const getAnalytics = (filters: { from?: string; to?: string } = {}) =>
  http.get<AnalyticsData>(`/analytics${toQueryString(filters)}`, { cache: "no-store" });
export const getWhatsAppWeeklyAnalytics = () => http.get<WeeklyWhatsAppDatum[]>("/analytics/whatsapp");
