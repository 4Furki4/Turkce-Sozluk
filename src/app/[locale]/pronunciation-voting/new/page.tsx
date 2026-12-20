import { PronunciationChooser } from "@/src/components/task-pages/pronunciation-chooser";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default function Page() { return <PronunciationChooser />; }
