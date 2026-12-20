import { FeedbackTask } from "@/src/components/task-pages/feedback-task";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default function Page() { return <FeedbackTask />; }
