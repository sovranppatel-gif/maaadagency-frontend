import { http, toQueryString } from "../http";

export interface DashboardSummary {
  totalLeads: number;
  newLeads: number;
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
      | "quotationsCreated"
      | "quotationsApprovedOrSent"
      | "customerAccepted"
      | "workAssigned"
      | "workInProgress"
      | "workSubmittedOrUnderReview"
      | "workCompleted",
      number
    >;
    pendingActions: {
      pendingQuotationApproval: number;
      acceptedAwaitingWorkAssignment?: number;
      workPendingReview: number;
      invoiceApprovalsPending?: number | null;
      pendingDeadlineExtensions: number;
      activeWorkBlockers: number;
      overdueFollowUps: number;
      pendingPaymentVerifications?: number;
      pendingVerificationAmountPaise?: number;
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
}

export interface EmployeeDashboardSummary {
  myLeads: number;
  leadsCreatedByMe: number;
  myFollowUps: number;
  myVisits: number;
  myQuotations: number;
  myAssignedWorkOrders: number;
  activeWorkOrders: number;
  completedWorkOrders: number;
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
