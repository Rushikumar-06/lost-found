import ReportForm from "@/components/ReportForm";

export default function ReportLostPage() {
  return (
    <div className="grid gap-4">
      <h1 className="font-display text-2xl font-bold">Report a lost item</h1>
      <p className="text-ink/70">Distinctive details help the matcher — never include emails or phone numbers.</p>
      <ReportForm kind="lost" />
    </div>
  );
}
