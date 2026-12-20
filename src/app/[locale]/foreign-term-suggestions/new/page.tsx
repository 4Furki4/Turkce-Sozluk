import { ForeignSuggestionTask } from "@/src/components/task-pages/foreign-suggestion-task";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default function Page() { return <ForeignSuggestionTask />; }
