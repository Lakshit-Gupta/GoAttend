import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";

const snsClient = new SNSClient({
  region: process.env.AWS_REGION || "ap-south-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

const SNS_TOPIC_ARN = process.env.SNS_TOPIC_ARN || 
  "arn:aws:sns:ap-south-1:943766360681:attendance-notifications";

export interface AttendanceNotificationEvent {
  userId: string;
  name: string;
  studentId: string;
  status: string;
  timestamp: string;
  batchId: string;
  telegramChatId?: string;
}

export async function publishAttendanceNotification(
  event: AttendanceNotificationEvent
): Promise<void> {
  try {
    const command = new PublishCommand({
      TopicArn: SNS_TOPIC_ARN,
      Message: JSON.stringify(event),
      Subject: "Attendance Notification",
      MessageAttributes: {
        eventType: {
          DataType: "String",
          StringValue: "attendance_marked",
        },
        userId: {
          DataType: "String",
          StringValue: event.userId,
        },
      },
    });

    const response = await snsClient.send(command);
    console.log("✅ SNS notification sent:", response.MessageId);
  } catch (error) {
    console.error("❌ Failed to send SNS notification:", error);
    throw error;
  }
}
