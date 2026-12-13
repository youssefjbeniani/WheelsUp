-- Add oil change tracking columns to vehicles table
ALTER TABLE public.vehicles
ADD COLUMN IF NOT EXISTS technical_inspection_date date,
ADD COLUMN IF NOT EXISTS technical_inspection_expiry date,
ADD COLUMN IF NOT EXISTS oil_change_date date,
ADD COLUMN IF NOT EXISTS oil_change_mileage integer,
ADD COLUMN IF NOT EXISTS fuel_type text DEFAULT 'diesel',
ADD COLUMN IF NOT EXISTS registration_number text;

-- Create internal expenses table for office operational costs
CREATE TABLE public.expenses (
    id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    category text NOT NULL,
    amount numeric NOT NULL,
    expense_date date NOT NULL DEFAULT CURRENT_DATE,
    description text,
    notes text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable Row Level Security on expenses
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- Only admins can manage expenses
CREATE POLICY "Admins can manage expenses"
ON public.expenses
FOR ALL
USING (has_role(auth.uid(), 'admin'));

-- Staff can view expenses
CREATE POLICY "Staff can view expenses"
ON public.expenses
FOR SELECT
USING (is_staff(auth.uid()));

-- Add trigger for auto-updating updated_at
CREATE TRIGGER update_expenses_updated_at
BEFORE UPDATE ON public.expenses
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create school_settings table for branding and configuration
CREATE TABLE public.school_settings (
    id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    school_name text NOT NULL DEFAULT 'Auto École',
    address text,
    phone text,
    email text,
    logo_url text,
    primary_color text DEFAULT '#3b82f6',
    secondary_color text DEFAULT '#f59e0b',
    dark_mode_enabled boolean DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS on school_settings
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;

-- Only admins can manage settings
CREATE POLICY "Admins can manage school settings"
ON public.school_settings
FOR ALL
USING (has_role(auth.uid(), 'admin'));

-- Staff can view settings
CREATE POLICY "Staff can view school settings"
ON public.school_settings
FOR SELECT
USING (is_staff(auth.uid()));

-- Insert default settings
INSERT INTO public.school_settings (school_name) VALUES ('Auto École Excellence');

-- Add trigger for auto-updating updated_at
CREATE TRIGGER update_school_settings_updated_at
BEFORE UPDATE ON public.school_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();