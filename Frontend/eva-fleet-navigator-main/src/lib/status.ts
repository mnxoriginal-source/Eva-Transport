/** Colour classes of a status badge. */
export const tone: Record<string, string> = {
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
  primary: "bg-primary/10 text-primary",
  muted: "bg-muted text-muted-foreground",
};

/** Badge colour for a trip / report / pickup / maintenance status or a priority. */
export const statusVariant = (s: string | null | undefined): keyof typeof tone => {
  switch (s) {
    case "Completed":
    case "Resolved":
    case "Closed":
    case "PickedUp":
    case "DroppedOff":
      return "success";
    case "Delayed":
    case "High":
    case "UnderReview":
    case "Pending":
      return "warning";
    case "Cancelled":
    case "Rejected":
    case "Critical":
    case "Absent":
      return "danger";
    case "InProgress":
    case "Assigned":
    case "Open":
    case "Scheduled":
    case "Waiting":
      return "primary";
    default:
      return "muted";
  }
};
