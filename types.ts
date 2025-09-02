
export enum PRStatus {
  InProgress = 'In Progress',
  Completed = 'Completed',
}

export interface LastModifiedInfo {
  userName: string;
  timestamp: number;
}

export interface PRItem {
  id: string;
  description: string;
  originalQuantity: number;
  receivedQuantity: number;
  comment: string;
  isComplete: boolean;
  lastModifiedBy?: LastModifiedInfo;
}

export interface PurchaseRequisition {
  id: string;
  name: string;
  issueDate: string;
  status: PRStatus;
  items: PRItem[];
  requisitionBy: string;
  approvedBy: string;
  lastModifiedBy?: LastModifiedInfo;
}

export interface UserSession {
  sessionId: string;
  userName: string;
  lastSeen: number; // timestamp
}
