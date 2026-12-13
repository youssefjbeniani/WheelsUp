import { Checkbox } from '@/components/ui/checkbox';
import { errorMessage, fieldErrorMessage } from '@/lib/errors';
import type { Tables } from '@/integrations/supabase/types';
import { useQueryClient } from '@tanstack/react-query';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, Car, Shield, Wrench, Droplet } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const vehicleSchema = z.object({
  brand: z.string().min(1, 'Marque requise').max(100),
  model: z.string().min(1, 'Modèle requis').max(100),
  license_plate: z.string().min(1, 'Immatriculation requise').max(20),
  year: z.string().optional(),
  vehicle_type: z.enum(['car', 'motorcycle', 'truck', 'bus']).default('car'),
  transmission: z.enum(['manual', 'automatic']).default('manual'),
  fuel_type: z.string().optional(),
  permit_e_compatible: z.boolean().default(false),
  inspection_exempt: z.boolean().default(false),
  fuel_level: z.string().regex(/^\d{1,3}$/, 'Saisissez un niveau de carburant').refine(value => Number(value) <= 100, 'Le niveau doit être entre 0 et 100').default('100'),
  mileage: z.string().default('0'),
  status: z.enum(['available', 'in_use', 'maintenance', 'out_of_service']).default('available'),
  registration_number: z.string().optional(),
  // Maintenance
  last_maintenance: z.string().optional(),
  next_maintenance: z.string().optional(),
  // Insurance
  insurance_expiry: z.string().optional(),
  // Technical inspection
  technical_inspection_date: z.string().optional(),
  technical_inspection_expiry: z.string().optional(),
  // Oil change
  oil_change_date: z.string().optional(),
  oil_change_mileage: z.string().optional(),
  notes: z.string().max(1000).optional(),
});

type VehicleFormData = z.infer<typeof vehicleSchema>;

interface VehicleFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vehicle?: Partial<Tables<'vehicles'>>;
  initialTab?: 'general' | 'documents';
  onSuccess: () => void;
}

export function VehicleForm({ open, onOpenChange, vehicle, onSuccess, initialTab = 'general' }: VehicleFormProps) {
  const { t, dir, text: localize, language } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<z.input<typeof vehicleSchema>, unknown, VehicleFormData>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: {
      brand: '',
      model: '',
      license_plate: '',
      year: '',
      vehicle_type: 'car',
      transmission: 'manual',
      fuel_type: 'diesel',
      fuel_level: '100',
      mileage: '0',
      status: 'available',
      registration_number: '',
      last_maintenance: '',
      next_maintenance: '',
      insurance_expiry: '',
      permit_e_compatible: false,
      inspection_exempt: false,
      technical_inspection_date: '',
      technical_inspection_expiry: '',
      oil_change_date: '',
      oil_change_mileage: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (vehicle) {
      reset({
        brand: vehicle.brand || '',
        model: vehicle.model || '',
        license_plate: vehicle.license_plate || '',
        year: vehicle.year?.toString() || '',
        vehicle_type: vehicleSchema.shape.vehicle_type.catch('car').parse(vehicle.vehicle_type),
        transmission: vehicleSchema.shape.transmission.catch('manual').parse(vehicle.transmission),
        fuel_type: vehicle.fuel_type || 'diesel',
        fuel_level: vehicle.fuel_level?.toString() || '100',
        mileage: vehicle.mileage?.toString() || '0',
        status: vehicleSchema.shape.status.catch('available').parse(vehicle.status),
        registration_number: vehicle.registration_number || '',
        last_maintenance: vehicle.last_maintenance || '',
        next_maintenance: vehicle.next_maintenance || '',
        insurance_expiry: vehicle.insurance_expiry || '',
        permit_e_compatible: vehicle.permit_e_compatible ?? false,
        inspection_exempt: vehicle.inspection_exempt ?? false,
        technical_inspection_date: vehicle.technical_inspection_date || '',
        technical_inspection_expiry: vehicle.technical_inspection_expiry || '',
        oil_change_date: vehicle.oil_change_date || '',
        oil_change_mileage: vehicle.oil_change_mileage?.toString() || '',
        notes: vehicle.notes || '',
      });
    } else {
      reset({
        brand: '',
        model: '',
        license_plate: '',
        year: '',
        vehicle_type: 'car',
        transmission: 'manual',
        fuel_type: 'diesel',
        fuel_level: '100',
        mileage: '0',
        status: 'available',
        registration_number: '',
        last_maintenance: '',
        next_maintenance: '',
        insurance_expiry: '',
        permit_e_compatible: false,
        inspection_exempt: false,
        technical_inspection_date: '',
        technical_inspection_expiry: '',
        oil_change_date: '',
        oil_change_mileage: '',
        notes: '',
      });
    }
  }, [open, vehicle, reset]);

  const onSubmit = async (data: VehicleFormData) => {
    setIsLoading(true);
    try {
      const insertData = {
        brand: data.brand,
        model: data.model,
        license_plate: data.license_plate,
        year: data.year ? parseInt(data.year) : null,
        vehicle_type: data.vehicle_type,
        transmission: data.transmission,
        fuel_type: data.fuel_type || 'diesel',
        fuel_level: Number(data.fuel_level),
        mileage: parseInt(data.mileage) || 0,
        status: data.status,
        registration_number: data.registration_number || null,
        last_maintenance: data.last_maintenance || null,
        next_maintenance: data.next_maintenance || null,
        insurance_expiry: data.insurance_expiry || null,
        permit_e_compatible: data.permit_e_compatible,
        inspection_exempt: data.inspection_exempt,
        technical_inspection_date: data.technical_inspection_date || null,
        technical_inspection_expiry: data.technical_inspection_expiry || null,
        oil_change_date: data.oil_change_date || null,
        oil_change_mileage: data.oil_change_mileage ? parseInt(data.oil_change_mileage) : null,
        notes: data.notes || null,
      };

      if (vehicle?.id) {
        const { error } = await supabase
          .from('vehicles')
          .update(insertData)
          .eq('id', vehicle.id).select('id').single();

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Véhicule modifié avec succès', "تبدّلت معلومات الكرهبة."),
        });
      } else {
        const { error } = await supabase
          .from('vehicles')
          .insert(insertData);

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Véhicule ajouté avec succès', "تسجّلت الكرهبة."),
        });
      }

      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["dashboard-stats","analytics","lesson-resources","vehicle-alerts","upcoming-lessons","lessons"].includes(String(queryKey[0])) });
      onSuccess();
      onOpenChange(false);
    } catch (error: unknown) {
      toast({
        title: t.common.error,
        description: errorMessage(error, language),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {vehicle?.id ? t.vehicles.editVehicle : t.vehicles.newVehicle}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Tabs defaultValue={initialTab} className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="general" className="gap-1 text-xs sm:text-sm">
                <Car className="h-4 w-4" />
                {localize("Général", "معلومات عامّة")}
              </TabsTrigger>
              <TabsTrigger value="documents" className="gap-1 text-xs sm:text-sm">
                <Shield className="h-4 w-4" />
                {localize("Documents", "الوثايق")}
              </TabsTrigger>
              <TabsTrigger value="maintenance" className="gap-1 text-xs sm:text-sm">
                <Wrench className="h-4 w-4" />
                {localize("Entretien", "الصيانة")}
              </TabsTrigger>
            </TabsList>

            {/* General Tab */}
            <TabsContent value="general" className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="brand">{t.vehicles.brand} *</Label>
                  <Input
                    id="brand"
                    {...register('brand')}
                    className={errors.brand ? 'border-destructive' : ''}
                  />
                  {errors.brand && (
                    <p className="text-sm text-destructive">{fieldErrorMessage(errors.brand.message, language)}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="model">{t.vehicles.model} *</Label>
                  <Input
                    id="model"
                    {...register('model')}
                    className={errors.model ? 'border-destructive' : ''}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="license_plate">{t.vehicles.licensePlate} *</Label>
                  <Input
                    id="license_plate"
                    {...register('license_plate')}
                    className={errors.license_plate ? 'border-destructive' : ''}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="year">{t.vehicles.year}</Label>
                  <Input id="year" type="number" {...register('year')} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t.vehicles.vehicleType}</Label>
                  <Select
                    value={watch('vehicle_type')}
                    onValueChange={(value) => setValue('vehicle_type', vehicleSchema.shape.vehicle_type.parse(value))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="car">{t.vehicles.car}</SelectItem>
                      <SelectItem value="motorcycle">{t.vehicles.motorcycle}</SelectItem>
                      <SelectItem value="truck">{t.vehicles.truck}</SelectItem>
                      <SelectItem value="bus">{t.vehicles.bus}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>{t.vehicles.transmission}</Label>
                  <Select
                    value={watch('transmission')}
                    onValueChange={(value) => setValue('transmission', vehicleSchema.shape.transmission.parse(value))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">{t.vehicles.manual}</SelectItem>
                      <SelectItem value="automatic">{t.vehicles.automatic}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>{localize("Carburant", "نوع الإيسونس")}</Label>
                  <Select
                    value={watch('fuel_type') || 'diesel'}
                    onValueChange={(value) => setValue('fuel_type', value)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="diesel">{localize("Diesel", "مازوط")}</SelectItem>
                      <SelectItem value="essence">{localize("Essence", "إيسونس")}</SelectItem>
                      <SelectItem value="electric">{localize("Électrique", "كهرباء")}</SelectItem>
                      <SelectItem value="hybrid">{localize("Hybride", "هيبريد")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="fuel_level">{t.vehicles.fuelLevel} (%)</Label>
                  <Input id="fuel_level" type="number" min="0" max="100" {...register('fuel_level')} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="mileage">{t.vehicles.mileage} (km)</Label>
                  <Input id="mileage" type="number" min="0" {...register('mileage')} />
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t.common.status}</Label>
                <Select
                  value={watch('status')}
                  onValueChange={(value) => setValue('status', vehicleSchema.shape.status.parse(value))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">{t.vehicles.statusAvailable}</SelectItem>
                    <SelectItem value="in_use">{t.vehicles.statusInUse}</SelectItem>
                    <SelectItem value="maintenance">{t.vehicles.statusMaintenance}</SelectItem>
                    <SelectItem value="out_of_service">{t.vehicles.statusOutOfService}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </TabsContent>

            {/* Documents Tab */}
            <TabsContent value="documents" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="registration_number">{localize("Numéro d'immatriculation (carte grise)", "نومرو الترقيم في الكارطة ڨريز")}</Label>
                <Input id="registration_number" {...register('registration_number')} />
              </div>

              <Separator />

              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Shield className="h-4 w-4" />
                  {localize("Assurance", "التأمين")}
                </Label>
                <div className="space-y-2">
                  <Label htmlFor="insurance_expiry" className="text-sm text-muted-foreground">{localize("Date d'expiration", "نهار اللي يوفى فيه")}</Label>
                  <Input id="insurance_expiry" type="date" {...register('insurance_expiry')} />
                  <p className="mt-1 text-xs text-muted-foreground">{dir === "rtl" ? "لازم تأمين صالح نهار درس السياقة." : "Une assurance valide est requise le jour d’un cours pratique."}</p>
                </div>
              </div>

              <Separator />

              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  {localize("Visite technique", "الفحص الفنّي")}
                </Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="technical_inspection_date" className="text-sm text-muted-foreground">{localize("Date de visite", "نهار الفحص")}</Label>
                    <Input id="technical_inspection_date" type="date" {...register('technical_inspection_date')} />
                  </div>
                  <div className="space-y-2">
                    <div className="mb-2 flex items-center gap-2">
                      <Checkbox id="inspection-exempt" checked={watch("inspection_exempt")} onCheckedChange={checked => setValue("inspection_exempt", checked === true, { shouldDirty: true })} />
                      <Label htmlFor="inspection-exempt">{dir === "rtl" ? "معفاة من الفحص الفني" : "Véhicule exempté de visite technique"}</Label>
                    </div>
                    <Label htmlFor="technical_inspection_expiry" className="text-sm text-muted-foreground">{localize("Date d'expiration", "نهار اللي يوفى فيه")}</Label>
                    <Input id="technical_inspection_expiry" type="date" disabled={watch("inspection_exempt")} {...register('technical_inspection_expiry')} />
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* Maintenance Tab */}
            <TabsContent value="maintenance" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Droplet className="h-4 w-4" />
                  {localize("Vidange", "الفيدانج")}
                </Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="oil_change_date" className="text-sm text-muted-foreground">{localize("Dernière vidange", "آخر فيدانج")}</Label>
                    <Input id="oil_change_date" type="date" {...register('oil_change_date')} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="oil_change_mileage" className="text-sm text-muted-foreground">{localize("Kilométrage à la vidange", "الكيلومتراج وقت الفيدانج")}</Label>
                    <Input id="oil_change_mileage" type="number" {...register('oil_change_mileage')} placeholder={localize("Ex: 45000", "مثال: 45000")} />
                  </div>
                </div>
              </div>

              <Separator />

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="last_maintenance">{t.vehicles.lastMaintenance}</Label>
                  <Input id="last_maintenance" type="date" {...register('last_maintenance')} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="next_maintenance">{t.vehicles.nextMaintenance}</Label>
                  <Input id="next_maintenance" type="date" {...register('next_maintenance')} />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">{t.common.notes}</Label>
                <Textarea id="notes" {...register('notes')} rows={3} placeholder={localize("Notes sur l'état du véhicule, historique de réparations...", "مثال: حالة الكرهبة ولا التصليحات اللي تعدّاو…")} />
              </div>
            </TabsContent>
          </Tabs>

          {watch("vehicle_type") !== "motorcycle" && <div className="flex items-center gap-2">
            <Checkbox id="permit-e-compatible" checked={watch("permit_e_compatible")} onCheckedChange={checked => setValue("permit_e_compatible", checked === true, { shouldDirty: true })} />
            <Label htmlFor="permit-e-compatible">{dir === "rtl" ? "تصلح للرخصة E" : "Véhicule compatible avec le permis E"}</Label>
          </div>}
          <div className="flex gap-3 justify-end pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {t.common.save}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
