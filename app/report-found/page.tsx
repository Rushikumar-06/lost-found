import ReportForm from "@/components/ReportForm";

export default function ReportFoundPage() {
  return (
    <div className="grid gap-4">
      <h1 className="font-display text-2xl font-bold">Report a found item</h1>
      <p className="text-ink/70">Listings stay quarantined until matched — tell us where the item is held.</p>
      <ReportForm kind="found" />
    </div>
  );
}
