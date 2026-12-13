import { errorMessage } from '@/lib/errors';
import { readPages } from '@/lib/readPages';
import { useState, useEffect } from 'react';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Car, Fuel, Calendar, Pencil, Trash2, MoreHorizontal, Shield, Droplet, AlertTriangle } from "lucide-react";
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { VehicleForm } from '@/components/forms/VehicleForm';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { format, parseISO } from 'date-fns';
import { getVehicleAlerts } from '@/lib/vehicleAlerts';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Vehicle {
  id: string;
  brand: string;
  model: string;
  license_plate: string;
  year: number | null;
  vehicle_type: string;
  transmission: string;
  fuel_level: number;
  fuel_type: string | null;
  mileage: number;
  status: string;
  last_maintenance: string | null;
  next_maintenance: string | null;
  insurance_expiry: string | null;
  technical_inspection_date: string | null;
  technical_inspection_expiry: string | null;
  oil_change_date: string | null;
  oil_change_mileage: number | null;
  registration_number: string | null;
  notes: string | null;
}

const Vehicles = () => {
  const { t, text: localize, language } = useLanguage();
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);

  const fetchVehicles = async () => {
    setIsError(false);
    try {
      const data = await readPages((from, to) => supabase
        .from('vehicles')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id').range(from, to));
      setVehicles(data);
    } catch (error: unknown) {
      setIsError(true);
      toast({
        title: t.common.error,
        description: errorMessage(error, language),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, []);

  const handleDelete = async () => {
    if (!vehicleToDelete) return;
    
    try {
      const { error } = await supabase
        .from('vehicles')
        .update({ status: 'out_of_service' })
        .eq('id', vehicleToDelete.id).select('id').single();

      if (error) throw error;

      toast({
        title: t.common.success,
        description: localize('Véhicule mis hors service', 'الكرهبة ولات خارج الخدمة.'),
      });
      setDeleteOpen(false);
      fetchVehicles();
    } catch (error: unknown) {
      toast({
        title: t.common.error,
        description: errorMessage(error, language),
        variant: 'destructive',
      });
    }
  };

  const statusStyles: Record<string, string> = {
    available: "bg-success/10 text-success border-success/20",
    in_use: "bg-primary/10 text-primary border-primary/20",
    maintenance: "bg-warning/10 text-warning border-warning/20",
    out_of_service: "bg-destructive/10 text-destructive border-destructive/20",
  };

  const statusLabels: Record<string, string> = {
    available: t.vehicles.statusAvailable,
    in_use: t.vehicles.statusInUse,
    maintenance: t.vehicles.statusMaintenance,
    out_of_service: t.vehicles.statusOutOfService,
  };

  const availableCount = vehicles.filter(v => v.status === 'available').length;
  const inUseCount = vehicles.filter(v => v.status === 'in_use').length;
  const maintenanceCount = vehicles.filter(v => v.status === 'maintenance').length;
  const alertsCount = vehicles.reduce((sum, v) => sum + getVehicleAlerts(v).length, 0);

  if (isError) {
    return <div className="space-y-3 p-6"><p role="alert" className="text-destructive">{t.common.unavailable}</p><Button variant="outline" onClick={() => void fetchVehicles()}>{t.common.retry}</Button></div>;
  }

  return (
    <>
      <div className="admin-page">
        {/* Header */}
        <div className="admin-page-header">
          <div>
            <h1 className="tracking-tight">{t.vehicles.title}</h1>
            <p className="text-muted-foreground mt-1">
              {vehicles.length} {t.vehicles.subtitle}
            </p>
          </div>
          <Button className="gap-2" onClick={() => { setSelectedVehicle(null); setFormOpen(true); }}>
            <Plus className="h-4 w-4" />
            {t.vehicles.newVehicle}
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="admin-metrics">
          <Card className="shadow-card">
            <CardContent className="p-4 flex items-center gap-4">
              <div>
                <p className="text-2xl font-bold">{availableCount}</p>
                <p className="text-sm text-muted-foreground">{t.vehicles.available}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardContent className="p-4 flex items-center gap-4">
              <div>
                <p className="text-2xl font-bold">{inUseCount}</p>
                <p className="text-sm text-muted-foreground">{t.vehicles.inUse}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardContent className="p-4 flex items-center gap-4">
              <div>
                <p className="text-2xl font-bold">{maintenanceCount}</p>
                <p className="text-sm text-muted-foreground">{t.vehicles.inMaintenance}</p>
              </div>
            </CardContent>
          </Card>
          <Card className={`shadow-card ${alertsCount > 0 ? 'border-warning/50' : ''}`}>
            <CardContent className="p-4 flex items-center gap-4">
              <div>
                <p className="text-2xl font-bold">{alertsCount}</p>
                <p className="text-sm text-muted-foreground">{localize("Alertes", "التنبيهات")}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Vehicles Grid */}
        {loading ? (
          <div className="admin-empty" role="status">{t.common.loading}</div>
        ) : vehicles.length === 0 ? (
          <div className="admin-empty" role="status">{t.common.noData}</div>
        ) : (
          <div className="admin-record-grid">
            {vehicles.map((vehicle) => {
              const alerts = getVehicleAlerts(vehicle);
              return (
                <Card 
                  key={vehicle.id} 
                  className={`${alerts.some(a => a.severity === 'danger') ? 'border-destructive/50' : alerts.length > 0 ? 'border-warning/50' : ''}`}
                >
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-secondary">
                          <Car className="h-6 w-6 text-secondary-foreground" />
                        </div>
                        <div>
                          <h3 className="font-semibold">{vehicle.brand} {vehicle.model}</h3>
                          <p className="text-sm text-muted-foreground font-mono">{vehicle.license_plate}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className={statusStyles[vehicle.status] || statusStyles.available}>
                          {statusLabels[vehicle.status] || vehicle.status}
                        </Badge>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={t.common.actions} className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => { setSelectedVehicle(vehicle); setFormOpen(true); }}>
                              <Pencil className="h-4 w-4 me-2" />
                              {t.common.edit}
                            </DropdownMenuItem>
                            {isAdmin && (
                              <DropdownMenuItem 
                                className="text-destructive"
                                onClick={() => { setVehicleToDelete(vehicle); setDeleteOpen(true); }}
                              >
                                <Trash2 className="h-4 w-4 me-2" />
                                {t.common.archive}
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Alerts Section */}
                    {alerts.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-3">
                        {alerts.map((alert, i) => (
                          <Badge 
                            key={i} 
                            variant="outline" 
                            className={alert.severity === 'danger' ? 'bg-destructive/10 text-destructive border-destructive/20' : 'bg-warning/10 text-warning border-warning/20'}
                          >
                            <AlertTriangle className="h-3 w-3 me-1" />
                            {localize(alert.message, alert.messageTn)}
                          </Badge>
                        ))}
                      </div>
                    )}

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Fuel className="h-4 w-4" />
                          <span>{t.vehicles.fuelLevel}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-2 bg-secondary rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full ${vehicle.fuel_level > 50 ? 'bg-success' : vehicle.fuel_level > 25 ? 'bg-warning' : 'bg-destructive'}`}
                              style={{ width: `${vehicle.fuel_level}%` }}
                            />
                          </div>
                          <span className="text-sm font-medium">{vehicle.fuel_level}%</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{t.vehicles.mileage}</span>
                        <span className="font-medium">{vehicle.mileage.toLocaleString()} km</span>
                      </div>

                      {vehicle.insurance_expiry && (
                        <div className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Shield className="h-4 w-4" />
                            <span>{t.vehicles.insuranceExpiry}</span>
                          </div>
                          <span className="font-medium">{format(parseISO(vehicle.insurance_expiry), 'dd/MM/yyyy')}</span>
                        </div>
                      )}

                      {vehicle.technical_inspection_expiry && (
                        <div className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Calendar className="h-4 w-4" />
                            <span>{localize("Visite technique", "الفحص الفنّي")}</span>
                          </div>
                          <span className="font-medium">{format(parseISO(vehicle.technical_inspection_expiry), 'dd/MM/yyyy')}</span>
                        </div>
                      )}

                      {vehicle.oil_change_mileage != null && (
                        <div className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Droplet className="h-4 w-4" />
                            <span>{localize("Dernière vidange", "آخر فيدانج")}</span>
                          </div>
                          <span className="font-medium">{vehicle.oil_change_mileage.toLocaleString()} km</span>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <VehicleForm
        open={formOpen}
        onOpenChange={setFormOpen}
        vehicle={selectedVehicle}
        onSuccess={fetchVehicles}
      />

      <DeleteConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t.common.archiveTitle}
        description={t.common.archiveDescription}
        confirmLabel={t.common.archive}
        onConfirm={handleDelete}
      />
    </>
  );
};

export default Vehicles;
