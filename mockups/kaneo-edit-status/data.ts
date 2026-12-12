import { projectTasks as sampleTasks, sessions, statuses as activeStatuses, type Task as SampleTask, type Status as ActiveStatus } from '../kaneo/data';

export type Status = ActiveStatus | 'Done';
export type Task = Omit<SampleTask, 'status'> & { status: Status };
export const statuses: Status[] = [...activeStatuses, 'Done'];
export const projectTasks: Record<string, Task[]> = sampleTasks;
export { sessions };
