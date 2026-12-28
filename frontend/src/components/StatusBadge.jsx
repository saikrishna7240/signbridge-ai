export default function StatusBadge({ status }) {
  const normalized = String(status || "").toUpperCase();
  let cls = "badge-neutral";

  if (["COMPLETED", "ACTIVE", "ENABLED", "VALID", "OK"].includes(normalized)) {
    cls = "badge-success";
  } else if (["FAILED", "ERROR", "DISABLED", "INVALID", "UNAVAILABLE"].includes(normalized)) {
    cls = "badge-danger";
  } else if (["RUNNING", "QUEUED", "DEGRADED"].includes(normalized)) {
    cls = "badge-warn";
  } else if (["BASELINE", "INFO"].includes(normalized)) {
    cls = "badge-info";
  }

  return <span className={`badge ${cls}`}>{normalized}</span>;
}
