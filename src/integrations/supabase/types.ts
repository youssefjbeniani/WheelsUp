export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      exams: {
        Row: {
          attempt_number: number | null
          created_at: string
          exam_date: string
          exam_time: string | null
          exam_type: string
          id: string
          location: string | null
          notes: string | null
          result: string | null
          score: number | null
          student_id: string
          updated_at: string
        }
        Insert: {
          attempt_number?: number | null
          created_at?: string
          exam_date: string
          exam_time?: string | null
          exam_type: string
          id?: string
          location?: string | null
          notes?: string | null
          result?: string | null
          score?: number | null
          student_id: string
          updated_at?: string
        }
        Update: {
          attempt_number?: number | null
          created_at?: string
          exam_date?: string
          exam_time?: string | null
          exam_type?: string
          id?: string
          location?: string | null
          notes?: string | null
          result?: string | null
          score?: number | null
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exams_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          description: string | null
          expense_date: string
          id: string
          notes: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          category: string
          created_at?: string
          description?: string | null
          expense_date?: string
          id?: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          description?: string | null
          expense_date?: string
          id?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      instructors: {
        Row: {
          created_at: string
          email: string | null
          first_name: string
          hire_date: string | null
          id: string
          last_name: string
          license_number: string | null
          notes: string | null
          phone: string
          specialization: string | null
          status: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          email?: string | null
          first_name: string
          hire_date?: string | null
          id?: string
          last_name: string
          license_number?: string | null
          notes?: string | null
          phone: string
          specialization?: string | null
          status?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          first_name?: string
          hire_date?: string | null
          id?: string
          last_name?: string
          license_number?: string | null
          notes?: string | null
          phone?: string
          specialization?: string | null
          status?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      leads: {
        Row: {
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_name: string
          license_type: string | null
          message: string | null
          notes: string | null
          phone: string
          status: string | null
          student_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          first_name: string
          id?: string
          last_name: string
          license_type?: string | null
          message?: string | null
          notes?: string | null
          phone: string
          status?: string | null
          student_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string
          license_type?: string | null
          message?: string | null
          notes?: string | null
          phone?: string
          status?: string | null
          student_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          created_at: string
          end_time: string
          id: string
          instructor_id: string | null
          lesson_type: string | null
          notes: string | null
          scheduled_date: string
          start_time: string
          status: string | null
          student_id: string
          updated_at: string
          vehicle_id: string | null
        }
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          instructor_id?: string | null
          lesson_type?: string | null
          notes?: string | null
          scheduled_date: string
          start_time: string
          status?: string | null
          student_id: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          instructor_id?: string | null
          lesson_type?: string | null
          notes?: string | null
          scheduled_date?: string
          start_time?: string
          status?: string | null
          student_id?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "instructors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          due_on: string | null
          id: string
          notes: string | null
          paid_on: string | null
          payment_date: string
          payment_type: string | null
          receipt_number: string | null
          refunded_on: string | null
          status: string | null
          student_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          due_on?: string | null
          id?: string
          notes?: string | null
          paid_on?: string | null
          payment_date?: string
          payment_type?: string | null
          receipt_number?: string | null
          refunded_on?: string | null
          status?: string | null
          student_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          due_on?: string | null
          id?: string
          notes?: string | null
          paid_on?: string | null
          payment_date?: string
          payment_type?: string | null
          receipt_number?: string | null
          refunded_on?: string | null
          status?: string | null
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string
          id: string
          phone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name: string
          id?: string
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reminder_deliveries: {
        Row: {
          id: string
          kind: "lesson" | "exam"
          event_id: string
          student_id: string
          event_at: string
          status: "sending" | "sent" | "failed"
          attempts: number
          next_attempt_at: string | null
          error_code: string | null
          updated_at: string
        }
        Insert: {
          id?: string
          kind: "lesson" | "exam"
          event_id: string
          student_id: string
          event_at: string
          status: "sending" | "sent" | "failed"
          attempts?: number
          next_attempt_at?: string | null
          error_code?: string | null
          updated_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["reminder_deliveries"]["Insert"]>
        Relationships: [{
          foreignKeyName: "reminder_deliveries_student_id_fkey"
          columns: ["student_id"]
          isOneToOne: false
          referencedRelation: "students"
          referencedColumns: ["id"]
        }]
      }
      school_settings: {
        Row: {
          address: string | null
          created_at: string
          dark_mode_enabled: boolean | null
          email: string | null
          id: string
          lesson_duration_minutes: number
          license_types: string[]
          logo_url: string | null
          max_lessons_per_day: number
          notification_preferences: Json
          phone: string | null
          pricing: Json
          primary_color: string | null
          school_name: string
          secondary_color: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          dark_mode_enabled?: boolean | null
          email?: string | null
          id?: string
          lesson_duration_minutes?: number
          license_types?: string[]
          logo_url?: string | null
          max_lessons_per_day?: number
          notification_preferences?: Json
          phone?: string | null
          pricing?: Json
          primary_color?: string | null
          school_name?: string
          secondary_color?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          dark_mode_enabled?: boolean | null
          email?: string | null
          id?: string
          lesson_duration_minutes?: number
          license_types?: string[]
          logo_url?: string | null
          max_lessons_per_day?: number
          notification_preferences?: Json
          phone?: string | null
          pricing?: Json
          primary_color?: string | null
          school_name?: string
          secondary_color?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      students: {
        Row: {
          address: string | null
          cin: string | null
          created_at: string
          date_of_birth: string | null
          email: string | null
          first_name: string
          id: string
          last_name: string
          license_type: string | null
          notes: string | null
          phone: string
          practical_progress: number | null
          registration_date: string
          status: string | null
          theory_progress: number | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          cin?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          first_name: string
          id?: string
          last_name: string
          license_type?: string | null
          notes?: string | null
          phone: string
          practical_progress?: number | null
          registration_date?: string
          status?: string | null
          theory_progress?: number | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          cin?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string
          license_type?: string | null
          notes?: string | null
          phone?: string
          practical_progress?: number | null
          registration_date?: string
          status?: string | null
          theory_progress?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vehicles: {
        Row: {
          brand: string
          created_at: string
          fuel_level: number | null
          fuel_type: string | null
          id: string
          inspection_exempt: boolean
          insurance_expiry: string | null
          last_maintenance: string | null
          license_plate: string
          mileage: number | null
          model: string
          next_maintenance: string | null
          notes: string | null
          oil_change_date: string | null
          oil_change_mileage: number | null
          permit_e_compatible: boolean
          registration_number: string | null
          status: string | null
          technical_inspection_date: string | null
          technical_inspection_expiry: string | null
          transmission: string | null
          updated_at: string
          vehicle_type: string | null
          year: number | null
        }
        Insert: {
          brand: string
          created_at?: string
          fuel_level?: number | null
          fuel_type?: string | null
          id?: string
          inspection_exempt?: boolean
          insurance_expiry?: string | null
          last_maintenance?: string | null
          license_plate: string
          mileage?: number | null
          model: string
          next_maintenance?: string | null
          notes?: string | null
          oil_change_date?: string | null
          oil_change_mileage?: number | null
          permit_e_compatible?: boolean
          registration_number?: string | null
          status?: string | null
          technical_inspection_date?: string | null
          technical_inspection_expiry?: string | null
          transmission?: string | null
          updated_at?: string
          vehicle_type?: string | null
          year?: number | null
        }
        Update: {
          brand?: string
          created_at?: string
          fuel_level?: number | null
          fuel_type?: string | null
          id?: string
          inspection_exempt?: boolean
          insurance_expiry?: string | null
          last_maintenance?: string | null
          license_plate?: string
          mileage?: number | null
          model?: string
          next_maintenance?: string | null
          notes?: string | null
          oil_change_date?: string | null
          oil_change_mileage?: number | null
          permit_e_compatible?: boolean
          registration_number?: string | null
          status?: string | null
          technical_inspection_date?: string | null
          technical_inspection_expiry?: string | null
          transmission?: string | null
          updated_at?: string
          vehicle_type?: string | null
          year?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      payment_directory: {
        Row: {
          amount: number | null
          created_at: string | null
          description: string | null
          due_on: string | null
          id: string | null
          notes: string | null
          paid_on: string | null
          payment_date: string | null
          payment_type: string | null
          receipt_number: string | null
          refunded_on: string | null
          status: string | null
          student_first_name: string | null
          student_id: string | null
          student_last_name: string | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      allow_assistant_request: { Args: never; Returns: boolean }
      analytics_report: {
        Args: { p_from: string; p_to: string }
        Returns: {
          active_instructors: number
          active_students: number
          available_vehicles: number
          completed_lessons: number
          daily: Json
          exam_failures: number
          exam_passes: number
          expenses: number
          graduated_students: number
          in_use_vehicles: number
          inactive_students: number
          lessons: number
          maintenance_vehicles: number
          net_revenue: number
          new_students: number
          out_of_service_vehicles: number
          pending_revenue: number
          suspended_students: number
          total_vehicles: number
        }[]
      }
      convert_enrollment: { Args: { p_lead_id: string }; Returns: string }
      dashboard_summary: {
        Args: never
        Returns: {
          active_instructors: number
          active_students: number
          available_vehicles: number
          exam_failures: number
          exam_passes: number
          lessons_last_month: number
          lessons_this_month: number
          maintenance_vehicles: number
          new_students: number
          revenue: number
          total_instructors: number
          total_vehicles: number
        }[]
      }
      lead_count_summary: {
        Args: never
        Returns: {
          converted: number
          new_count: number
          total: number
        }[]
      }
      payment_pending_summary: {
        Args: never
        Returns: {
          overdue_count: number
          pending_amount: number
        }[]
      }
      school_contact: {
        Args: never
        Returns: {
          address: string
          email: string
          license_types: string[]
          phone: string
          school_name: string
        }[]
      }
      search_leads: {
        Args: { p_query: string }
        Returns: {
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_name: string
          license_type: string | null
          message: string | null
          notes: string | null
          phone: string
          status: string | null
          student_id: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "leads"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      search_payments: {
        Args: { p_query: string }
        Returns: {
          amount: number | null
          created_at: string | null
          description: string | null
          due_on: string | null
          id: string | null
          notes: string | null
          paid_on: string | null
          payment_date: string | null
          payment_type: string | null
          receipt_number: string | null
          refunded_on: string | null
          status: string | null
          student_first_name: string | null
          student_id: string | null
          student_last_name: string | null
          updated_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "payment_directory"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      search_students: {
        Args: { p_query: string; p_status: string }
        Returns: {
          address: string | null
          cin: string | null
          created_at: string
          date_of_birth: string | null
          email: string | null
          first_name: string
          id: string
          last_name: string
          license_type: string | null
          notes: string | null
          phone: string
          practical_progress: number | null
          registration_date: string
          status: string | null
          theory_progress: number | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "students"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      submit_enrollment: {
        Args: {
          p_email: string
          p_first_name: string
          p_last_name: string
          p_license_type: string
          p_message: string
          p_phone: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "instructor" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ["admin", "instructor", "user"],
    },
  },
} as const
