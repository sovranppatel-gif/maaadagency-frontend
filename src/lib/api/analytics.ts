import { http } from "../http";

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
}

export interface WeeklyWhatsAppDatum extends ChartDatum {
  inbound: number;
  outbound: number;
}

export const getDashboardSummary = () => http.get<DashboardSummary>("/analytics/dashboard");
export const getEmployeeDashboardSummary = () => http.get<EmployeeDashboardSummary>("/analytics/employee-dashboard");
export const getAnalytics = () => http.get<AnalyticsData>("/analytics");
export const getWhatsAppWeeklyAnalytics = () => http.get<WeeklyWhatsAppDatum[]>("/analytics/whatsapp");
