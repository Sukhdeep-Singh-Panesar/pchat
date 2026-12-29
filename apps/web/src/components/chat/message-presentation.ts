// The fields needed to render a message. The messaging API may use a different shape.
export interface MessagePresentation {
  id: string;
  senderId: string;
  content: string;
  createdAt: string;
}
