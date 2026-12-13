import { addMonths, differenceInCalendarDays, parseISO } from 'date-fns';
import { schoolDate } from './school';

type Vehicle = {
  status: string | null;
  insurance_expiry: string | null;
  inspection_exempt?: boolean;
  technical_inspection_expiry: string | null;
  next_maintenance: string | null;
  oil_change_date: string | null;
  oil_change_mileage: number | null;
  mileage: number | null;
};

export type VehicleAlert = {
  type: 'insurance' | 'inspection' | 'maintenance' | 'oil';
  message: string;
  messageTn: string;
  severity: 'danger' | 'warning';
  remaining: number;
};

export function getVehicleAlerts(vehicle: Vehicle, today = schoolDate()): VehicleAlert[] {
  if (vehicle.status === 'out_of_service') return [];
  const reference = parseISO(today);
  const reminders: { type: VehicleAlert['type']; date: string | null; label: string; tn: string; threshold: number }[] = [
    { type: 'insurance', date: vehicle.insurance_expiry, label: 'Assurance', tn: 'التأمين', threshold: 30 },
    { type: 'inspection', date: vehicle.inspection_exempt ? null : vehicle.technical_inspection_expiry, label: 'Visite technique', tn: 'الفحص الفنّي', threshold: 30 },
    { type: 'maintenance', date: vehicle.next_maintenance, label: 'Entretien', tn: 'الصيانة', threshold: 14 },
  ];
  const alerts: VehicleAlert[] = [];
  for (const reminder of reminders) {
    if (!reminder.date) continue;
    const days = differenceInCalendarDays(parseISO(reminder.date), reference);
    if (days > reminder.threshold) continue;
    const timing = days < 0 ? 'en retard de ' + -days + ' j' : days === 0 ? 'aujourd’hui' : 'dans ' + days + ' j';
    const timingTn = days < 0 ? `فات من ${daysInTunisian(-days)}` : days === 0 ? 'اليوم' : `بعد ${daysInTunisian(days)}`;
    alerts.push({ type: reminder.type, message: reminder.label + ' · ' + timing, messageTn: reminder.tn + ' · ' + timingTn,
      severity: days < 0 ? 'danger' : 'warning', remaining: days });
  }

  const oilKm = vehicle.oil_change_mileage != null && vehicle.mileage != null
    ? 10_000 - (vehicle.mileage - vehicle.oil_change_mileage) : Infinity;
  const oilDays = vehicle.oil_change_date
    ? differenceInCalendarDays(addMonths(parseISO(vehicle.oil_change_date), 6), reference) : Infinity;
  if (oilKm <= 1_000 || oilDays <= 30) {
    const due = oilKm <= 0 || oilDays <= 0;
    const timing = oilDays <= 30 ? oilDays <= 0 ? 'à effectuer' : 'dans ' + oilDays + ' j' : 'dans ' + oilKm + ' km';
    const timingTn = due ? 'يلزم تتعمل' : oilDays <= 30 ? `بعد ${daysInTunisian(oilDays)}` : `بعد ${oilKm} كم`;
    alerts.push({ type: 'oil', message: 'Vidange · ' + (due ? 'à effectuer' : timing), messageTn: 'الفيدانج · ' + timingTn,
      severity: due ? 'danger' : 'warning', remaining: Math.min(oilDays, oilKm) });
  }
  return alerts;
}

function daysInTunisian(days: number) {
  if (days === 1) return 'نهار';
  if (days === 2) return 'نهارين';
  return `${days} ${days <= 10 ? 'أيّام' : 'نهار'}`;
}
