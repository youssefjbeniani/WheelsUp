import { useQuery } from '@tanstack/react-query';
import { getVehicleAlerts } from '@/lib/vehicleAlerts';
import { readPages } from '@/lib/readPages';
import { AlertTriangle, Shield, Wrench, Droplet, Calendar } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';

export function VehicleAlerts() {
  const { text } = useLanguage();
  const { data: alerts = [], isError } = useQuery({
    queryKey: ['vehicle-alerts'],
    queryFn: async () => {
      const vehicles = await readPages((from, to) => supabase.from('vehicles')
        .select('id, brand, model, license_plate, status, insurance_expiry, inspection_exempt, technical_inspection_expiry, next_maintenance, oil_change_date, oil_change_mileage, mileage')
        .order('id').range(from, to));
      return vehicles.flatMap(vehicle => getVehicleAlerts(vehicle).map(alert => ({
        ...alert, id: vehicle.id + '-' + alert.type, vehicle: vehicle.brand + ' ' + vehicle.model + ' (' + vehicle.license_plate + ')',
      }))).sort((a, b) => Number(b.severity === 'danger') - Number(a.severity === 'danger') || a.remaining - b.remaining);
    },
  });

  const getIcon = (type: string) => {
    switch (type) {
      case 'insurance': return Shield;
      case 'inspection': return Calendar;
      case 'oil': return Droplet;
      case 'maintenance': return Wrench;
      default: return AlertTriangle;
    }
  };

  if (isError) return <p role="alert" className="dashboard-notice">{text('Alertes véhicules indisponibles.', 'تنبيهات الكراهب ما تحمّلتش.')}</p>;
  if (alerts.length === 0) return null;

  return (
    <section className="dashboard-panel" aria-labelledby="dashboard-vehicle-alerts-title">
      <header className="dashboard-panel-header">
        <h2 id="dashboard-vehicle-alerts-title">{text('Alertes véhicules', 'تنبيهات الكراهب')} <bdi dir="ltr">({alerts.length})</bdi></h2>
      </header>
      <ul className="dashboard-records dashboard-vehicle-alerts">
        {alerts.slice(0, 5).map(alert => {
          const Icon = getIcon(alert.type);
          return (
            <li key={alert.id} data-severity={alert.severity}>
              <Icon aria-hidden="true" size={16} strokeWidth={1.5} />
              <div>
                <strong><bdi>{alert.vehicle}</bdi></strong>
                <p>{text(alert.message, alert.messageTn)}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {alerts.length > 5 && <p className="dashboard-notice"><bdi>+{alerts.length - 5}</bdi> {text('autres alertes', 'تنبيهات أخرى')}</p>}
    </section>
  );
}

export { VehicleAlerts as default };
