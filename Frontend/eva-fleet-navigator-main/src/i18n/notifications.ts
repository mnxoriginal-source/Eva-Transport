/**
 * Server notifications, by template (NotificationDto.textKey). {placeholders} are filled from textArgs; statuses,
 * report types and priorities are translated first, times are shown in local time. {noteSuffix} = " Note: …" or "".
 */
export const notificationTranslations = {
  "nt.notePrefix": { en: "Note:", ar: "ملاحظة:" },
  "nt.destination": { en: "the destination", ar: "الوجهة" },

  "nt.reportNew.title": { en: "New report: {title}", ar: "بلاغ جديد: {title}" },
  "nt.reportNew.message": { en: "{reportType} report ({priority}) submitted.", ar: "تم إرسال بلاغ: {reportType} (الأولوية: {priority})." },
  "nt.reportAssignedToYou.title": { en: "Report assigned: {title}", ar: "تم إسناد بلاغ إليك: {title}" },
  "nt.reportAssignedToYou.message": { en: "A report has been assigned to you.", ar: "تم إسناد بلاغ إليك." },
  "nt.reportAssigned.title": { en: "Report update: {title}", ar: "تحديث البلاغ: {title}" },
  "nt.reportAssigned.message": { en: "Your report was assigned to {assignee}.", ar: "تم إسناد بلاغك إلى {assignee}." },
  "nt.reportStatus.title": { en: "Report {toReportStatus}: {title}", ar: "البلاغ {toReportStatus}: {title}" },
  "nt.reportStatus.message": { en: "Status changed from {fromReportStatus} to {toReportStatus}.{noteSuffix}", ar: "تغيّرت الحالة من {fromReportStatus} إلى {toReportStatus}.{noteSuffix}" },
  "nt.reportComment.title": { en: "New comment: {title}", ar: "تعليق جديد: {title}" },
  "nt.reportComment.message": { en: "{note}", ar: "{note}" },
  "nt.maintenanceRequested.title": { en: "Maintenance requested: {plate}", ar: "طلب صيانة: {plate}" },
  "nt.maintenanceRequested.message": { en: "{note}", ar: "{note}" },
  "nt.messageNew.title": { en: "New message from {sender}", ar: "رسالة جديدة من {sender}" },
  "nt.messageNew.message": { en: "{note}", ar: "{note}" },

  "nt.busTripStatus.title": { en: "Bus trip #{id}: {tripStatus}", ar: "رحلة الحافلة رقم {id}: {tripStatus}" },
  "nt.busTripStatus.message": { en: "Bus {plate} trip status is now {tripStatus}.{noteSuffix}", ar: "حالة رحلة الحافلة {plate} الآن: {tripStatus}.{noteSuffix}" },
  "nt.pickupUpdate.title": { en: "Pickup update", ar: "تحديث الاستلام" },
  "nt.pickupUpdate.message": { en: "Your pickup status for bus {plate} is now {pickupStatus}.", ar: "حالة استلامك في الحافلة {plate} الآن: {pickupStatus}." },
  "nt.busTripAssigned.title": { en: "Trip assigned", ar: "تم إسناد رحلة إليك" },
  "nt.busTripAssigned.message": { en: "Bus trip #{id} with bus {plate} starting {start} has been assigned to you.", ar: "تم إسناد رحلة الحافلة رقم {id} بالحافلة {plate} إليك، وتبدأ {start}." },
  "nt.busTripUpdated.title": { en: "Trip updated", ar: "تم تحديث الرحلة" },
  "nt.busTripUpdated.message": { en: "Bus trip #{id} with bus {plate} starting {start} has been updated.", ar: "تم تحديث رحلة الحافلة رقم {id} بالحافلة {plate}، وتبدأ {start}." },
  "nt.transportAssigned.title": { en: "Transport assigned", ar: "تم تحديد مواصلاتك" },
  "nt.transportAssigned.message": { en: "You are on bus {plate} (trip #{id}) starting {start}.", ar: "أنت على الحافلة {plate} (الرحلة رقم {id})، وتبدأ {start}." },
  "nt.transportUpdated.title": { en: "Transport updated", ar: "تم تحديث مواصلاتك" },
  "nt.transportUpdated.message": { en: "You are on bus {plate} (trip #{id}) starting {start}.", ar: "أنت على الحافلة {plate} (الرحلة رقم {id})، وتبدأ {start}." },

  "nt.deliveryStatus.title": { en: "Delivery DEL-{id}: {tripStatus}", ar: "التوصيلة DEL-{id}: {tripStatus}" },
  "nt.deliveryStatus.message": { en: "Truck {plate} trip to {destination} is now {tripStatus}.{noteSuffix}", ar: "رحلة الشاحنة {plate} إلى {destination} الآن: {tripStatus}.{noteSuffix}" },
  "nt.deliveryStatusSet.title": { en: "Delivery DEL-{id}: {tripStatus}", ar: "التوصيلة DEL-{id}: {tripStatus}" },
  "nt.deliveryStatusSet.message": { en: "Delivery DEL-{id} to {destination} is now {tripStatus}.", ar: "التوصيلة DEL-{id} إلى {destination} الآن: {tripStatus}." },
  "nt.deliveryAssigned.title": { en: "Delivery assigned", ar: "تم إسناد توصيلة إليك" },
  "nt.deliveryAssigned.message": { en: "Delivery DEL-{id} to {destination} starting {start} has been assigned to you.", ar: "تم إسناد التوصيلة DEL-{id} إلى {destination} إليك، وتبدأ {start}." },
  "nt.deliveryUpdated.title": { en: "Delivery updated", ar: "تم تحديث التوصيلة" },
  "nt.deliveryUpdated.message": { en: "Delivery DEL-{id} to {destination} starting {start} has been updated.", ar: "تم تحديث التوصيلة DEL-{id} إلى {destination}، وتبدأ {start}." },

  "nt.accountActivated.title": { en: "Account activated", ar: "تم تفعيل الحساب" },
  "nt.accountActivated.message": { en: "Your account has been activated.", ar: "تم تفعيل حسابك." },
} as const;
