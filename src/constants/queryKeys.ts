/**
 * Centralized TanStack Query keys to prevent prefix collisions and maximize
 * cross-screen cache reuse.
 */
export const queryKeys = {
  currentUser: ['currentUser'] as const,
  userById: (userId: string | number | undefined) => ['userById', userId] as const,
  anamnesisMe: ['anamnesisInfo'] as const,
  anamnesisByUser: (userId: string | number | undefined) => ['anamnesisData', userId] as const,
  overview: ['overview'] as const,
  overviewAppointments: ['overview', 'appointments'] as const,
  overviewCalendar: ['overview', 'calendar'] as const,
  overviewCalendarDetails: (idsKey: string) => ['overview', 'calendarAppointmentDetails', idsKey] as const,
  overviewActualPlan: ['overview', 'actualPlan'] as const,
  overviewClassBalance: ['overview', 'classBalance'] as const,
  overviewTodayAppointments: (todayDate: string) => ['overview', 'todayAppointments', todayDate] as const,
  overviewPendingAppointments: ['overview', 'pendingAppointments'] as const,
  personalList: (isAluno: boolean) => ['overview', 'personal', isAluno] as const,
  disabledDays: (personalId: number | undefined) => ['overview', 'disabledDays', personalId] as const,
  upcomingAvailability: (personalId: number | undefined, disabledDaysKey: string) =>
    ['personal', 'upcomingAvailability', personalId, disabledDaysKey] as const,
  personalWeeklySchedulePrefix: ['personalWeeklySchedule'] as const,
  personalWeeklySchedule: (startStr: string, endStr: string) =>
    ['personalWeeklySchedule', startStr, endStr] as const,
  personalRequestsPrefix: ['personalRequests'] as const,
  personalRequests: (filters: {
    status: string;
    name: string;
    startDate: string | null;
    endDate: string | null;
  }) => ['personalRequests', filters.status, filters.name, filters.startDate, filters.endDate] as const,
  scheduleKpis: ['scheduleKpis'] as const,
  scheduleHistoryPrefix: ['scheduleHistoryPaginated'] as const,
  appointmentDetailsPrefix: ['appointmentDetails'] as const,
  appointmentDetails: (appointmentId: number) =>
    ['appointmentDetails', 'data', appointmentId] as const,
  appointmentResumesPrefix: ['appointmentResumes'] as const,
  appointmentResumes: (alunoId: number | undefined) => ['appointmentResumes', alunoId] as const,
  trainingRecommendation: (appointmentId: number) => ['trainingRecommendation', appointmentId] as const,
  studentTrainingMetricsPrefix: ['studentTrainingMetrics'] as const,
  studentTrainingMetrics: (alunoId: number | undefined, days = 90) =>
    ['studentTrainingMetrics', alunoId, days] as const,
  productsExhibitions: ['productsExhibitions'] as const,
  usersPrefix: ['users'] as const,
  studentsPrefix: ['students'] as const,
};
